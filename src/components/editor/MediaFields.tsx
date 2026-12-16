import { useState } from 'react'
import { Plus, RefreshCw, X, Clapperboard } from 'lucide-react'
import type { Card, MediaInfo } from '../../types'
import { useStore } from '../../store'
import { formatDate, getDetails } from '../../tmdb'
import { toast } from '../../notify'

/* ---------------- Infos TMDB éditables ---------------- */
export function MediaFields({ card, media, onChange }: { card: Card; media: MediaInfo; onChange: () => void }) {
  const update = useStore((s) => s.updateCard)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<MediaInfo>) => update(card.id, { media: { ...media, ...patch } })
  const num = (v: string) => (v === '' ? undefined : Number(v))
  const list = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean)

  const refresh = async () => {
    if (!media.tmdbId) return
    setBusy(true)
    try {
      update(card.id, { media: await getDetails(media.tmdbId, media.type) })
      toast('🔄 Infos TMDB rafraîchies')
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="side-block">
      <h4>
        Infos {media.type === 'tv' ? 'série' : 'film'}
        <span className="row" style={{ marginLeft: 'auto', gap: 2 }}>
          {media.tmdbId && (
            <button className="btn ghost sm icon" title="Recharger depuis TMDB (écrase tes modifications)" onClick={refresh} disabled={busy}>
              <RefreshCw size={13} className={busy ? 'spin' : ''} />
            </button>
          )}
          <button className="btn ghost sm" onClick={onChange}>
            Changer
          </button>
          <button className="btn ghost sm icon danger" title="Délier" onClick={() => update(card.id, { media: undefined })}>
            <X size={13} />
          </button>
        </span>
      </h4>
      <div className="media-fields">
        <div className="full">
          <label>Titre</label>
          <input className="input" value={media.title} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <div>
          <label>Type</label>
          <select className="select input" value={media.type} onChange={(e) => set({ type: e.target.value as MediaInfo['type'] })}>
            <option value="tv">Série</option>
            <option value="movie">Film</option>
          </select>
        </div>
        <div>
          <label>Sortie</label>
          <input className="input" type="date" value={media.releaseDate ?? ''} onChange={(e) => set({ releaseDate: e.target.value, year: e.target.value.slice(0, 4) })} />
        </div>
        {media.type === 'tv' ? (
          <>
            <div>
              <label>Saisons</label>
              <input className="input" type="number" min={0} value={media.seasons ?? ''} onChange={(e) => set({ seasons: num(e.target.value) })} />
            </div>
            <div>
              <label>Épisodes</label>
              <input className="input" type="number" min={0} value={media.episodes ?? ''} onChange={(e) => set({ episodes: num(e.target.value) })} />
            </div>
          </>
        ) : null}
        <div>
          <label>Durée (min)</label>
          <input className="input" type="number" min={0} value={media.runtime ?? ''} onChange={(e) => set({ runtime: num(e.target.value) })} />
        </div>
        <div>
          <label>Note /10</label>
          <input className="input" type="number" step={0.1} min={0} max={10} value={media.rating ?? ''} onChange={(e) => set({ rating: num(e.target.value) })} />
        </div>
        <div className="full">
          <label>{media.type === 'tv' ? 'Chaîne / plateforme' : 'Studio'}</label>
          <input className="input" value={media.network ?? ''} onChange={(e) => set({ network: e.target.value })} />
        </div>
        <div className="full">
          <label>Genres</label>
          <input className="input" value={media.genres?.join(', ') ?? ''} onChange={(e) => set({ genres: list(e.target.value) })} />
        </div>
        <div className="full">
          <label>{media.type === 'tv' ? 'Créateurs' : 'Réalisation'}</label>
          <input className="input" value={media.creators?.join(', ') ?? ''} onChange={(e) => set({ creators: list(e.target.value) })} />
        </div>
        <div className="full">
          <label>Casting</label>
          <input className="input" value={media.cast?.join(', ') ?? ''} onChange={(e) => set({ cast: list(e.target.value) })} />
        </div>
        <div className="full">
          <label>Synopsis</label>
          <textarea className="textarea" rows={5} value={media.overview ?? ''} onChange={(e) => set({ overview: e.target.value })} />
        </div>
        <div className="full">
          <label>Affiche (URL)</label>
          <input className="input" value={media.poster ?? ''} onChange={(e) => set({ poster: e.target.value || undefined })} />
        </div>
        <div className="full">
          <label>Image de fond (URL)</label>
          <input className="input" value={media.backdrop ?? ''} onChange={(e) => set({ backdrop: e.target.value || undefined })} />
        </div>
        {media.nextEpisode && (
          <div className="full hint">
            Prochain épisode : <b style={{ color: 'var(--amber)' }}>{formatDate(media.nextEpisode)}</b>
          </div>
        )}
        {media.providers?.length ? (
          <div className="full">
            <label>Où le voir</label>
            <div className="providers">
              {media.providers.map((p) => (
                <span key={p}>{p}</span>
              ))}
            </div>
          </div>
        ) : null}
        {media.trailer && (
          <div className="full">
            <a className="btn sm" href={media.trailer} target="_blank" rel="noreferrer">
              <Clapperboard size={14} /> Bande-annonce
            </a>
          </div>
        )}
        {media.overview && (
          <div className="full">
            <button
              className="btn ghost sm"
              onClick={() => {
                const target = card.sections.find((s) => /synopsis/i.test(s.title)) ?? card.sections[0]
                if (!target) return
                useStore.getState().updateSection(card.id, target.id, { content: target.content + `<p>${media.overview}</p>` })
                toast(<>Synopsis ajouté à « {target.title} »</>)
              }}
            >
              <Plus size={13} /> Insérer le synopsis dans le script
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
