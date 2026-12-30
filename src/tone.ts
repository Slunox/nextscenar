import type { Section, Tone } from './types'

export const TONES: { id: Tone | undefined; label: string }[] = [
  { id: 'positive', label: 'Positif' },
  { id: undefined, label: 'Neutre' },
  { id: 'negative', label: 'Négatif' },
]

/** Balance d'une fiche : +1 par bloc positif, −1 par négatif, quel que soit son nombre de sous-parties */
export function toneBalance(sections: Section[]) {
  const positive = sections.filter((s) => s.tone === 'positive').length
  const negative = sections.filter((s) => s.tone === 'negative').length
  return { positive, negative, neutral: sections.length - positive - negative, score: positive - negative }
}
