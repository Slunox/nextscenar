import { ThumbsDown, ThumbsUp, X } from 'lucide-react'
import type { Card } from '../../types'
import { useStore } from '../../store'

const clock = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const day = (ms: number) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Prises marquées au tournage : l'heure permet de les retrouver dans les rushes au montage */
export function Takes({ card }: { card: Card }) {
  const update = useStore((s) => s.updateCard)
  const takes = card.takes ?? []
  if (!takes.length) return null
  const good = takes.filter((t) => t.good).length
  const set = (next: Card['takes']) => update(card.id, { takes: next && next.length ? next : undefined })
  return (
    <div className="side-block">
      <h4>
        Prises
        <span className="muted" style={{ marginLeft: 'auto', letterSpacing: 0 }}>
          {good} bonne{good > 1 ? 's' : ''} / {takes.length}
        </span>
      </h4>
      <ul className="takes">
        {takes.map((t, i) => {
          const d = day(t.at)
          // la date n'apparaît qu'au premier tournage du jour
          const head = i === 0 || day(takes[i - 1].at) !== d
          return (
            <li key={t.id} className={t.good ? 'good' : 'bad'}>
              {head && <span className="takes-day">{d}</span>}
              {t.good ? <ThumbsUp size={13} /> : <ThumbsDown size={13} />}
              <time title={`${fmt(t.t)} dans le prompteur`}>{clock(t.at)}</time>
              <span className="takes-sec">{t.section}</span>
              <button className="btn ghost sm icon del" aria-label="Retirer cette prise" onClick={() => set(takes.filter((x) => x.id !== t.id))}>
                <X size={12} />
              </button>
            </li>
          )
        })}
      </ul>
      <p className="hint">Heure de chaque prise, pour la retrouver dans tes rushes. B / X au clavier pendant le prompteur, ou depuis la télécommande.</p>
    </div>
  )
}
