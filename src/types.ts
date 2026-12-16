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

export interface Section {
  id: string
  title: string
  content: string // HTML (TipTap)
  spoiler?: boolean
  hint?: string
  media?: MediaInfo
  mediaSlot?: boolean
  collapsed?: boolean
  /** texte écrit en parallèle sur un autre appareil, en attente d'un choix */
  conflict?: { content: string; at: number }
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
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
  createdAt: number
  updatedAt: number
}

export interface SectionTemplate {
  title: string
  hint?: string
  spoiler?: boolean
  content?: string
  withMedia?: boolean
}

export interface Category {
  id: string
  label: string
  emoji: string
  color: string
  description: string
  needsMedia: boolean
  sections: SectionTemplate[]
  checklist?: string[]
}
