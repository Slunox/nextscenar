/**
 * Synchro Firestore (chargée seulement si Firebase est configuré).
 *
 * Données : users/{uid}            → { settings, updatedAt }
 *           users/{uid}/cards/{id} → Card + rank (ordre dans le kanban)
 *
 * Le store zustand reste la source de vérité de l'interface :
 *  - chaque modification locale est envoyée (regroupée, avec un léger délai) ;
 *  - chaque instantané distant est fusionné (la version la plus récente gagne,
 *    une fiche en cours d'envoi garde toujours sa version locale).
 */
import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'
import {
  collection,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore'
import { firebaseConfig, forgetProfile, leaveLocal, rememberProfile, useCloud } from './cloud'
import { useStore, type Settings } from './store'
import { toast } from './ui'
import type { Card } from './types'

const app = initializeApp(firebaseConfig)
const auth = getAuth(app)
auth.languageCode = 'fr'
// cache hors ligne (IndexedDB) ; si le navigateur le refuse, on reste en mémoire
const db = (() => {
  try {
    return initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    })
  } catch (e) {
    console.warn('[NextScenar] cache hors ligne indisponible', e)
    return initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: memoryLocalCache() })
  }
})()
const READY_TIMEOUT = 8000
let readyTimer: ReturnType<typeof setTimeout> | null = null

const OWNER_KEY = 'nextscenar-owner'
const DELAY = 700

let unsubs: Unsubscribe[] = []
let stopStore: (() => void) | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let applying = false
let user: User | null = null
const dirty = new Set<string>()
const deleted = new Set<string>()
const ranks = new Map<string, number>()
let settingsDirty = false
let firstSnapshot = true

const setCloud = useCloud.setState

/* ---------------- Auth ---------------- */

export function start() {
  onAuthStateChanged(auth, (u) => {
    // même compte, synchro déjà en route : rien à refaire
    if (u && user?.uid === u.uid && stopStore) return
    stop()
    user = u
    if (!u) {
      forgetProfile()
      setCloud({ user: null, ready: true, status: 'idle' })
      return
    }
    const profile = { uid: u.uid, name: u.displayName ?? u.email ?? 'Moi', email: u.email ?? '', photo: u.photoURL ?? undefined }
    rememberProfile(profile)
    // venant du mode local, le studio est déjà ouvert : on ne repasse pas par l'écran de chargement
    const fromLocal = leaveLocal()
    // déjà connecté sur ce navigateur : le studio reste ouvert avec le cache, la synchro se fait en fond
    const cached = fromLocal || localStorage.getItem(OWNER_KEY) === u.uid
    setCloud({ user: profile, ready: cached, status: 'loading' })
    begin(u.uid)
    // Firestore injoignable (réseau, pare-feu, bloqueur) : on ouvre quand même le studio
    readyTimer = setTimeout(() => {
      if (useCloud.getState().ready) return
      setCloud({
        ready: true,
        status: 'error',
        error: 'Firestore ne répond pas. Un bloqueur de publicité ou un pare-feu bloque peut-être firestore.googleapis.com.',
      })
    }, READY_TIMEOUT)
  })
  window.addEventListener('online', () => useCloud.getState().status === 'offline' && setCloud({ status: 'saved' }))
  window.addEventListener('offline', () => setCloud({ status: 'offline' }))
  // en quittant la page : on confie tout de suite les écritures en attente à Firestore (cache local)
  const flushNow = () => (dirty.size || deleted.size || settingsDirty) && void flush()
  window.addEventListener('pagehide', flushNow)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushNow())
}

const AUTH_ERRORS: Record<string, string> = {
  'auth/configuration-not-found': 'La connexion Google n’est pas activée dans Firebase (Authentication → Méthode de connexion → Google).',
  'auth/operation-not-allowed': 'La connexion Google n’est pas activée dans Firebase (Authentication → Méthode de connexion → Google).',
  'auth/unauthorized-domain': `Le domaine ${location.hostname} n’est pas autorisé dans Firebase (Authentication → Paramètres → Domaines autorisés).`,
  'auth/network-request-failed': 'Pas de connexion réseau.',
}

