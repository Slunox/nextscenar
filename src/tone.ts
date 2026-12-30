import { countWords } from './store'
import type { Section, Tone } from './types'

export const TONES: { id: Tone | undefined; label: string }[] = [
  { id: 'positive', label: 'Positif' },
  { id: undefined, label: 'Neutre' },
  { id: 'negative', label: 'Négatif' },
]

export interface Balance {
  positive: number
  negative: number
  neutral: number
  /** part du positif face au négatif (0 à 1), null si rien n'est marqué */
  share: number | null
  label: string
}

/**
 * Balance positif / négatif d'une fiche, en temps de parole (nombre de mots) ;
 * tant que les sections marquées sont vides, chacune compte pour une.
 */
export function toneBalance(sections: Section[]): Balance {
  const of = (t: Tone) => sections.filter((s) => s.tone === t)
  const words = (list: Section[]) => list.reduce((n, s) => n + countWords(s.content), 0)
  const pos = of('positive')
  const neg = of('negative')
  const w = [words(pos), words(neg)]
  const [p, n] = w[0] + w[1] > 0 ? w : [pos.length, neg.length]
  const share = pos.length + neg.length ? p / (p + n) : null
  return {
    positive: pos.length,
    negative: neg.length,
    neutral: sections.length - pos.length - neg.length,
    share,
    label:
      share === null ? '' : share >= 0.85 ? 'Très positif' : share >= 0.58 ? 'Plutôt positif' : share > 0.42 ? 'Équilibré' : share > 0.15 ? 'Plutôt négatif' : 'Très négatif',
  }
}
