import type { Card, StatusId } from './types'
import { STATUSES } from './templates'
import { uid } from './store'

/**
 * Lecture d'un fichier de sauvegarde : un tableau de fiches, ou { cards: [...] }.
 * Les fiches invalides sont écartées, les champs manquants complétés : un fichier
 * abîmé ou d'une ancienne version ne doit jamais casser l'appli.
 */
const STATUS_IDS = new Set<string>(STATUSES.map((s) => s.id))
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

export function parseBackup(text: string, now = Date.now()): { cards: Card[]; skipped: number } {
  const data: unknown = JSON.parse(text)
  const raw = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.cards) ? data.cards : null
  if (!raw) throw new Error('format inconnu')
  const cards: Card[] = []
  let skipped = 0
  for (const c of raw) {
    if (!isObj(c) || typeof c.id !== 'string' || !c.id || typeof c.title !== 'string') {
      skipped++
      continue
    }
    const sections = (Array.isArray(c.sections) ? c.sections : []).filter(isObj).map((s) => {
      const items = (Array.isArray(s.items) ? s.items : []).filter(isObj).map((i) => ({ ...i, id: str(i.id) || uid(), title: str(i.title), content: str(i.content) }))
      return {
        ...s,
        id: str(s.id) || uid(),
        title: str(s.title, 'Section'),
        content: str(s.content),
        items: items.length ? items : undefined,
      }
    })
    const checklist = (Array.isArray(c.checklist) ? c.checklist : []).filter(isObj).map((i) => ({ id: str(i.id) || uid(), text: str(i.text), done: i.done === true }))
    const takes = (Array.isArray(c.takes) ? c.takes : [])
      .filter(isObj)
      .map((t) => ({ id: str(t.id) || uid(), at: num(t.at, now), t: num(t.t, 0), section: str(t.section), good: t.good === true }))
    cards.push({
      ...(c as unknown as Card),
      categoryId: str(c.categoryId, 'free'),
      status: (STATUS_IDS.has(c.status as string) ? c.status : 'idea') as StatusId,
      sections,
      checklist,
      takes: takes.length ? takes : undefined,
      tags: (Array.isArray(c.tags) ? c.tags : []).filter((t): t is string => typeof t === 'string'),
      createdAt: num(c.createdAt, now),
      updatedAt: num(c.updatedAt, now),
    })
  }
  return { cards, skipped }
}
