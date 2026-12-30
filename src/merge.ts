/**
 * Fusion à trois versions d'une fiche modifiée sur deux appareils en même temps.
 *
 *   base   : la dernière version que cet appareil avait reçue du serveur (l'ancêtre commun)
 *   local  : la version de cet appareil
 *   remote : la version actuelle du serveur (écrite par un autre appareil depuis)
 *
 * Règle : ce qu'un seul côté a modifié est gardé. Si les deux ont modifié le même champ,
 * la modification la plus récente gagne — sauf pour le texte d'une section : là, rien n'est
 * perdu, l'autre version est gardée dans `conflict` pour que l'utilisateur choisisse.
 */
import type { Card, ChecklistItem, Section } from './types'
import { textParts } from './sections'

/** Égalité profonde, indépendante de l'ordre des clés et des champs undefined */
export function same(a: unknown, b: unknown): boolean {
  return stable(a) === stable(b)
}
function stable(v: unknown): string {
  return JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, x[k]]))
      : x,
  )
}

/** Valeur d'un champ : le côté qui a changé gagne ; si les deux ont changé, `tie` décide */
function pick<T>(base: T, local: T, remote: T, tie: 'local' | 'remote'): T {
  if (same(local, base)) return remote
  if (same(remote, base) || same(local, remote)) return local
  return tie === 'local' ? local : remote
}

function mergeSet(base: string[], local: string[], remote: string[]): string[] {
  const b = new Set(base)
  const l = new Set(local)
  const r = new Set(remote)
  const keep = (x: string) => (l.has(x) && r.has(x)) || (l.has(x) && !b.has(x)) || (r.has(x) && !b.has(x))
  return [...new Set([...local, ...remote])].filter(keep)
}

/** Fusion d'une liste d'éléments avec un id (sections, checklist) */
function mergeList<T extends { id: string }>(
  base: T[],
  local: T[],
  remote: T[],
  mergeItem: (b: T | undefined, l: T, r: T) => T,
): T[] {
  const B = new Map(base.map((x) => [x.id, x]))
  const L = new Map(local.map((x) => [x.id, x]))
  const R = new Map(remote.map((x) => [x.id, x]))
  const out = new Map<string, T>()
  for (const id of new Set([...L.keys(), ...R.keys()])) {
    const b = B.get(id)
    const l = L.get(id)
    const r = R.get(id)
    if (l && r) out.set(id, mergeItem(b, l, r))
    else if (l) {
      // absent du serveur : nouveau ici, ou supprimé là-bas (on le garde seulement s'il a été modifié ici)
      if (!b || !same(l, b)) out.set(id, l)
    } else if (r) {
      if (!b || !same(r, b)) out.set(id, r)
    }
  }
  // ordre : celui du côté qui l'a changé (sinon le local), les éléments manquants à leur place dans l'autre
  const localOrder = local.map((x) => x.id)
  const remoteOrder = remote.map((x) => x.id)
  const baseOrder = base.map((x) => x.id).filter((id) => L.has(id) && R.has(id))
  const lo = localOrder.filter((id) => R.has(id))
  const primary = same(lo, baseOrder) ? remoteOrder : localOrder
  const secondary = primary === remoteOrder ? localOrder : remoteOrder
  const order = primary.filter((id) => out.has(id))
  secondary.forEach((id, i) => {
    if (!out.has(id) || order.includes(id)) return
    const prev = secondary.slice(0, i).reverse().find((p) => order.includes(p))
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, id)
  })
  return order.map((id) => out.get(id)!)
}

function mergeSection(b: Section | undefined, l: Section, r: Section, tie: 'local' | 'remote', at: number): Section {
  const base = b ?? ({} as Section)
  const merged: Section = { ...l }
  for (const k of ['title', 'spoiler', 'tone', 'hint', 'media', 'mediaSlot', 'origin', 'collapsed'] as const) {
    ;(merged as unknown as Record<string, unknown>)[k] = pick(base[k], l[k], r[k], tie)
  }
  const lc = l.content
  const rc = r.content
  if (same(lc, base.content) || same(lc, rc)) merged.content = rc
  else if (same(rc, base.content)) merged.content = lc
  else {
    // texte modifié des deux côtés : on garde la version locale et on met l'autre de côté
    merged.content = lc
    merged.conflict = { content: rc, at }
  }
  if (!merged.tone) delete merged.tone
  // sous-blocs : fusionnés un par un, comme les sections
  const items = mergeList(base.items ?? [], l.items ?? [], r.items ?? [], (x, a, c) => {
    // même règle que pour une section, dont le sous-bloc n'a que le texte
    const { id, content, conflict } = mergeSection(x as Section | undefined, a as Section, c as Section, tie, at)
    return conflict ? { id, content, conflict } : { id, content }
  })
  if (items.length) merged.items = items
  else delete merged.items
  // un conflit déjà signalé d'un côté reste signalé tant que personne ne l'a réglé
  merged.conflict ??= pick(base.conflict, l.conflict, r.conflict, tie)
  if (!merged.conflict) delete merged.conflict
  return merged
}

function mergeCheck(b: ChecklistItem | undefined, l: ChecklistItem, r: ChecklistItem, tie: 'local' | 'remote'): ChecklistItem {
  const base = b ?? ({} as ChecklistItem)
  return { id: l.id, text: pick(base.text, l.text, r.text, tie), done: pick(base.done, l.done, r.done, tie) }
}

export function mergeCards(base: Card | null, local: Card, remote: Card, now = Date.now()): Card {
  const tie = local.updatedAt >= remote.updatedAt ? 'local' : 'remote'
  const b = base ?? ({ sections: [], checklist: [], tags: [] } as unknown as Card)
  const card: Card = { ...local }
  for (const k of ['title', 'categoryId', 'status', 'media', 'shootDate', 'priority', 'targetMinutes', 'publishedAt', 'look', 'template'] as const) {
    ;(card as unknown as Record<string, unknown>)[k] = pick(b[k], local[k], remote[k], tie)
  }
  card.tags = mergeSet(b.tags ?? [], local.tags ?? [], remote.tags ?? [])
  card.checklist = mergeList(b.checklist ?? [], local.checklist ?? [], remote.checklist ?? [], (x, l, r) => mergeCheck(x, l, r, tie))
  card.sections = mergeList(b.sections ?? [], local.sections ?? [], remote.sections ?? [], (x, l, r) => mergeSection(x, l, r, tie, now))
  // prises : celles des deux appareils, dans l'ordre du tournage
  const takes = mergeList(b.takes ?? [], local.takes ?? [], remote.takes ?? [], (_, l) => l).sort((x, y) => x.at - y.at)
  card.takes = takes.length ? takes : undefined
  card.createdAt = Math.min(local.createdAt, remote.createdAt)
  card.updatedAt = Math.max(local.updatedAt, remote.updatedAt, now)
  for (const k of Object.keys(card) as (keyof Card)[]) if (card[k] === undefined) delete card[k]
  return card
}

export const hasConflict = (c: Card) => textParts(c.sections).some((s) => s.conflict)
