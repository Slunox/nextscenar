import { useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  closestCorners,
  defaultDropAnimationSideEffects,
  pointerWithin,
  useDroppable,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { motion } from 'motion/react'
import { Plus } from 'lucide-react'
import { DictateButton, DictationLive } from './Dictate'
import type { Card, Status, StatusId } from '../types'
import { STATUSES, getStatus } from '../templates'
import { cardWords, formatDuration, useStore } from '../store'
import { CardView, SortableCard } from './KanbanCard'
import { burst, toast } from '../notify'
import { useDragSensors, useIsMobile } from '../useMobile'

// Dépôt : la carte glisse à sa place pendant qu’elle se redresse (classe .dropping)
const dropAnimation: DropAnimation = {
  duration: 220,
  easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
  sideEffects: (args) => {
    args.dragOverlay.node.classList.add('dropping')
    return defaultDropAnimationSideEffects({ styles: { active: { opacity: '0.35' } } })(args)
  },
}

// D'abord ce qui est sous le pointeur, sinon la colonne/carte la plus proche
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  if (hits.length) {
    const card = hits.find((h) => !String(h.id).startsWith('col:'))
    return card ? [card] : hits
  }
  return closestCorners(args)
}

function Column({ status, cards, onAdd, index, highlight }: { status: Status; cards: Card[]; onAdd: () => void; index: number; highlight: boolean }) {
  const { setNodeRef } = useDroppable({ id: `col:${status.id}`, data: { type: 'col', status: status.id } })
  const wpm = useStore((s) => s.settings.wpm)
  const first = useStore((s) => s.cards.length === 0) && index === 0
  const words = cards.reduce((n, c) => n + cardWords(c), 0)
  return (
    <motion.section
      className={`col${highlight ? ' over' : ''}`}
      style={{ ['--c' as string]: status.color }}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, type: 'spring', stiffness: 260, damping: 28 }}
    >
      <header className="col-head">
        <span className="col-dot" />
        <div>
          <div className="col-title">
            {status.label}
            <span className="col-count">{cards.length}</span>
          </div>
          <div className="col-hint">
            {status.hint}
            {words > 0 && ` · ~${formatDuration(words, wpm)}`}
          </div>
        </div>
        {status.id === 'idea' && (
          <DictateButton
            id="ideas"
            title="Dicter des idées : une fiche par phrase"
            onEntry={(text) => {
              const st = useStore.getState()
              st.createCard('free', undefined, text[0].toLocaleUpperCase('fr') + text.slice(1))
              toast(`💡 Idée notée : ${text}`)
            }}
          />
        )}
        <button className="btn ghost sm icon" title="Nouvelle fiche ici" onClick={onAdd}>
          <Plus size={16} />
        </button>
      </header>
      {status.id === 'idea' && <DictationLive id="ideas" hint="Dis tes idées : une fiche par phrase, « à la ligne » pour passer à la suivante" />}
      <div ref={setNodeRef} className="col-body">
        <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {cards.map((c) => (
            <SortableCard key={c.id} card={c} />
          ))}
        </SortableContext>
        {cards.length === 0 &&
            (first ? (
              <button className="col-empty first" onClick={onAdd}>
                <Plus size={18} />
                Crée ta première fiche
              </button>
            ) : (
              <div className="col-empty">Glisse une fiche ici</div>
            ))}
      </div>
    </motion.section>
  )
}

