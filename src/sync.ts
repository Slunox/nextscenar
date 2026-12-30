/**
 * Synchro Firestore (chargée seulement si Firebase est configuré).
 *
 * Données : users/{uid}            → { settings, updatedAt, templates, templatePrefs, remote, remoteCmd } (remote* : télécommande du prompteur)
 *           users/{uid}/cards/{id} → Card + rank (ordre dans le kanban)
 *
 * Le store zustand reste la source de vérité de l'interface :
 *  - chaque modification locale est envoyée (regroupée, avec un léger délai) ;
 *  - chaque instantané distant est fusionné (la version la plus récente gagne,
 *    une fiche en cours d'envoi garde toujours sa version locale).
 *
 * Conflits (deux appareils modifient la même fiche, l'un hors ligne) :
 *  - les modifications en attente sont gardées dans localStorage avec la version du serveur
 *    sur laquelle elles reposent (« base ») — pas dans la file d'écriture de Firestore ;
 *  - l'envoi se fait par transaction : si le serveur a changé depuis la base, on fusionne
 *    les trois versions (src/merge.ts) au lieu d'écraser l'autre appareil.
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
  FieldPath,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  runTransaction,
  persistentMultipleTabManager,
  memoryLocalCache,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore'
import { firebaseConfig, forgetProfile, leaveLocal, rememberProfile, useCloud } from './cloud'
import { useStore, type Settings } from './store'
import { toast } from './notify'
import type { Card, TemplatePrefs } from './types'
import { NO_PREFS, mergeTemplates, type SavedTemplates } from './templates'
import { mergeCards, same } from './merge'
import { useRemote, type RemoteCommand, type RemoteHost } from './remote'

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
const PENDING_KEY = 'nextscenar-pending'
const DELAY = 700
const RETRY = 15000

let unsubs: Unsubscribe[] = []
let stopStore: (() => void) | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let applying = false
let user: User | null = null
const dirty = new Set<string>()
const deleted = new Set<string>()
/** version du serveur sur laquelle repose chaque fiche modifiée (null : fiche jamais envoyée) */
const bases = new Map<string, Card | null>()
let flushing: Promise<void> | null = null
const ranks = new Map<string, number>()
let settingsDirty = false
/** modèles modifiés ici, et rangement de la bibliothèque : la version la plus récente gagne (updatedAt) */
const tplDirty = new Set<string>()
let prefsDirty = false
const pending = () => dirty.size > 0 || deleted.size > 0 || settingsDirty || tplDirty.size > 0 || prefsDirty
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
  window.addEventListener('online', () => {
    if (pending()) schedule()
    else if (useCloud.getState().status === 'offline') setCloud({ status: 'saved' })
  })
  window.addEventListener('offline', () => setCloud({ status: 'offline' }))
  // en quittant la page : on confie tout de suite les écritures en attente à Firestore (cache local)
  const flushNow = () => pending() && void flush()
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
  if (dirty.size || deleted.size || tplDirty.size) {
    const ok = confirm('Certaines modifications ne sont pas encore envoyées (hors ligne ?). Se déconnecter quand même et les perdre ?')
    if (!ok) return
  }
  localStorage.removeItem(PENDING_KEY)
  await fbSignOut(auth)
  void import('./history').then((h) => h.clearHistory())
  // on ne laisse pas les fiches d'un compte dans le navigateur après déconnexion
  localStorage.removeItem(OWNER_KEY)
  forgetProfile()
  useStore.setState({ cards: [], templates: {}, templatePrefs: NO_PREFS, openCardId: null, prompterCardId: null, readerCardId: null })
}

/* ---------------- Synchro ---------------- */

function stop() {
  useRemote.setState({ write: null, host: null, command: null })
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
  bases.clear()
  ranks.clear()
  settingsDirty = false
  tplDirty.clear()
  prefsDirty = false
  firstSnapshot = true
}

/* ---------------- Modifications en attente (survivent à un rechargement hors ligne) ---------------- */

