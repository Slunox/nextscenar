import type { Section, Tone } from './types'

export const TONES: { id: Tone | undefined; label: string }[] = [
  { id: 'positive', label: 'Positif' },
  { id: undefined, label: 'Neutre' },
  { id: 'negative', label: 'Négatif' },
]

/** Balance d'une fiche : +1 par bloc positif, −1 par négatif ; une section qui a des sous-blocs compte à travers eux */
export function toneBalance(sections: Section[]) {
  const blocks = sections.flatMap((s): { tone?: Tone }[] => (s.items?.length ? s.items : [s]))
  const positive = blocks.filter((s) => s.tone === 'positive').length
  const negative = blocks.filter((s) => s.tone === 'negative').length
  return { positive, negative, neutral: blocks.length - positive - negative, score: positive - negative }
}
