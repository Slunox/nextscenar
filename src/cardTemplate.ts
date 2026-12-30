import type { NewTemplate } from './addTemplate'
import type { Card, TemplateLook } from './types'
import { TEMPLATE_COLORS } from './templates'
import { FILM, varToken } from './variables'
import { uid } from './uid'

const noTokens = (s: string) => s.replace(/\{\{|\}\}/g, '')
const hasText = (html: string) => !!html.replace(/<[^>]+>|&nbsp;/g, '').trim()

/** Modèle tiré d'une fiche : ses blocs dans l'ordre, avec ou sans leurs textes */
export function templateFromCard(card: Card, label: string, look: TemplateLook, keepTexts: boolean): NewTemplate {
  const film = card.media?.title
  const title = noTokens(card.title)
  return {
    label: label.trim() || 'Nouveau modèle',
    emoji: look.emoji,
    color: /^#[0-9a-f]{6}$/i.test(look.color) ? look.color : TEMPLATE_COLORS[0],
    description: '',
    needsMedia: !!film,
    // « Avis : Dune » devient « Avis : [film de la fiche] » ; un titre propre à la fiche ne se reprend pas
    title: film && title.includes(film) ? title.replace(film, varToken(FILM)) : '',
    vars: [],
    blocks: (card.sections.length ? card.sections : [{ id: '', title: 'Intro', content: '' }]).map((s) => {
      const linked = s.media ? noTokens(s.title).replace(` — ${s.media.title}`, '') : noTokens(s.title)
      const items = (s.items ?? []).map((i) => ({ id: uid(), content: keepTexts ? i.content : '' }))
      return {
        id: uid(),
        title: linked,
        content: keepTexts && hasText(s.content) ? s.content : '',
        ...(s.hint && { hint: s.hint }),
        ...(s.spoiler && { spoiler: true }),
        ...(s.tone && { tone: s.tone }),
        ...((s.media || s.mediaSlot) && { withMedia: true }),
        ...(items.length && { items }),
      }
    }),
    checklist: card.checklist.map((c) => c.text),
    tags: [...card.tags],
    ...(card.targetMinutes && { targetMinutes: card.targetMinutes }),
  }
}