export async function signIn() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    try {
      await signInWithPopup(auth, provider)
    } catch (e) {
      const code = (e as { code?: string }).code
      // fenêtre bloquée : on passe par une redirection
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, provider)
      else throw e
    }
  } catch (e) {
    const code = (e as { code?: string }).code ?? ''
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return
    console.error('[NextScenar] Auth', e)
    toast(`❌ ${AUTH_ERRORS[code] ?? `Connexion impossible (${code || (e as Error).message})`}`, undefined, 8000)
  }
}

export async function signOut() {
  await flush()
  await fbSignOut(auth)
  // on ne laisse pas les fiches d'un compte dans le navigateur après déconnexion
  localStorage.removeItem(OWNER_KEY)
  forgetProfile()
  useStore.setState({ cards: [], openCardId: null, prompterCardId: null })
}

/* ---------------- Synchro ---------------- */

function stop() {
  if (readyTimer) clearTimeout(readyTimer)
  readyTimer = null
  unsubs.forEach((u) => u())
  unsubs = []
  stopStore?.()
  stopStore = null
  if (timer) clearTimeout(timer)
  timer = null
  dirty.clear()
  deleted.clear()
  ranks.clear()
  settingsDirty = false
  firstSnapshot = true
}

function begin(uid: string) {
  const owner = localStorage.getItem(OWNER_KEY)
  const local = useStore.getState().cards
  if (owner && owner !== uid) {
    // cache d'un autre compte : on repart de zéro
    applying = true
    useStore.setState({ cards: [] })
    applying = false
  } else if (!owner && local.length) {
    // fiches créées avant la connexion : on les envoie dans le compte
    // (les réglages du compte, eux, l'emportent sur ceux du navigateur)
    local.forEach((c) => dirty.add(c.id))
    toast(`☁️ ${local.length} fiche${local.length > 1 ? 's' : ''} locale${local.length > 1 ? 's' : ''} ajoutée${local.length > 1 ? 's' : ''} à ton compte`)
  }
  localStorage.setItem(OWNER_KEY, uid)

  const userDoc = doc(db, 'users', uid)
  const cardsCol = collection(db, 'users', uid, 'cards')

  unsubs.push(
    onSnapshot(
      cardsCol,
      { includeMetadataChanges: false },
      (snap) => {
        const docs = snap.docs.map((d) => d.data() as Card & { rank?: number })
        applyRemoteCards(docs)
        const cs = useCloud.getState()
        if (!cs.ready || cs.status === 'loading' || cs.status === 'error') setCloud({ ready: true, status: navigator.onLine ? 'saved' : 'offline', error: undefined })
        if (dirty.size) schedule()
      },
      (err) => fail(err),
    ),
    onSnapshot(
      userDoc,
      (snap) => {
        const remote = snap.data()?.settings as Partial<Settings> | undefined
        if (remote && !settingsDirty) {
          applying = true
          useStore.setState((s) => ({ settings: { ...s.settings, ...remote } }))
          applying = false
        }
      },
      (err) => fail(err),
    ),
  )

  stopStore = useStore.subscribe((state, prev) => {
    if (applying) return
    if (state.cards !== prev.cards) {
      const before = new Map(prev.cards.map((c) => [c.id, c]))
      state.cards.forEach((c) => before.get(c.id) !== c && dirty.add(c.id))
      const now = new Set(state.cards.map((c) => c.id))
      prev.cards.forEach((c) => {
        if (!now.has(c.id)) {
          deleted.add(c.id)
          dirty.delete(c.id)
        }
      })
      schedule()
    }
    if (state.settings !== prev.settings) {
      settingsDirty = true
      schedule()
    }
  })
  if (dirty.size || settingsDirty) schedule()
}

function orderChanged(cards: Card[]) {
  return cards.some((c, i) => ranks.get(c.id) !== i)
}

