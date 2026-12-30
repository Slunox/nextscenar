import { create } from 'zustand'
import type { Card } from './types'
import { stripHtml } from './store'
import { textParts } from './sections'

/**
 * Recherche plein texte : sans tenir compte des accents ni des majuscules, tous les mots
 * doivent apparaître quelque part dans la fiche (titre, film/série, tags, script).
 * Les cartes affichent l'extrait du script où le premier mot a été trouvé, surligné.
 */

/** texte en minuscules sans accents, et pour chaque caractère sa position dans le texte d'origine */
export function fold(s: string) {
  let out = ''
  const map: number[] = []
  for (let i = 0; i < s.length; i++) {
    const f = s[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    for (const ch of f) {
      out += ch
      map.push(i)
    }
  }
  return { text: out, map }
}

export const terms = (q: string) => fold(q.trim()).text.split(/\s+/).filter(Boolean)

const cache = new WeakMap<Card, string>()
/** tout le texte d'une fiche, replié, calculé une fois par version de la fiche */
export function haystack(c: Card) {
  let s = cache.get(c)
  if (s === undefined) {
    s = fold([c.title, c.media?.title ?? '', c.media?.originalTitle ?? '', c.tags.join(' '), ...textParts(c.sections).map((x) => `${x.title}\n${stripHtml(x.content)}`)].join('\n')).text
    cache.set(c, s)
  }
  return s
}

export const matches = (c: Card, words: string[]) => {
  if (!words.length) return true
  const h = haystack(c)
  return words.every((w) => h.includes(w))
}

export interface Snippet {
  section: string
  before: string
  hit: string
  after: string
}

/** extrait du script autour du premier mot trouvé (rien si le mot n'est que dans le titre) */
export function snippet(c: Card, words: string[], radius = 48): Snippet | null {
  if (!words.length || fold(c.title).text.includes(words[0])) return null
  for (const s of textParts(c.sections)) {
    const text = stripHtml(s.content).replace(/\s+/g, ' ').trim()
    const f = fold(text)
    const at = f.text.indexOf(words[0])
    if (at < 0) continue
    const start = f.map[at]
    const end = f.map[at + words[0].length - 1] + 1
    let from = Math.max(0, start - radius)
    let to = Math.min(text.length, end + radius * 1.5)
    // coupe sur des espaces, pas au milieu d'un mot
    if (from > 0) from = text.indexOf(' ', from) + 1 || from
    if (to < text.length) to = text.lastIndexOf(' ', to) > end ? text.lastIndexOf(' ', to) : to
    return {
      section: s.title,
      before: (from > 0 ? '… ' : '') + text.slice(from, start),
      hit: text.slice(start, end),
      after: text.slice(end, to) + (to < text.length ? ' …' : ''),
    }
  }
  return null
}

/** recherche en cours (pour les extraits affichés sur les cartes) */
export const useSearch = create<{ words: string[] }>(() => ({ words: [] }))