function savePending() {
  if (!user) return
  if (!dirty.size && !deleted.size) return localStorage.removeItem(PENDING_KEY)
  const data = { uid: user.uid, dirty: [...dirty], deleted: [...deleted], bases: Object.fromEntries([...bases].filter(([id]) => dirty.has(id))) }
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(data))
  } catch (e) {
    console.warn('[NextScenar] modifications en attente non sauvegardées', e)
  }
}

function loadPending(uid: string) {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as { uid: string; dirty: string[]; deleted: string[]; bases: Record<string, Card | null> } | null
    if (!p || p.uid !== uid) return
    p.dirty.forEach((id) => dirty.add(id))
    p.deleted.forEach((id) => deleted.add(id))
    Object.entries(p.bases).forEach(([id, b]) => bases.set(id, b))
  } catch {
    /* rien à reprendre */
  }
}

function begin(uid: string) {
  const owner = localStorage.getItem(OWNER_KEY)
  const local = useStore.getState().cards
  if (owner && owner !== uid) {
    // cache d'un autre compte : on repart de zéro
    applying = true
    useStore.setState({ cards: [], templates: {}, templatePrefs: NO_PREFS })
    applying = false
  } else if (!owner && local.length) {
    // fiches créées avant la connexion : on les envoie dans le compte
    // (les réglages du compte, eux, l'emportent sur ceux du navigateur)
    local.forEach((c) => {
      dirty.add(c.id)
      bases.set(c.id, null)
    })
    toast(`☁️ ${local.length} fiche${local.length > 1 ? 's' : ''} locale${local.length > 1 ? 's' : ''} ajoutée${local.length > 1 ? 's' : ''} à ton compte`)
  }
  if (owner === uid) loadPending(uid)
  localStorage.setItem(OWNER_KEY, uid)

  const userDoc = doc(db, 'users', uid)
  useRemote.setState({ write: (field, value) => setDoc(userDoc, { [field]: value }, { merge: true }) })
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
        const data = snap.data()
        // télécommande du prompteur (un objet neuf à chaque instantané : on ne garde que les vrais changements)
        const rs = useRemote.getState()
        const host = (data?.remote ?? null) as RemoteHost | null
        const command = (data?.remoteCmd ?? null) as RemoteCommand | null
        if (!same(host, rs.host) || !same(command, rs.command)) useRemote.setState({ host, command })
        const remote = data?.settings as Partial<Settings> | undefined
        if (remote && !settingsDirty) {
          applying = true
          useStore.setState((s) => ({ settings: { ...s.settings, ...remote } }))
          applying = false
        }
        // une réponse du cache peut être incomplète : on n'en déduit pas ce qui manque au serveur
        if (snap.exists() || !snap.metadata.fromCache) applyRemoteTemplates(data?.templates as SavedTemplates | undefined, data?.templatePrefs as TemplatePrefs | undefined, !snap.metadata.fromCache)
      },
      (err) => fail(err),
    ),
  )

  stopStore = useStore.subscribe((state, prev) => {
    if (applying) return
    if (state.cards !== prev.cards) {
      const before = new Map(prev.cards.map((c) => [c.id, c]))
      state.cards.forEach((c) => {
        const old = before.get(c.id)
        if (old === c) return
        // première modification depuis le dernier envoi : on retient la version d'avant comme base
        if (!dirty.has(c.id)) bases.set(c.id, old && !deleted.has(c.id) ? old : null)
        dirty.add(c.id)
        deleted.delete(c.id)
      })
      const now = new Set(state.cards.map((c) => c.id))
      prev.cards.forEach((c) => {
        if (!now.has(c.id)) {
          deleted.add(c.id)
          dirty.delete(c.id)
          bases.delete(c.id)
        }
      })
      schedule()
    }
    if (state.settings !== prev.settings) {
      settingsDirty = true
      schedule()
    }
    if (state.templates !== prev.templates) {
      Object.keys(state.templates).forEach((id) => state.templates[id] !== prev.templates[id] && tplDirty.add(id))
      schedule()
    }
    if (state.templatePrefs !== prev.templatePrefs) {
      prefsDirty = true
      schedule()
    }
  })
  if (pending()) schedule()
}