export function Board({ cards, onAdd }: { cards: Card[]; onAdd: (status: StatusId) => void }) {
  const moveCard = useStore((s) => s.moveCard)
  const reorderCard = useStore((s) => s.reorderCard)
  const allCards = useStore((s) => s.cards)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [overStatus, setOverStatus] = useState<StatusId | null>(null)
  const startStatus = useRef<StatusId | null>(null)
  const lastPointer = useRef({ x: 0, y: 0 })

  const sensors = useDragSensors({ coordinateGetter: sortableKeyboardCoordinates })
  const boardRef = useRef<HTMLDivElement>(null)
  // Téléphone : colonne visible (une à la fois), pour la barre des étapes
  const [visible, setVisible] = useState(0)
  const onBoardScroll = () => {
    const el = boardRef.current
    const col = el?.querySelector<HTMLElement>('.col')
    if (!el || !col) return
    setVisible(Math.round(el.scrollLeft / (col.offsetWidth + 14)))
  }
  const goCol = (i: number) => {
    const col = boardRef.current?.querySelectorAll<HTMLElement>('.col')[i]
    if (col) boardRef.current!.scrollTo({ left: col.offsetLeft - boardRef.current!.offsetLeft - 14, behavior: 'smooth' })
  }

  /*
   * Téléphone : une colonne prend tout l'écran, donc le défilement automatique de dnd-kit
   * (qui accélère dès qu'on approche du bord) filait jusqu'à la première ou la dernière colonne.
   * À la place : fiche tenue contre le bord un court instant → on passe à la colonne voisine, une seule.
   */
  const mobile = useIsMobile()
  const edge = useRef({ x: -1, dir: 0, since: 0, flipped: 0, timer: 0, scroll0: 0 })
  const onMove = (e: DragMoveEvent) => {
    const start = e.activatorEvent as TouchEvent | MouseEvent
    const x0 = 'touches' in start ? (start.touches[0]?.clientX ?? 0) : start.clientX
    // dnd-kit ajoute au déplacement le défilement du kanban : on le retire pour retrouver le doigt
    // (sinon, après un pas vers la gauche, le doigt semblait hors de l'écran et tout s'arrêtait)
    const scrolled = (boardRef.current?.scrollLeft ?? 0) - edge.current.scroll0
    edge.current.x = x0 + e.delta.x - scrolled
  }
  const edgeTick = () => {
    const ed = edge.current
    const now = Date.now()
    // zones de bord : plus large à gauche, où aucune colonne ne dépasse et où le doigt bute contre le bord
    // de l'écran ; à droite, la colonne suivante qui dépasse sert déjà de cible
    const left = Math.max(72, innerWidth * 0.2)
    const right = Math.max(48, innerWidth * 0.13)
    const dir = ed.x < 0 ? 0 : ed.x < left ? -1 : ed.x > innerWidth - right ? 1 : 0
    if (dir !== ed.dir) {
      ed.dir = dir
      ed.since = now
      return
    }
    if (!dir || now - ed.since < 400 || now - ed.flipped < 900) return
    const el = boardRef.current
    const col = el?.querySelector<HTMLElement>('.col')
    if (!el || !col) return
    const i = Math.round(el.scrollLeft / (col.offsetWidth + 14)) + dir
    if (i < 0 || i >= STATUSES.length) return
    ed.flipped = now
    goCol(i)
  }
  const edgeStop = () => {
    clearInterval(edge.current.timer)
    edge.current = { x: -1, dir: 0, since: 0, flipped: 0, timer: 0, scroll0: 0 }
  }

  const byStatus = useMemo(() => {
    const m = Object.fromEntries(STATUSES.map((s) => [s.id, [] as Card[]])) as Record<StatusId, Card[]>
    cards.forEach((c) => m[c.status]?.push(c))
    return m
  }, [cards])

  const active = activeId ? allCards.find((c) => c.id === activeId) : null

  const statusOf = (id: string | number | undefined): StatusId | null => {
    if (id == null) return null
    const s = String(id)
    if (s.startsWith('col:')) return s.slice(4) as StatusId
    return allCards.find((c) => c.id === s)?.status ?? null
  }

  const onStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id))
    if (mobile) {
      edgeStop()
      edge.current.scroll0 = boardRef.current?.scrollLeft ?? 0
      edge.current.timer = window.setInterval(edgeTick, 100)
    }
    startStatus.current = statusOf(e.active.id)
    const track = (ev: PointerEvent) => (lastPointer.current = { x: ev.clientX, y: ev.clientY })
    window.addEventListener('pointermove', track)
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', track), { once: true })
  }

  const onOver = ({ active, over }: DragOverEvent) => {
    if (!over) return
    const from = statusOf(active.id)
    const to = statusOf(over.id)
    setOverStatus(to)
    if (!from || !to || from === to) return
    const overId = String(over.id).startsWith('col:') ? null : String(over.id)
    moveCard(String(active.id), to, overId)
  }

  const onEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id)
    edgeStop()
    setActiveId(null)
    setOverStatus(null)
    if (over && !String(over.id).startsWith('col:') && over.id !== active.id) {
      reorderCard(id, String(over.id))
    }
    const final = statusOf(id)
    if (final && startStatus.current && final !== startStatus.current) {
      const card = allCards.find((c) => c.id === id)
      const prev = startStatus.current
      if (final === 'published') {
        const { x, y } = lastPointer.current
        setTimeout(() => burst(x, y), 200)
        toast(<>🎉 <b>{card?.title}</b> est publiée !</>)
      } else {
        toast(
          <>
            Déplacée vers <b>{getStatus(final).label}</b>
          </>,
          { label: 'Annuler', run: () => moveCard(id, prev) },
        )
      }
    }
    startStatus.current = null
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={onStart}
      onDragMove={onMove}
      // téléphone : pas de défilement automatique en largeur (voir onMove), seulement dans la colonne
      autoScroll={mobile ? { canScroll: (el) => el !== boardRef.current } : undefined}
      onDragOver={onOver}
      onDragEnd={onEnd}
      onDragCancel={() => {
        edgeStop()
        setActiveId(null)
        setOverStatus(null)
      }}
    >
      <nav className="col-nav" aria-label="Étapes">
        {STATUSES.map((s, i) => (
          <button key={s.id} className={visible === i ? 'on' : ''} style={{ ['--c' as string]: s.color }} onClick={() => goCol(i)}>
            <i />
            {s.label}
            <span>{byStatus[s.id].length}</span>
          </button>
        ))}
      </nav>
      <div className="board" ref={boardRef} onScroll={onBoardScroll}>
        {STATUSES.map((s, i) => (
          <Column key={s.id} status={s} index={i} cards={byStatus[s.id]} highlight={!!activeId && overStatus === s.id} onAdd={() => onAdd(s.id)} />
        ))}
      </div>
      <DragOverlay dropAnimation={dropAnimation}>{active ? <CardView card={active} overlay /> : null}</DragOverlay>
    </DndContext>
  )
}
