/**
 * Historique des versions de chaque fiche, gardé dans ce navigateur (IndexedDB).
 *
 * Pendant l'écriture, la version d'avant est mise de côté au plus toutes les 10 minutes ;
 * on garde les 40 plus récentes par fiche. Rien n'est envoyé dans le cloud.
 */
import { useStore } from './store'
import type { Card } from './types'

export interface Version {
  id?: number
  cardId: string
  at: number
  reason: 'auto' | 'restore' | 'delete'
  card: Card
}

const DB = 'nextscenar-history'
const STORE = 'versions'
const EVERY = 10 * 60 * 1000
const KEEP = 40

let dbp: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => {
      const s = req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
      s.createIndex('cardId', 'cardId')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbp = null
      reject(req.error)
    }
  }))
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
  })

export async function listVersions(cardId: string): Promise<Version[]> {
  const db = await open()
  const req = db.transaction(STORE).objectStore(STORE).index('cardId').getAll(cardId)
  const all = await new Promise<Version[]>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result as Version[])
    req.onerror = () => reject(req.error)
  })
  return all.sort((a, b) => b.at - a.at)
}

/** Fiches supprimées (la dernière version de chacune), hors celles revenues depuis (« present ») */
export async function listDeleted(present: Set<string>): Promise<Version[]> {
  const db = await open()
  const req = db.transaction(STORE).objectStore(STORE).getAll()
  const all = await new Promise<Version[]>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result as Version[])
    req.onerror = () => reject(req.error)
  })
  const last = new Map<string, Version>()
  for (const v of all) {
    if (v.reason !== 'delete' || present.has(v.cardId)) continue
    if (v.at >= (last.get(v.cardId)?.at ?? 0)) last.set(v.cardId, v)
  }
  return [...last.values()].sort((a, b) => b.at - a.at)
}

/** Efface définitivement toutes les versions de ces fiches */
export async function forgetCards(ids: string[]) {
  const db = await open()
  const tx = db.transaction(STORE, 'readwrite')
  const store = tx.objectStore(STORE)
  for (const id of ids) {
    const keys = store.index('cardId').getAllKeys(id)
    keys.onsuccess = () => keys.result.forEach((k) => store.delete(k))
  }
  await done(tx)
}

export async function saveVersion(card: Card, reason: Version['reason'] = 'auto') {
  try {
    const db = await open()
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    store.add({ cardId: card.id, at: Date.now(), reason, card: structuredClone(card) } satisfies Version)
    // on ne garde que les plus récentes
    const keys = store.index('cardId').getAllKeys(card.id)
    keys.onsuccess = () => {
      const ids = keys.result as number[]
      ids.slice(0, Math.max(0, ids.length - KEEP)).forEach((k) => store.delete(k))
    }
    await done(tx)
    lastSaved.set(card.id, Date.now())
  } catch (e) {
    console.warn('[NextScenar] historique indisponible', e)
  }
}

/** Efface tout l'historique (déconnexion : rien d'un compte ne reste dans le navigateur) */
export async function clearHistory() {
  const db = await open().catch(() => null)
  if (!db) return
  const tx = db.transaction(STORE, 'readwrite')
  tx.objectStore(STORE).clear()
  await done(tx).catch(() => {})
}

const lastSaved = new Map<string, number>()

/** Surveille le store : à la première modification d'une fiche, puis toutes les 10 minutes, on garde la version d'avant */
export function startHistory() {
  if (typeof indexedDB === 'undefined') return
  useStore.subscribe((state, prev) => {
    if (state.cards === prev.cards) return
    const before = new Map(prev.cards.map((c) => [c.id, c]))
    const now = Date.now()
    const ids = new Set(state.cards.map((c) => c.id))
    for (const c of state.cards) {
      const old = before.get(c.id)
      if (!old || old === c) continue
      if (now - (lastSaved.get(c.id) ?? 0) < EVERY) continue
      lastSaved.set(c.id, now)
      // la version d'avant cette séance d'écriture
      void saveVersion(old)
    }
    // fiche supprimée à la main : on la garde dans l'historique
    // (pas lors d'un vidage complet : déconnexion, changement de compte ;
    // la suppression de la toute dernière fiche est gardée par l'éditeur)
    const removed = prev.cards.filter((c) => !ids.has(c.id))
    if (removed.length === 1 && state.cards.length) void saveVersion(removed[0], 'delete')
  })
}