function applyRemoteTemplates(remote: SavedTemplates = {}, prefs: TemplatePrefs = NO_PREFS, fresh = false) {
  const st = useStore.getState()
  const { merged, newer } = mergeTemplates(st.templates, remote)
  const changed = Object.keys(merged).some((id) => merged[id] !== st.templates[id])
  const newPrefs = prefs.updatedAt > st.templatePrefs.updatedAt
  if (changed || newPrefs) {
    applying = true
    useStore.setState({ ...(changed && { templates: merged }), ...(newPrefs && { templatePrefs: prefs }) })
    applying = false
  }
  // modifiés hors ligne ou avant la connexion : le serveur ne les a pas encore
  if (!fresh) return
  newer.forEach((id) => tplDirty.add(id))
  if (st.templatePrefs.updatedAt > prefs.updatedAt) prefsDirty = true
  if (tplDirty.size || prefsDirty) schedule()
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
    readerCardId: s.readerCardId && merged.some((c) => c.id === s.readerCardId) ? s.readerCardId : null,
    prompterCardId: s.prompterCardId && merged.some((c) => c.id === s.prompterCardId) ? s.prompterCardId : null,
  }))
  applying = false
}

const sameCard = (a: Card, b: Card) => a.updatedAt === b.updatedAt && JSON.stringify(a) === JSON.stringify(b)

function schedule(delay = DELAY) {
  if (timer) clearTimeout(timer)
  savePending()
  if (!navigator.onLine) return setCloud({ status: 'offline' })
  setCloud({ status: 'saving' })
  timer = setTimeout(() => void flush(), delay)
}

/** Une seule synchro à la fois ; celle d'après reprend ce qui a changé entre-temps */
async function flush(): Promise<void> {
  if (timer) clearTimeout(timer)
  timer = null
  if (flushing) {
    await flushing
    if (pending()) return flush()
    return
  }
  flushing = send().finally(() => (flushing = null))
  return flushing
}

const strip = (d: Card & { rank?: number }): Card => {
  const { rank: _rank, ...card } = d
  void _rank
  return card
}
const clean = <T>(x: T): T => JSON.parse(JSON.stringify(x))

async function send() {
  if (!user) return
  const uid = user.uid
  // hors ligne : tout reste en attente (localStorage) jusqu'au retour du réseau
  if (!navigator.onLine) {
    savePending()
    return setCloud({ status: 'offline' })
  }
  const cards = useStore.getState().cards
  const index = new Map(cards.map((c, i) => [c.id, i]))
  const toSend = cards.filter((c, i) => dirty.has(c.id) || ranks.get(c.id) !== i)
  const toDelete = [...deleted]
  const sendSettings = settingsDirty
  const sentDirty = new Set(dirty)
  const sentCards = new Map(toSend.filter((c) => sentDirty.has(c.id)).map((c) => [c.id, c]))
  settingsDirty = false

  try {
    const resolved = new Map<string, Card>()
    let merges = 0
    if (toSend.length || toDelete.length) {
      await runTransaction(db, async (tx) => {
        resolved.clear()
        merges = 0
        const refs = toSend.map((c) => doc(db, 'users', uid, 'cards', c.id))
        const snaps = await Promise.all(refs.map((r) => (sentDirty.has(r.id) ? tx.get(r) : Promise.resolve(null))))
        toSend.forEach((local, k) => {
          let card = local
          const snap = snaps[k]
          if (snap?.exists() && sentDirty.has(local.id)) {
            const server = clean(strip(snap.data() as Card & { rank?: number }))
            const base = bases.get(local.id) ?? null
            // le serveur a bougé depuis notre base : un autre appareil a écrit entre-temps
            if (!same(server, base ? clean(base) : null) && !same(server, clean(local))) {
              card = mergeCards(base ? clean(base) : null, clean(local), server)
              merges++
            }
          }
          resolved.set(local.id, card)
          tx.set(refs[k], clean({ ...card, rank: index.get(local.id) ?? 0 }))
        })
        toDelete.forEach((id) => tx.delete(doc(db, 'users', uid, 'cards', id)))
      })
    }
    // envoyé : la base de chaque fiche devient la version du serveur
    toSend.forEach((c) => ranks.set(c.id, index.get(c.id) ?? 0))
    toDelete.forEach((id) => {
      deleted.delete(id)
      ranks.delete(id)
    })
    applyResolved(resolved, sentCards)
    if (merges) toast(`🔀 ${merges} fiche${merges > 1 ? 's' : ''} modifiée${merges > 1 ? 's' : ''} sur un autre appareil : versions fusionnées`, undefined, 6000)

    if (sendSettings) {
      try {
        await setDoc(doc(db, 'users', uid), { settings: useStore.getState().settings, updatedAt: Date.now() }, { merge: true })
      } catch (e) {
        settingsDirty = true
        throw e
      }
    }
    await sendTemplates(uid)
    savePending()
    if (pending()) schedule()
    else setCloud({ status: 'saved', error: undefined })
  } catch (err) {
    settingsDirty ||= sendSettings
    savePending()
    const code = (err as { code?: string }).code
    // réseau capricieux : on réessaie un peu plus tard, sans alarmer
    if (!navigator.onLine || code === 'unavailable' || code === 'deadline-exceeded' || code === 'aborted') {
      setCloud({ status: navigator.onLine ? 'saving' : 'offline' })
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => void flush(), RETRY)
      return
    }
    fail(err)
  }
}

