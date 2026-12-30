import { useEffect, useRef } from 'react'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Frown, GripVertical, Plus, Smile } from 'lucide-react'
import type { Card, Section, Tone } from '../../types'
import { ToneGauge } from './ToneGauge'
import { cardWords, sectionWords, formatDuration, stripHtml, useStore } from '../../store'

const ToneMark = ({ tone }: { tone?: Tone }) =>
  tone === 'positive' ? <Smile size={13} className="tone-pos" aria-label="Positif" /> : tone === 'negative' ? <Frown size={13} className="tone-neg" aria-label="Négatif" /> : null

/* ---------------- Plan (réordonnable) ---------------- */
function OutlineItem({ s, i, active, onGo }: { s: Section; i: number; active: boolean; onGo: (target?: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id })
  const w = sectionWords(s)
  const btn = useRef<HTMLButtonElement>(null)
  // garde la section active visible dans le plan (sans faire défiler le reste de la page)
  useEffect(() => {
    const el = btn.current
    const list = el?.closest('.outline-list') as HTMLElement | null
    if (!active || !el || !list) return
    const r = el.getBoundingClientRect()
    const l = list.getBoundingClientRect()
    if (r.top < l.top + 40) list.scrollBy({ top: r.top - l.top - 40, behavior: 'smooth' })
    else if (r.bottom > l.bottom - 40) list.scrollBy({ top: r.bottom - l.bottom + 40, behavior: 'smooth' })
  }, [active])
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <button ref={btn} className={`outline-item${active ? ' active' : ''}${isDragging ? ' dragging' : ''}`} onClick={() => onGo()}>
        <span className="grip" {...attributes} {...listeners} onClick={(e) => e.stopPropagation()}>
          <GripVertical size={13} />
        </span>
        <span className={`dot${w >= 5 ? ' done' : ''}`} />
        <span className="t" style={s.spoiler ? { color: 'var(--red)' } : undefined}>
          {i + 1}. {s.title || 'Sans titre'}
        </span>
        <ToneMark tone={s.tone} />
        <span className="w">{w || ''}</span>
      </button>
      {!!s.items?.length && (
        <div className={`outline-tree${s.tone ? ` tone-${s.tone}` : ''}`}>
          {s.items.map((item, k) => {
            const text = stripHtml(item.content).replace(/\s+/g, ' ').trim()
            return (
              <button key={item.id} className="outline-sub" title={text || undefined} onClick={() => onGo(item.id)}>
                <b>
                  {i + 1}.{k + 1}
                </b>
                <span className={`t${text ? '' : ' void'}`}>{text || 'Vide'}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function Outline({
  card,
  active,
  onGo,
  onReorder,
  onAdd,
}: {
  card: Card
  active?: string
  onGo: (id: string, target?: string) => void
  onReorder: (a: number, b: number) => void
  onAdd?: () => void
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const wpm = useStore((s) => s.settings.wpm)
  const onEnd = ({ active: a, over }: DragEndEvent) => {
    if (!over || a.id === over.id) return
    onReorder(
      card.sections.findIndex((s) => s.id === a.id),
      card.sections.findIndex((s) => s.id === over.id),
    )
  }
  const spoilers = card.sections.filter((s) => s.spoiler)
  const spoilWords = spoilers.reduce((n, s) => n + sectionWords(s), 0)
  const total = cardWords(card)
  return (
    <nav className="outline">
      <h4>Plan</h4>
      <div className="outline-list">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
        <SortableContext items={card.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {card.sections.map((s, i) => (
            <OutlineItem key={s.id} s={s} i={i} active={active === s.id} onGo={(target) => onGo(s.id, target)} />
          ))}
        </SortableContext>
      </DndContext>
      {onAdd && (
        <button className="add-section" onClick={onAdd}>
          <Plus size={16} /> Ajouter une section
        </button>
      )}
      </div>
      <div className="outline-total">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span>Durée totale</span>
          <b>{formatDuration(total, wpm)}</b>
        </div>
        {spoilers.length > 0 && (
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span>Sans spoilers</span>
            <b>{formatDuration(total - spoilWords, wpm)}</b>
          </div>
        )}
        <ToneGauge sections={card.sections} />
      </div>
    </nav>
  )
}
