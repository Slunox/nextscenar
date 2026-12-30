import { Frown, Meh, Smile } from 'lucide-react'
import type { Tone } from '../types'

/** Visage d'un avis, annoncé aux lecteurs d'écran ; avec `button`, muet (le bouton a déjà un nom) et présent aussi pour un avis neutre */
export function ToneIcon({ tone, size, button }: { tone?: Tone; size: number | string; button?: boolean }) {
  if (tone === 'positive') return <Smile size={size} className="tone-pos" aria-label={button ? undefined : 'Positif'} />
  if (tone === 'negative') return <Frown size={size} className="tone-neg" aria-label={button ? undefined : 'Négatif'} />
  return button ? <Meh size={size} /> : null
}