/** Chaque modèle est écrit d'un bloc, sauf si le serveur en a déjà une version plus récente */
async function sendTemplates(uid: string) {
  if (!tplDirty.size && !prefsDirty) return
  const { templates, templatePrefs } = useStore.getState()
  tplDirty.forEach((id) => templates[id] ?? tplDirty.delete(id))
  const ids = [...tplDirty]
  const userDoc = doc(db, 'users', uid)
  await runTransaction(db, async (tx) => {
    const server = (await tx.get(userDoc)).data()
    const remote = (server?.templates ?? {}) as SavedTemplates
    const send = ids.filter((id) => !(remote[id]?.updatedAt >= templates[id].updatedAt))
    const withPrefs = prefsDirty && templatePrefs.updatedAt > ((server?.templatePrefs as TemplatePrefs | undefined)?.updatedAt ?? 0)
    if (!send.length && !withPrefs) return
    tx.set(
      userDoc,
      { templates: Object.fromEntries(send.map((id) => [id, clean(templates[id])])), ...(withPrefs && { templatePrefs: clean(templatePrefs) }) },
      { mergeFields: [...send.map((id) => new FieldPath('templates', id)), ...(withPrefs ? ['templatePrefs'] : [])] },
    )
  })
  // modifié pendant l'envoi : reste à renvoyer
  const now = useStore.getState()
  ids.forEach((id) => now.templates[id] === templates[id] && tplDirty.delete(id))
  if (now.templatePrefs === templatePrefs) prefsDirty = false
}

/**
 * Après l'envoi : chaque fiche envoyée prend la version écrite sur le serveur (fusion comprise),
 * sans perdre ce qui a été tapé pendant l'envoi.
 */
function applyResolved(resolved: Map<string, Card>, sent: Map<string, Card>) {
  const current = useStore.getState().cards
  let changed = false
  const cards = current.map((c) => {
    const out = resolved.get(c.id)
    const sentVersion = sent.get(c.id)
    if (!out || !sentVersion) return c
    if (c === sentVersion) {
      // rien tapé depuis : la fiche est à jour
      dirty.delete(c.id)
      bases.delete(c.id)
      if (out === c) return c
      changed = true
      return out
    }
    // tapé pendant l'envoi : la saisie reste en attente, par-dessus la version envoyée
    bases.set(c.id, out)
    if (out === sentVersion) return c
    changed = true
    return mergeCards(clean(sentVersion), clean(c), clean(out))
  })
  if (!changed) return
  applying = true
  useStore.setState({ cards })
  applying = false
}

function fail(err: unknown) {
  const code = (err as { code?: string }).code
  console.error('[NextScenar] Firestore', err)
  setCloud({ ready: true, status: 'error', error: code === 'permission-denied' ? 'Accès refusé par les règles Firestore' : (err as Error).message })
}
