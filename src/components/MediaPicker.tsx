import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Film, KeyRound, Search, Star } from 'lucide-react'
import type { MediaInfo, MediaType } from '../types'
import { getDetails, searchMedia, upcoming, type SearchResult } from '../tmdb'
import { effectiveTmdbKey, useStore } from '../store'

type Tab = 'search' | 'movie' | 'tv'

export function MediaPicker({
  onPick,
  initialQuery = '',
  onOpenSettings,
  only,
}: {
  onPick: (m: MediaInfo) => void
  initialQuery?: string
  onOpenSettings?: () => void
  /** films ou séries seulement */
  only?: MediaType
}) {
  const hasKey = useStore((s) => !!effectiveTmdbKey(s.settings))
  const [tab, setTab] = useState<Tab>('search')
  const [q, setQ] = useState(initialQuery)
  const [type, setType] = useState<MediaType | ''>(only ?? '')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [picking, setPicking] = useState<number | null>(null)
  const [error, setError] = useState('')
  const reqId = useRef(0)

  useEffect(() => {
    if (!hasKey) return
    const id = ++reqId.current
    const run = async () => {
      setError('')
      if (tab === 'search' && q.trim().length < 2) {
        setResults([])
        return
      }
      setLoading(true)
      try {
        const r = tab === 'search' ? await searchMedia(q.trim(), type || undefined) : await upcoming(tab)
        if (id === reqId.current) setResults(r)
      } catch (e) {
        if (id === reqId.current) setError((e as Error).message)
      } finally {
        if (id === reqId.current) setLoading(false)
      }
    }
    const t = setTimeout(run, tab === 'search' ? 320 : 0)
    return () => clearTimeout(t)
  }, [q, type, tab, hasKey])

  const pick = async (r: SearchResult) => {
    setPicking(r.id)
    try {
      onPick(await getDetails(r.id, r.type))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPicking(null)
    }
  }

  if (!hasKey)
    return (
      <div className="notice">
        <KeyRound size={18} style={{ flex: 'none', marginTop: 1 }} />
        <div>
          Pour chercher un film ou une série, ajoute ta clé API TMDB (gratuite) dans les réglages.
          {onOpenSettings && (
            <div style={{ marginTop: 10 }}>
              <button className="btn sm" onClick={onOpenSettings}>
                Ouvrir les réglages
              </button>
            </div>
          )}
        </div>
      </div>
    )

  return (
    <div>
      <div className="tabs" style={{ marginBottom: 12 }}>
        <button className={tab === 'search' ? 'on' : ''} onClick={() => setTab('search')}>
          Rechercher
        </button>
        {only !== 'tv' && (
          <button className={tab === 'movie' ? 'on' : ''} onClick={() => setTab('movie')}>
            Films à venir
          </button>
        )}
        {only !== 'movie' && (
          <button className={tab === 'tv' ? 'on' : ''} onClick={() => setTab('tv')}>
            Séries en cours
          </button>
        )}
      </div>
      {tab === 'search' && (
        <div className="row">
          <div className="search grow" style={{ flex: 1 }}>
            <Search size={16} className="muted" />
            <input autoFocus placeholder="Titre d’un film ou d’une série…" value={q} onChange={(e) => setQ(e.target.value)} />
            {loading && <span className="spinner" />}
          </div>
          {!only && (
            <select className="select" style={{ width: 130 }} value={type} onChange={(e) => setType(e.target.value as MediaType | '')}>
              <option value="">Tout</option>
              <option value="tv">Séries</option>
              <option value="movie">Films</option>
            </select>
          )}
        </div>
      )}
      {error && (
        <div className="notice err" style={{ marginTop: 12 }}>
          {error}
        </div>
      )}
      <div className="tmdb-results">
        {loading && !results.length
          ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ aspectRatio: '2/3.6' }} />)
          : results.map((r, i) => (
              <motion.button
                key={`${r.type}-${r.id}`}
                className="tmdb-item"
                onClick={() => pick(r)}
                disabled={picking !== null}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: picking !== null && picking !== r.id ? 0.4 : 1, y: 0 }}
                transition={{ delay: i * 0.025 }}
              >
                <div className="poster" style={r.poster ? { backgroundImage: `url("${r.poster}")` } : undefined}>
                  {picking === r.id ? <span className="spinner" /> : !r.poster && <Film size={22} />}
                </div>
                <div className="info">
                  <b>{r.title}</b>
                  <small>
                    {r.type === 'tv' ? 'Série' : 'Film'}
                    {r.year && ` · ${tab === 'search' ? r.year : new Date(r.year).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`}
                    {r.rating ? (
                      <>
                        {' · '}
                        <Star size={10} style={{ verticalAlign: -1, color: 'var(--amber)' }} /> {r.rating.toFixed(1)}
                      </>
                    ) : null}
                  </small>
                </div>
              </motion.button>
            ))}
      </div>
      {tab === 'search' && !loading && q.trim().length >= 2 && !results.length && !error && (
        <p className="hint" style={{ textAlign: 'center', marginTop: 18 }}>
          Aucun résultat pour « {q} »
        </p>
      )}
      <p className="hint" style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 6 }}>
        Données fournies par TMDB — tu pourras tout modifier ensuite.
      </p>
    </div>
  )
}
