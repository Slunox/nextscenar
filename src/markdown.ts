import type { Card } from './types'
import { stripHtml } from './store'

/** Script de la fiche en Markdown (titres de sections, texte brut) */
export function scriptMarkdown(card: Card) {
  const m = card.media
  const lines = [`# ${card.title}`, '']
  if (m) lines.push(`> ${m.title}${m.year ? ` (${m.year})` : ''}${m.overview ? ` — ${m.overview}` : ''}`, '')
  card.sections.forEach((s) => lines.push(`## ${s.title}${s.spoiler ? ' ⚠️ SPOILER' : ''}`, '', stripHtml(s.content).trim(), ''))
  return lines.join('\n')
}
