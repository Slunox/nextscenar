import type { MediaInfo, MediaType } from './types'
import { effectiveTmdbKey, useStore } from './store'

const API = 'https://api.themoviedb.org/3'
export const IMG = (path?: string | null, size = 'w500') => (path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined)

export interface SearchResult {
  id: number
  type: MediaType
  title: string
  year?: string
  poster?: string
  overview?: string
  rating?: number
}

export class TmdbError extends Error {}

async function call<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const settings = useStore.getState().settings
  const { language } = settings
  const key = effectiveTmdbKey(settings)
  if (!key) throw new TmdbError('Ajoute ta clé TMDB dans les réglages ⚙️')
  const url = new URL(API + path)
  url.searchParams.set('language', language)
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
  const headers: Record<string, string> = { accept: 'application/json' }
  // Jeton v4 (« Read Access Token ») = JWT, sinon clé API v3
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`
  else url.searchParams.set('api_key', key)
  const res = await fetch(url, { headers })
  if (res.status === 401) throw new TmdbError('Clé TMDB invalide')
  if (!res.ok) throw new TmdbError(`Erreur TMDB (${res.status})`)
  return res.json() as Promise<T>
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function searchMedia(query: string, only?: MediaType): Promise<SearchResult[]> {
  const path = only ? `/search/${only}` : '/search/multi'
  const data = await call<{ results: any[] }>(path, { query, include_adult: 'false' })
  return data.results
    .map((r) => ({ ...r, media_type: r.media_type ?? only }))
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .slice(0, 12)
    .map((r) => ({
      id: r.id,
      type: r.media_type,
      title: r.title ?? r.name,
      year: (r.release_date ?? r.first_air_date ?? '').slice(0, 4) || undefined,
      poster: IMG(r.poster_path, 'w185'),
      overview: r.overview,
      rating: r.vote_average,
    }))
}

export async function getDetails(id: number, type: MediaType): Promise<MediaInfo> {
  const { region } = useStore.getState().settings
  const d = await call<any>(`/${type}/${id}`, {
    append_to_response: 'credits,videos,watch/providers',
    include_video_language: 'fr,en,null',
  })
  const trailer = (d.videos?.results ?? []).find((v: any) => v.site === 'YouTube' && v.type === 'Trailer')
  const prov = d['watch/providers']?.results?.[region]
  const providers = [...(prov?.flatrate ?? []), ...(prov?.free ?? [])].map((p: any) => p.provider_name)
  const date: string | undefined = type === 'movie' ? d.release_date : d.first_air_date
  return {
    tmdbId: d.id,
    type,
    title: d.title ?? d.name,
    originalTitle: d.original_title ?? d.original_name,
    tagline: d.tagline || undefined,
    overview: d.overview || undefined,
    poster: IMG(d.poster_path, 'w500'),
    backdrop: IMG(d.backdrop_path, 'w1280'),
    releaseDate: date || undefined,
    year: date?.slice(0, 4),
    genres: (d.genres ?? []).map((g: any) => g.name),
    runtime: type === 'movie' ? d.runtime || undefined : d.episode_run_time?.[0],
    seasons: d.number_of_seasons,
    episodes: d.number_of_episodes,
    status: d.status,
    network: type === 'tv' ? d.networks?.[0]?.name : d.production_companies?.[0]?.name,
    creators:
      type === 'tv'
        ? (d.created_by ?? []).map((c: any) => c.name)
        : (d.credits?.crew ?? []).filter((c: any) => c.job === 'Director').map((c: any) => c.name),
    cast: (d.credits?.cast ?? []).slice(0, 8).map((c: any) => c.name),
    rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : undefined,
    nextEpisode: d.next_episode_to_air?.air_date,
    providers: [...new Set(providers)] as string[],
    trailer: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : undefined,
  }
}

export async function upcoming(type: MediaType): Promise<SearchResult[]> {
  const { region } = useStore.getState().settings
  const path = type === 'movie' ? '/movie/upcoming' : '/tv/on_the_air'
  const data = await call<{ results: any[] }>(path, { region })
  return data.results.slice(0, 18).map((r) => ({
    id: r.id,
    type,
    title: r.title ?? r.name,
    year: r.release_date ?? r.first_air_date,
    poster: IMG(r.poster_path, 'w185'),
    overview: r.overview,
    rating: r.vote_average,
  }))
}

export const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
