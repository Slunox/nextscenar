import type { SavedTemplate, Status, Template, TemplateBlock, TemplatePrefs, TemplateVar } from './types'

export const STATUSES: Status[] = [
  { id: 'idea', label: 'Idées', hint: 'En vrac, à creuser', color: '#8b8fa3' },
  { id: 'writing', label: 'Écriture', hint: 'Script en cours', color: '#f5b740' },
  { id: 'ready', label: 'Prêt à tourner', hint: 'Script validé', color: '#3fd0c9' },
  { id: 'shot', label: 'Tourné', hint: 'Rushes dans la boîte', color: '#7c8cff' },
  { id: 'editing', label: 'Montage', hint: 'Cut, son, miniature', color: '#c77dff' },
  { id: 'published', label: 'Publié', hint: 'En ligne 🎉', color: '#4ade80' },
]
export const getStatus = (id: string) => STATUSES.find((s) => s.id === id) ?? STATUSES[0]

/** Couleurs proposées pour un modèle, et données tour à tour aux variables */
export const TEMPLATE_COLORS = ['#ff5c8a', '#ff8a3d', '#f5b740', '#4ade80', '#3fd0c9', '#4aa8ff', '#7c8cff', '#c77dff', '#8b8fa3']
export const VAR_COLORS = ['#a996ff', '#ff86ae', '#5fe0d9', '#ffc46b', '#8fd3ff', '#7ee2a0', '#ff9f7a', '#e58cff']

const P = (t: string) => `<p>${t}</p>`
const V = (id: string) => `<span data-var="${id}"></span>`

type Draft = Omit<Template, 'vars' | 'blocks' | 'checklist' | 'tags' | 'updatedAt' | 'title'> & {
  title?: string
  vars?: TemplateVar[]
  blocks: Omit<TemplateBlock, 'id' | 'content'>[] | (Omit<TemplateBlock, 'id' | 'content'> & { content?: string })[]
  checklist?: string[]
}
/** les blocs d'origine ont un identifiant stable : une fiche retrouve le sien d'une version à l'autre */
const builtin = ({ vars = [], checklist = [], title = '', ...t }: Draft): Template => ({
  ...t,
  title,
  vars,
  checklist,
  tags: [],
  blocks: t.blocks.map((b, i) => ({ content: '', ...b, id: `${t.id}-${i + 1}` })),
  updatedAt: 0,
})

const count = (question: string, def: number, quick: number[]): TemplateVar => ({
  id: 'nombre', name: 'Nombre', type: 'number', color: VAR_COLORS[0], question, quick, min: 1, max: 30, free: true, required: true, def,
})

