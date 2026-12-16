import { memo, useMemo } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CalendarDays, Clock, Flame, GitMerge, ListChecks, Play, Tv, Film } from 'lucide-react'
import type { Card } from '../types'
import { getCategory } from '../templates'
import { cardProgress, cardWords, formatDuration, useStore } from '../store'
import { snippet, useSearch } from '../search'
import { Ring } from '../ui'
import { TagPill } from '../tags'
import { hasConflict } from '../merge'
import { useToday } from '../clock'

/** Mémorisée : une carte qui n'a pas changé n'est pas redessinée quand la liste bouge */
export const CardView = memo(function CardView({ card, overlay = false, ghost = false }: { card: Card; overlay?: boolean; ghost?: boolean }) {
  const cat = getCategory(card.categoryId)
  const wpm = useStore((s) => s.settings.wpm)
  const setPrompter = useStore((s) => s.setPrompter)
  const words = cardWords(card)
  const search = useSearch((s) => s.words)
  const found = useMemo(() => (overlay ? null : snippet(card, search)), [card, search, overlay])
  const progress = cardProgress(card)
  const done = card.checklist.filter((c) => c.done).length
  const cover = card.media?.backdrop
  const today = useToday()
  const late = card.shootDate && card.shootDate < today && ['idea', 'writing', 'ready'].includes(card.status)
  const sub = card.media
    ? [card.media.year, card.media.type === 'tv' && card.media.seasons ? `${card.media.seasons} saison${card.media.seasons > 1 ? 's' : ''}` : null, card.media.genres?.slice(0, 2).join(', ')]
        .filter(Boolean)
        .join(' · ')
    : cat.description

  return (
    <div
      className={`kcard${overlay ? ' overlay' : ''}${ghost ? ' ghost' : ''}`}
      style={{ ['--cat' as string]: cat.color }}
    >
      {cover ? (
        <div className="kcard-cover" style={{ backgroundImage: `url("${cover}")` }} />
      ) : (
        <div className="kcard-cover placeholder" />
      )}
      <div className="kcard-quick">
        <button
          className="btn sm icon"
          title="Lancer le prompteur"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            setPrompter(card.id)
          }}
        >
          <Play size={13} />
        </button>
      </div>
      <div className="kcard-body">
        {cover && card.media?.poster && <div className="kcard-poster" style={{ backgroundImage: `url("${card.media.poster}")` }} />}
        <div className="kcard-top">
          <span className="pill" style={{ ['--c' as string]: cat.color }}>
            {cat.emoji} {cat.label}
          </span>
          {card.media && (
            <span className="muted" title={card.media.type === 'tv' ? 'Série' : 'Film'}>
              {card.media.type === 'tv' ? <Tv size={13} /> : <Film size={13} />}
            </span>
          )}
        </div>
        <h3 className="kcard-title">
          {hasConflict(card) && <GitMerge size={14} className="kcard-conflict" aria-label="Deux versions à départager" />} {card.title}
        </h3>
        {found ? (
          <div className="kcard-snippet" title={`Trouvé dans « ${found.section} »`}>
            <b>{found.section}</b> {found.before}
            <mark>{found.hit}</mark>
            {found.after}
          </div>
        ) : (
          sub && <div className="kcard-sub">{sub}</div>
        )}
        {card.tags.length > 0 && (
          <div className="kcard-tags">
            {card.tags.slice(0, 3).map((t) => (
              <TagPill key={t} tag={t} size="sm" />
            ))}
            {card.tags.length > 3 && <span className="tpill-more">+{card.tags.length - 3}</span>}
          </div>
        )}
        <div className="kcard-meta">
          {card.priority === 'high' && (
            <span className="prio" title="Prioritaire">
              <Flame size={13} />
            </span>
          )}
          <span title={`${words} mots`}>
            <Clock size={12} /> {words ? formatDuration(words, wpm) : '—'}
            {card.targetMinutes ? <span className="faint"> / {String(card.targetMinutes).replace('.', ',')} min</span> : null}
          </span>
          {card.checklist.length > 0 && (
            <span title="Checklist">
              <ListChecks size={12} /> {done}/{card.checklist.length}
            </span>
          )}
          {card.shootDate && (
            <span className={`shoot${late ? ' late' : ''}`} title="Date de tournage">
              <CalendarDays size={12} />
              {new Date(card.shootDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
            </span>
          )}
          <span className="ring" title={`Script rempli à ${Math.round(progress * 100)} %`}>
            <Ring value={progress} color={progress === 1 ? '#4ade80' : cat.color} />
          </span>
        </div>
      </div>
    </div>
  )
})

export function SortableCard({ card }: { card: Card }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: 'card', status: card.status },
    transition: { duration: 220, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
  })
  const open = useStore((s) => s.setOpenCard)
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={() => open(card.id)}
      className="card-enter"
    >
      <CardView card={card} ghost={isDragging} />
    </div>
  )
}
