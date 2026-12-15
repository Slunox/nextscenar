import type { Card, StatusId } from './types'
import { CATEGORIES } from './templates'

const rid = () => Math.random().toString(36).slice(2, 10)

const fill: Record<string, string> = {
  Accroche:
    '<p>Et si je vous disais que <strong>la meilleure série de l’année</strong> est passée complètement sous les radars ?</p>',
  Intro:
    '<p>Salut à tous et bienvenue sur la chaîne ! Aujourd’hui on parle d’une série qui m’a littéralement scotché à mon canapé.</p>',
  'Synopsis (sans spoil)':
    '<p>Une équipe de bras cassés doit mener une mission impossible… et évidemment, rien ne se passe comme prévu.</p>',
  'Ce que j’ai aimé':
    '<ul><li><p>Une écriture <mark>ultra rythmée</mark></p></li><li><p>Un casting impeccable</p></li><li><p>La bande-son</p></li></ul>',
}

function make(categoryId: string, title: string, status: StatusId, filled: number, extra: Partial<Card> = {}): Card {
  const cat = CATEGORIES.find((c) => c.id === categoryId)!
  const now = Date.now()
  return {
    id: rid(),
    title,
    categoryId,
    status,
    sections: cat.sections.map((s, i) => ({
      id: rid(),
      title: s.title,
      hint: s.hint,
      spoiler: s.spoiler,
      mediaSlot: s.withMedia,
      content: i < filled ? (fill[s.title] ?? `<p>Texte de la section « ${s.title} ». Clique pour l’éditer.</p>`) : (s.content ?? ''),
    })),
    checklist: (cat.checklist ?? []).map((text, i) => ({ id: rid(), text, done: i < filled / 3 })),
    tags: [],
    priority: 'normal',
    createdAt: now,
    updatedAt: now,
    ...extra,
  }
}

export function demoCards(): Card[] {
  return [
    make('top5', 'Top 5 des séries SF de 2026', 'idea', 0, { tags: ['sf'] }),
    make('upcoming', 'Les sorties de janvier', 'idea', 1, { priority: 'high' }),
    make('series-review', 'Avis : ma série coup de cœur', 'writing', 4, { tags: ['saison 1'] }),
    make('watchlog', 'Mes visionnages de décembre', 'writing', 2),
    make('movie-review', 'Critique du blockbuster de Noël', 'ready', 8, {
      shootDate: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10),
      priority: 'high',
    }),
    make('news', 'Le trailer qui a tout cassé', 'shot', 5),
    make('free', 'FAQ : vos questions', 'published', 3),
  ]
}