export const BUILTINS: Template[] = [
  builtin({
    id: 'series-review',
    label: 'Avis de série',
    emoji: '📺',
    color: '#ff5c8a',
    description: 'Critique complète d’une série ou d’une saison',
    needsMedia: true,
    title: 'Avis : {{film}}',
    blocks: [
      { title: 'Accroche', hint: 'Les 10 premières secondes : pourquoi rester ?' },
      { title: 'Intro', hint: 'Présente la série, la chaîne/plateforme, le contexte.' },
      { title: 'Synopsis (sans spoil)', hint: 'Le pitch en 3-4 phrases.' },
      { title: 'Ce que j’ai aimé', hint: 'Points forts : écriture, casting, réalisation…' },
      { title: 'Ce qui coince', hint: 'Les défauts, les longueurs.' },
      { title: 'Zone spoiler', hint: 'Prévenir avant d’entrer ! Analyse détaillée.', spoiler: true },
      { title: 'Verdict & note', hint: 'Ta note finale et à qui tu la conseilles.' },
      { title: 'Outro', hint: 'Abonnement, commentaire, prochaine vidéo.', content: P('Dis-moi en commentaire ce que tu en as pensé…') },
    ],
    checklist: ['Miniature', 'Extraits / B-roll', 'Bande-annonce récupérée', 'Note à l’écran'],
  }),
  builtin({
    id: 'movie-review',
    label: 'Avis de film',
    emoji: '🎬',
    color: '#ff8a3d',
    description: 'Critique d’un film',
    needsMedia: true,
    title: 'Avis : {{film}}',
    blocks: [
      { title: 'Accroche' },
      { title: 'Intro', hint: 'Réalisateur, casting, contexte de sortie.' },
      { title: 'Synopsis (sans spoil)' },
      { title: 'Points forts' },
      { title: 'Points faibles' },
      { title: 'Zone spoiler', spoiler: true },
      { title: 'Verdict & note' },
      { title: 'Outro' },
    ],
    checklist: ['Miniature', 'Extraits', 'Bande-annonce'],
  }),
  builtin({
    id: 'top5',
    label: 'Top',
    emoji: '🏆',
    color: '#f5b740',
    description: 'Classement thématique : top 3, 5, 10 ou plus',
    needsMedia: false,
    title: 'Top {{nombre}} : {{theme}}',
    vars: [
      count('Combien de places ?', 5, [3, 5, 10]),
      { id: 'theme', name: 'Thème', type: 'text', color: VAR_COLORS[1], question: 'Quel est le thème ?', example: 'films de SF', required: true },
      { id: 'mentions', name: 'Mentions honorables', type: 'bool', color: VAR_COLORS[3], question: 'Ajouter des mentions honorables ?', def: true },
    ],
    blocks: [
      { title: 'Intro', hint: 'Le thème du top et les règles du classement.' },
      { title: '#{{rang}}', hint: 'Pourquoi cette place ? Une scène, une raison.', withMedia: true, repeat: { varId: 'nombre' } },
      { title: 'Mentions honorables', showIf: { varId: 'mentions', is: true } },
      { title: 'Outro', content: P(`Et vous, c’est quoi votre top ${V('nombre')} ?`) },
    ],
    checklist: ['Miniature', 'Visuels de chaque entrée', 'Transitions entre les places'],
  }),
  builtin({
    id: 'upcoming',
    label: 'Prochaines sorties',
    emoji: '🗓️',
    color: '#3fd0c9',
    description: 'Les sorties à venir à ne pas manquer',
    needsMedia: false,
    vars: [count('Combien de sorties ?', 3, [3, 5, 8])],
    blocks: [
      { title: 'Intro', hint: 'Période couverte (semaine, mois…).' },
      { title: 'Sortie {{rang}}', withMedia: true, repeat: { varId: 'nombre', asc: true } },
      { title: 'Celle que j’attends le plus' },
      { title: 'Outro' },
    ],
    checklist: ['Dates vérifiées', 'Bandes-annonces'],
  }),
  builtin({
    id: 'watchlog',
    label: 'Mes visionnages',
    emoji: '🍿',
    color: '#7c8cff',
    description: 'Ce que j’ai regardé dernièrement, en vrac',
    needsMedia: false,
    vars: [count('Combien de visionnages ?', 3, [3, 5, 8])],
    blocks: [
      { title: 'Intro', hint: 'Période et contexte.' },
      { title: 'Visionnage {{rang}}', withMedia: true, repeat: { varId: 'nombre', asc: true } },
      { title: 'Coup de cœur' },
      { title: 'Déception' },
      { title: 'Outro' },
    ],
  }),
  builtin({
    id: 'news',
    label: 'Actu / News',
    emoji: '📰',
    color: '#c77dff',
    description: 'Une annonce, un trailer, une rumeur',
    needsMedia: true,
    blocks: [
      { title: 'Accroche' },
      { title: 'L’info', hint: 'Les faits, la source.' },
      { title: 'Mon analyse' },
      { title: 'Théories', spoiler: true },
      { title: 'Outro' },
    ],
  }),
  builtin({
    id: 'free',
    label: 'Format libre',
    emoji: '✨',
    color: '#8b8fa3',
    description: 'Une page blanche avec intro / corps / outro',
    needsMedia: false,
    blocks: [{ title: 'Intro' }, { title: 'Corps' }, { title: 'Outro' }],
  }),
]

const BUILTIN = new Map(BUILTINS.map((t) => [t.id, t]))
export const FREE = BUILTIN.get('free')!
export const isBuiltin = (id: string) => BUILTIN.has(id)

export type SavedTemplates = Record<string, SavedTemplate>
export const NO_PREFS: TemplatePrefs = { order: [], hidden: [], updatedAt: 0 }

/** Version en cours d'un modèle : celle de l'utilisateur, sinon celle d'origine */
export function findTemplate(id: string, saved: SavedTemplates): Template | undefined {
  const s = Object.hasOwn(saved, id) ? saved[id] : undefined
  return s && !('gone' in s) ? s : BUILTIN.get(id)
}

/** Toute la bibliothèque dans l'ordre choisi (un nouveau modèle se range à la fin) */
export function listTemplates(saved: SavedTemplates, prefs: TemplatePrefs): Template[] {
  const ids = [...BUILTINS.map((t) => t.id), ...Object.keys(saved).filter((id) => !BUILTIN.has(id))]
  const place = (id: string) => {
    const i = prefs.order.indexOf(id)
    return i < 0 ? prefs.order.length + ids.indexOf(id) : i
  }
  return ids
    .filter((id) => !prefs.removed?.includes(id))
    .flatMap((id) => findTemplate(id, saved) ?? [])
    .sort((a, b) => place(a.id) - place(b.id))
}

/** Modèles d'origine supprimés, dans leur dernière version */
export const removedTemplates = (saved: SavedTemplates, prefs: TemplatePrefs): Template[] =>
  BUILTINS.filter((t) => prefs.removed?.includes(t.id)).map((t) => findTemplate(t.id, saved) ?? t)

/** Deux appareils : pour chaque modèle, la version la plus récente gagne ; `newer` : à envoyer au serveur */
export function mergeTemplates(local: SavedTemplates, remote: SavedTemplates): { merged: SavedTemplates; newer: string[] } {
  const merged = { ...local }
  const newer: string[] = []
  for (const id of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[id]
    const r = remote[id]
    if (!l || (r && r.updatedAt > l.updatedAt)) merged[id] = r
    else if (!r || l.updatedAt > r.updatedAt) newer.push(id)
  }
  return { merged, newer }
}