function applyRemoteCards(docs: (Card & { rank?: number })[]) {
  const local = useStore.getState().cards
  const localMap = new Map(local.map((c) => [c.id, c]))
  const remoteMap = new Map(docs.map((d) => [d.id, d]))
  // au premier instantané, l'ordre du serveur fait foi ; ensuite, un réordonnancement local pas encore envoyé reste prioritaire
  const localOrderPending = !firstSnapshot && orderChanged(local)
  firstSnapshot = false

  docs.forEach((d) => typeof d.rank === 'number' && !localOrderPending && ranks.set(d.id, d.rank))

  const remoteIds = [...docs].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)).map((d) => d.id)
  const base = localOrderPending ? local.map((c) => c.id) : remoteIds
  const ids = [...base, ...remoteIds.filter((id) => !base.includes(id)), ...local.map((c) => c.id).filter((id) => !base.includes(id))]

  const merged: Card[] = []
  for (const id of ids) {
    if (deleted.has(id)) continue
    const l = localMap.get(id)
    const r = remoteMap.get(id)
    if (!r) {
      if (l && dirty.has(id)) merged.push(l) // pas encore envoyée
      continue // supprimée ailleurs
    }
    const { rank: _rank, ...card } = r
    void _rank
    if (l && (dirty.has(id) || l.updatedAt > card.updatedAt)) merged.push(l)
    else merged.push(l && sameCard(l, card) ? l : card)
  }

  applying = true
  useStore.setState((s) => ({
    cards: merged,
    openCardId: s.openCardId && merged.some((c) => c.id === s.openCardId) ? s.openCardId : null,
    prompterCardId: s.prompterCardId && merged.some((c) => c.id === s.prompterCardId) ? s.prompterCardId : null,
  }))
  applying = false
}

const sameCard = (a: Card, b: Card) => a.updatedAt === b.updatedAt && JSON.stringify(a) === JSON.stringify(b)

function schedule() {
  if (timer) clearTimeout(timer)
  if (navigator.onLine) setCloud({ status: 'saving' })
  timer = setTimeout(() => void flush(), DELAY)
}

async function flush() {
  if (timer) clearTimeout(timer)
  timer = null
  if (!user) return
  const uid = user.uid
  const cards = useStore.getState().cards
  const batch = writeBatch(db)
  let n = 0

  cards.forEach((c, i) => {
    if (dirty.has(c.id) || ranks.get(c.id) !== i) {
      batch.set(doc(db, 'users', uid, 'cards', c.id), JSON.parse(JSON.stringify({ ...c, rank: i })))
      ranks.set(c.id, i)
      n++
    }
  })
  deleted.forEach((id) => {
    batch.delete(doc(db, 'users', uid, 'cards', id))
    ranks.delete(id)
    n++
  })
  const sendSettings = settingsDirty
  const sent = { dirty: [...dirty], deleted: [...deleted] }
  dirty.clear()
  deleted.clear()
  settingsDirty = false

  try {
    const writes: Promise<unknown>[] = []
    if (n) writes.push(batch.commit())
    if (sendSettings) writes.push(setDoc(doc(db, 'users', uid), { settings: useStore.getState().settings, updatedAt: Date.now() }, { merge: true }))
    // hors ligne, Firestore garde les écritures et les enverra au retour du réseau
    if (!navigator.onLine) return setCloud({ status: 'offline' })
    await Promise.all(writes)
    if (!dirty.size && !deleted.size && !settingsDirty) setCloud({ status: 'saved' })
  } catch (err) {
    // on retentera au prochain changement
    sent.dirty.forEach((id) => dirty.add(id))
    sent.deleted.forEach((id) => deleted.add(id))
    settingsDirty ||= sendSettings
    fail(err)
  }
}

function fail(err: unknown) {
  const code = (err as { code?: string }).code
  console.error('[NextScenar] Firestore', err)
  setCloud({ ready: true, status: 'error', error: code === 'permission-denied' ? 'Accès refusé par les règles Firestore' : (err as Error).message })
}
