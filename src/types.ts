export type StatusId = 'idea' | 'writing' | 'ready' | 'shot' | 'editing' | 'published'

export interface Status {
  id: StatusId
  label: string
  hint: string
  color: string
}

export type MediaType = 'movie' | 'tv'

/** Infos récupérées depuis TMDB — toutes éditables par l'utilisateur. */
export interface MediaInfo {
  tmdbId?: number
  type: MediaType
  title: string
  originalTitle?: string
  tagline?: string
  overview?: string
  poster?: string
  backdrop?: string
  releaseDate?: string
  year?: string
  genres?: string[]
  runtime?: number
  seasons?: number
  episodes?: number
  status?: string
  network?: string
  creators?: string[]
  cast?: string[]
  rating?: number
  nextEpisode?: string
  providers?: string[]
  trailer?: string
}

/** avis porté par une section ; absent : neutre */
export type Tone = 'positive' | 'negative'

/** sous-bloc d'une section (un point fort, une anecdote…) : du texte seul, le titre et l'avis sont ceux de la section */
export interface SubSection {
  id: string
  content: string // HTML (TipTap)
  conflict?: { content: string; at: number }
}

export interface Section {
  id: string
  title: string
  content: string // HTML (TipTap)
  spoiler?: boolean
  tone?: Tone
  hint?: string
  media?: MediaInfo
  mediaSlot?: boolean
  items?: SubSection[]
  /** bloc du modèle dont vient la section, avec sa place s'il est répété */
  origin?: { block: string; rank?: number }
  collapsed?: boolean
  /** texte écrit en parallèle sur un autre appareil, en attente d'un choix */
  conflict?: { content: string; at: number }
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

/** prise marquée pendant le tournage (depuis le prompteur ou la télécommande) */
export interface Take {
  id: string
  /** heure de la prise (pour la retrouver dans les rushes) */
  at: number
  /** secondes écoulées dans le prompteur */
  t: number
  section: string
  good: boolean
}

export interface Card {
  id: string
  title: string
  categoryId: string
  status: StatusId
  media?: MediaInfo
  sections: Section[]
  checklist: ChecklistItem[]
  tags: string[]
  shootDate?: string
  priority?: 'low' | 'normal' | 'high'
  /** durée visée pour la vidéo, en minutes */
  targetMinutes?: number
  /** date de passage en « Publié » (pour les statistiques) */
  publishedAt?: number
  /** prises marquées pendant le tournage */
  takes?: Take[]
  /** nom, emoji et couleur du modèle : gardés même s'il est supprimé */
  look?: TemplateLook
  /** modèle à variables tel qu'il était à la création, et les réponses données */
  template?: { source: Template; values: Values }
  createdAt: number
  updatedAt: number
}

/* ---------------- Modèles de fiches ---------------- */

export type VarType = 'number' | 'text' | 'choice' | 'bool' | 'date' | 'media'
export type VarValue = string | number | boolean | MediaInfo | undefined
/** réponses, par identifiant de variable */
export type Values = Record<string, VarValue>

export interface TemplateVar {
  id: string
  name: string
  type: VarType
  color: string
  /** posée à la création d'une fiche */
  question: string
  required?: boolean
  /** réponse par défaut */
  def?: VarValue
  /** texte : exemple affiché dans le champ */
  example?: string
  /** nombre : boutons rapides et bornes */
  quick?: number[]
  min?: number
  max?: number
  /** choix : réponses proposées */
  options?: string[]
  /** nombre ou choix : une autre réponse est permise */
  free?: boolean
  /** date : celle du jour par défaut */
  today?: boolean
  /** film ou série : un seul des deux */
  mediaType?: MediaType
}

export interface TemplateBlock {
  id: string
  /** les variables y sont écrites {{id}} */
  title: string
  /** HTML (TipTap), variables comprises : <span data-var="id"></span> */
  content: string
  hint?: string
  spoiler?: boolean
  tone?: Tone
  /** emplacement pour un film ou une série */
  withMedia?: boolean
  /** variable « film / série » liée d'office au bloc */
  mediaVar?: string
  items?: { id: string; content: string }[]
  /** répété autant de fois que la variable (du dernier au premier, sauf `asc`) */
  repeat?: { varId: string; asc?: boolean }
  /** présent seulement pour cette réponse (oui par défaut) */
  showIf?: { varId: string; is?: string | boolean }
}

export interface TemplateLook {
  label: string
  emoji: string
  color: string
}

export interface Template extends TemplateLook {
  id: string
  description: string
  /** la fiche porte sur un film ou une série, demandé à la création */
  needsMedia: boolean
  /** titre des fiches créées, avec variables ; vide : à saisir */
  title: string
  vars: TemplateVar[]
  blocks: TemplateBlock[]
  checklist: string[]
  tags: string[]
  targetMinutes?: number
  updatedAt: number
}

/** Modèle supprimé, ou modèle d'origine revenu à sa version de départ */
export interface GoneTemplate {
  id: string
  gone: true
  updatedAt: number
}
export type SavedTemplate = Template | GoneTemplate

/** Rangement de la bibliothèque */
export interface TemplatePrefs {
  order: string[]
  hidden: string[]
  /** modèles d'origine supprimés : on peut les remettre */
  removed?: string[]
  updatedAt: number
}
