/** Mode lecture : réglages d'affichage (propres à cet appareil) et sections déjà dites */

export interface ReaderPrefs {
  size: number
  spacing: 'tight' | 'normal' | 'wide'
  paper: 'black' | 'grey' | 'paper'
  /** une section à la fois, au lieu de toute la fiche à la suite */
  single: boolean
  titles: boolean
  /** seulement les passages surlignés, en gras, les sous-titres et les listes */
  points: boolean
  spoilers: boolean
  tones: boolean
}

export const SIZE = { min: 14, max: 72 }
const DEFAULTS: ReaderPrefs = { size: 24, spacing: 'normal', paper: 'black', single: false, titles: true, points: false, spoilers: true, tones: true }
const PREFS_KEY = 'nextscenar-reader'
const SAID_KEY = 'nextscenar-reader-said'

const read = <T>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* stockage plein : le réglage vaut pour cette séance */
  }
}

export const loadPrefs = (): ReaderPrefs => ({ ...DEFAULTS, ...read<Partial<ReaderPrefs>>(PREFS_KEY) })
export const savePrefs = (p: ReaderPrefs) => write(PREFS_KEY, p)

/** on ne retient que la dernière fiche lue : l'avancement survit à une appli fermée en plein tournage */
export const loadSaid = (cardId: string): string[] => {
  const s = read<{ card: string; ids: string[] }>(SAID_KEY)
  return s?.card === cardId && Array.isArray(s.ids) ? s.ids : []
}
export const saveSaid = (cardId: string, ids: string[]) => write(SAID_KEY, { card: cardId, ids })

/** Repères d'un texte : surligné, gras, sous-titres, listes ; à défaut, sa première phrase */
export function keyPoints(html: string): { points: string[]; fallback: boolean } {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const sel = 'h2, h3, li, mark, strong'
  const points = [...doc.body.querySelectorAll(sel)]
    .filter((el) => !el.parentElement?.closest(sel))
    .map((el) => el.textContent?.trim() ?? '')
    .filter(Boolean)
  if (points.length) return { points, fallback: false }
  const text = [...doc.body.children].map((el) => el.textContent?.trim()).find(Boolean) ?? ''
  const first = /^.*?[.!?…]+(?=\s|$)/.exec(text)?.[0] ?? text
  return { points: first ? [first] : [], fallback: true }
}
