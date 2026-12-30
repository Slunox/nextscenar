import { useMemo } from 'react'
import { Check } from 'lucide-react'
import type { Part } from '../../sections'
import { keyPoints, type ReaderPrefs } from '../../reader'
import { ToneIcon } from '../ToneIcon'

/** Une section à lire, ou l'une de ses sous-parties (`inCluster` : sous le titre commun du bloc) */
export function ReaderSection({ section: s, index, prefs, inCluster, active, said, onSaid }: {
  section: Part
  index: number
  prefs: ReaderPrefs
  inCluster: boolean
  active: boolean
  said: boolean
  onSaid: () => void
}) {
  const tone = prefs.tones ? s.tone : undefined
  // dans un bloc à sous-blocs, titre, avis et spoiler sont indiqués une fois pour tout l'ensemble
  const title = prefs.titles && !inCluster
  const spoiler = s.spoiler && !(inCluster && prefs.titles)
  return (
    <section data-r={index} className={`r-section${said ? ' said' : ''}${active ? ' cur' : ''}${tone ? ` tone-${tone}` : ''}${s.group && inCluster ? ' item' : ''}`}>
      {(title || spoiler) && (
        <h2>
          {title && (s.title || 'Sans titre')}
          {!inCluster && <ToneIcon tone={tone} size="1.1em" />}
          {spoiler && <em>Spoiler</em>}
        </h2>
      )}
      {s.media && (
        <div className="r-media">
          {s.media.poster && <img src={s.media.poster} alt="" />}
          <div>
            <b>{s.media.title}</b>
            <small>{[s.media.type === 'tv' ? 'Série' : 'Film', s.media.year].filter(Boolean).join(' · ')}</small>
          </div>
        </div>
      )}
      {prefs.points ? <Points html={s.content} /> : <div className="r-body" dangerouslySetInnerHTML={{ __html: s.content }} />}
      <button className="r-said" aria-pressed={said} onMouseDown={(e) => e.preventDefault()} onClick={onSaid}>
        <i>{s.rank && inCluster && !said ? s.rank : <Check size={14} strokeWidth={3} />}</i>
        <span>{said ? 'Dite' : 'C’est dit'}</span>
      </button>
    </section>
  )
}

function Points({ html }: { html: string }) {
  const { points, fallback } = useMemo(() => keyPoints(html), [html])
  return (
    <ul className={`r-points${fallback ? ' fallback' : ''}`}>
      {points.map((p, i) => (
        <li key={i}>
          {p}
          {fallback && ' …'}
        </li>
      ))}
    </ul>
  )
}
