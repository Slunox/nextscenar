import { create } from 'zustand'
import { useStore } from './store'

/**
 * Point d'entrée Firebase, sans charger le SDK.
 * La config (publique par nature) vient des variables VITE_FIREBASE_* au build.
 * Sans config, l'appli reste en mode local (localStorage).
 */
const env = import.meta.env
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}
export const cloudEnabled = !!(firebaseConfig.apiKey && firebaseConfig.projectId)

export interface CloudUser {
  uid: string
  name: string
  email: string
  photo?: string
}

export type SyncStatus = 'idle' | 'loading' | 'saving' | 'saved' | 'offline' | 'error'

interface CloudState {
  /** undefined = on ne sait pas encore (chargement de la session) */
  user: CloudUser | null | undefined
  status: SyncStatus
  /** premier instantané Firestore reçu */
  ready: boolean
  /** mode sans compte : les fiches restent dans ce navigateur */
  local: boolean
  error?: string
}

/** Dernier compte connecté sur ce navigateur : le studio s'ouvre tout de suite, sans attendre Firebase */
const PROFILE_KEY = 'nextscenar-profile'
const cachedProfile = (): CloudUser | undefined => {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as CloudUser | null
    return p?.uid && p.uid === localStorage.getItem('nextscenar-owner') ? p : undefined
  } catch {
    return undefined
  }
}
export const rememberProfile = (p: CloudUser) => localStorage.setItem(PROFILE_KEY, JSON.stringify(p))
export const forgetProfile = () => localStorage.removeItem(PROFILE_KEY)

const LOCAL_KEY = 'nextscenar-local'
const initialUser = cloudEnabled ? cachedProfile() : null
export const useCloud = create<CloudState>(() => ({
  user: initialUser,
  status: initialUser ? 'loading' : 'idle',
  ready: !cloudEnabled || !!initialUser,
  local: cloudEnabled && !initialUser && localStorage.getItem(LOCAL_KEY) === '1',
}))

/** Utiliser l'appli sans compte : tout reste en local jusqu'à une éventuelle connexion */
export function continueLocally() {
  // des fiches d'un ancien compte traînent dans le cache : elles sont dans le cloud, on ne les mélange pas
  if (localStorage.getItem('nextscenar-owner')) {
    localStorage.removeItem('nextscenar-owner')
    forgetProfile()
    useStore.setState({ cards: [], openCardId: null, prompterCardId: null })
  }
  localStorage.setItem(LOCAL_KEY, '1')
  useCloud.setState({ local: true, ready: true })
}
/** Appelé à la connexion : on quitte le mode local */
export function leaveLocal() {
  const was = useCloud.getState().local
  localStorage.removeItem(LOCAL_KEY)
  if (was) useCloud.setState({ local: false })
  return was
}

type Sync = typeof import('./sync')
let mod: Promise<Sync> | null = null
const load = () => (mod ??= import('./sync'))

export function startCloud() {
  if (!cloudEnabled) return
  load()
    .then((m) => m.start())
    .catch((e) => {
      console.error('[NextScenar] Firebase', e)
      mod = null
      useCloud.setState({ user: null, ready: true, status: 'error', error: 'Impossible de charger Firebase. Vérifie ta connexion ou ton bloqueur de publicité, puis recharge la page.' })
    })
  // sécurité : si rien ne répond, on affiche quand même le bouton de connexion
  setTimeout(() => useCloud.getState().user === undefined && useCloud.setState({ user: null, ready: true }), 8000)
}
export const signIn = () => load().then((m) => m.signIn())
export const signOut = () => load().then((m) => m.signOut())
