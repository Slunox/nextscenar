import type { Card } from './types'
import { textParts } from './sections'
import { sectionWords, stripHtml } from './store'

/**
 * Description YouTube : accroche, chapitres avec leurs horodatages (estimés d'après le débit
 * de parole) et hashtags. YouTube n'affiche les chapitres qu'avec au moins 3 chapitres,
 * le premier à 0:00, chacun d'au moins 10 secondes.
 */

export const timecode = (s: number) => {
  s = Math.round(s)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

export function youtubeDescription(card: Card, wpm: number) {
  const parts = card.sections.filter((s) => sectionWords(s) > 0)
  const chapters: { at: number; title: string; length: number }[] = []
  let t = 0
  for (const s of parts) {
    const length = (sectionWords(s) / wpm) * 60
    chapters.push({ at: t, title: s.title.trim() || 'Sans titre', length })
    t += length
  }
  const warnings: string[] = []
  if (chapters.length < 3) warnings.push('YouTube n’affiche les chapitres qu’à partir de 3 sections écrites.')
  const short = chapters.filter((c) => c.length < 10)
  if (short.length) warnings.push(`Chapitres de moins de 10 s (ignorés par YouTube) : ${short.map((c) => `« ${c.title} »`).join(', ')}.`)

  // accroche : le début de la première section, en une phrase ou deux
  const first = parts[0] ? stripHtml(textParts(parts.slice(0, 1)).map((x) => x.content).join(' ')).replace(/\s+/g, ' ').trim() : ''
  const hook = first.length > 220 ? first.slice(0, first.lastIndexOf(' ', 220)) + '…' : first
  const m = card.media
  const lines: string[] = []
  if (hook) lines.push(hook, '')
  if (m) lines.push(`🎬 ${m.title}${m.year ? ` (${m.year})` : ''}${m.network ? ` · ${m.network}` : ''}${m.providers?.length ? ` · dispo sur ${m.providers.slice(0, 3).join(', ')}` : ''}`, '')
  if (chapters.length) {
    lines.push('⏱️ Chapitres', ...chapters.map((c) => `${timecode(c.at)} ${c.title}`), '')
  }
  if (card.tags.length) lines.push(card.tags.slice(0, 5).map((x) => `#${x.replace(/\s+/g, '')}`).join(' '))
  return { text: lines.join('\n').trim(), chapters, warnings }
}
