import { useMemo, useState, type ReactNode } from 'react'
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarOff, CalendarPlus, ChevronLeft, ChevronRight, Film, Tv, X } from 'lucide-react'
import type { Card } from '../types'
import { getCategory, getStatus } from '../templates'
import { useStore } from '../store'
import { toast } from '../notify'
import { tagHue } from '../tagUtils'
import { useDragSensors, useIsMobile } from '../useMobile'
import { useToday } from '../clock'

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

/** Date locale → "YYYY-MM-DD" (sans passer par UTC) */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const longDate = (s: string) => parse(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

// Dépôt : la fiche se pose sur place (redressée, en fondu) pendant que la vraie apparaît dans le jour cible
const dropAnimation: DropAnimation = {
  duration: 160,
  easing: 'ease-out',
  keyframes: ({ transform }) => {
    const at = `translate3d(${transform.initial.x}px, ${transform.initial.y}px, 0)`
    return [
      { transform: at, opacity: 1 },
      { transform: at + ' scale(0.96)', opacity: 0 },
    ]
  },
  sideEffects: ({ dragOverlay }) => {
    dragOverlay.node.classList.add('dropping')
  },
}

function Chip({ card, overlay = false, ghost = false }: { card: Card; overlay?: boolean; ghost?: boolean }) {
  const status = getStatus(card.status)
  const cat = getCategory(card.categoryId)
  return (
    <div className={`cal-chip${overlay ? ' overlay' : ''}${ghost ? ' ghost' : ''}`} style={{ ['--s' as string]: status.color, ['--cat' as string]: cat.color }}>
      {card.media?.poster ? <span className="cal-chip-poster" style={{ backgroundImage: `url("${card.media.poster}")` }} /> : <span className="cal-chip-emoji">{cat.emoji}</span>}
      <span className="cal-chip-main">
        <span className="cal-chip-title">{card.title || 'Sans titre'}</span>
        <span className="cal-chip-status">
          <i />
          {status.label}
          {card.media && <span className="muted">{card.media.type === 'tv' ? <Tv size={10} /> : <Film size={10} />}</span>}
        </span>
        {card.tags.length > 0 && (
          <span className="cal-chip-tags">
            {card.tags.slice(0, 2).map((t) => (
              <span key={t} style={{ ['--h' as string]: tagHue(t) }}>
                #{t}
              </span>
            ))}
            {card.tags.length > 2 && <span className="more">+{card.tags.length - 2}</span>}
          </span>
        )}
      </span>
    </div>
  )
}

function DraggableChip({ card }: { card: Card }) {
  const setOpen = useStore((s) => s.setOpenCard)
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: card.id })
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 520, damping: 30 }}
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => setOpen(card.id)}
      title={`${card.title} — ${getStatus(card.status).label}${card.tags.length ? ' — ' + card.tags.map((t) => '#' + t).join(' ') : ''}`}
    >
      <Chip card={card} ghost={isDragging} />
    </motion.div>
  )
}

function Day({ date, cards, inMonth, today }: { date: string; cards: Card[]; inMonth: boolean; today: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${date}` })
  const d = parse(date)
  const weekend = d.getDay() === 0 || d.getDay() === 6
  return (
    <div
      ref={setNodeRef}
      className={`cal-day${inMonth ? '' : ' out'}${weekend ? ' weekend' : ''}${date === today ? ' today' : ''}${date < today ? ' past' : ''}${isOver ? ' over' : ''}`}
    >
      <div className="cal-day-head">
        <span className="cal-day-num">{d.getDate() === 1 ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : d.getDate()}</span>
        {cards.length > 0 && <span className="cal-day-count">{cards.length}</span>}
      </div>
      <div className="cal-day-body">
        <AnimatePresence initial={false}>
          {cards.map((c) => (
            <DraggableChip key={c.id} card={c} />
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Tray({ cards }: { cards: Card[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'tray' })
  return (
    <aside ref={setNodeRef} className={`cal-tray${isOver ? ' over' : ''}`}>
      <div className="cal-tray-head">
        <CalendarOff size={15} />
        <div>
          <div className="col-title">
            Sans date <span className="col-count">{cards.length}</span>
          </div>
          <div className="col-hint">Glisse une fiche sur un jour pour planifier</div>
        </div>
      </div>
      <div className="cal-tray-body">
        <AnimatePresence initial={false}>
          {cards.map((c) => (
            <DraggableChip key={c.id} card={c} />
          ))}
        </AnimatePresence>
        {!cards.length && <div className="cal-empty">Tout est planifié 🎬</div>}
      </div>
    </aside>
  )
}

export function CalendarView({ cards }: { cards: Card[] }) {
  const mobile = useIsMobile()
  return mobile ? <PhoneCalendar cards={cards} /> : <DesktopCalendar cards={cards} />
}

function DesktopCalendar({ cards }: { cards: Card[] }) {
  const updateCard = useStore((s) => s.updateCard)
  const today = useToday()
  const [cursor, setCursor] = useState(() => {
    const n = new Date()
    return new Date(n.getFullYear(), n.getMonth(), 1)
  })
  const [dir, setDir] = useState(0)
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useDragSensors()

  // 6 semaines affichées, en commençant le lundi
  const days = useMemo(() => {
    const first = new Date(cursor)
    const offset = (first.getDay() + 6) % 7
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset)
    return Array.from({ length: 42 }, (_, i) => iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)))
  }, [cursor])

  const byDay = useMemo(() => {
    const m = new Map<string, Card[]>()
    cards.forEach((c) => c.shootDate && m.set(c.shootDate, [...(m.get(c.shootDate) ?? []), c]))
    return m
  }, [cards])
  const undated = cards.filter((c) => !c.shootDate && c.status !== 'published')
  const monthKey = iso(cursor).slice(0, 7)
  const inMonth = cards.filter((c) => c.shootDate?.startsWith(monthKey)).length

  const go = (delta: number) => {
    setDir(delta)
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1))
  }
  const goToday = () => {
    const n = new Date()
    setDir(n < cursor ? -1 : 1)
    setCursor(new Date(n.getFullYear(), n.getMonth(), 1))
  }

  const onStart = (e: DragStartEvent) => setActiveId(String(e.active.id))
  const onEnd = (e: DragEndEvent) => {
    setActiveId(null)
    const card = cards.find((c) => c.id === e.active.id)
    const over = e.over ? String(e.over.id) : null
    if (!card || !over) return
    const prev = card.shootDate
    const next = over === 'tray' ? undefined : over.slice(4)
    if (prev === next) return
    updateCard(card.id, { shootDate: next })
    toast(next ? `📅 « ${card.title} » → ${longDate(next)}` : `« ${card.title} » n’a plus de date`, {
      label: 'Annuler',
      run: () => updateCard(card.id, { shootDate: prev }),
    })
  }

  const active = cards.find((c) => c.id === activeId)
  const label = cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setActiveId(null)}>
      <motion.div className="calendar" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
        <div className="cal-main">
          <div className="cal-toolbar">
            <div className="cal-nav">
              <button className="btn icon ghost" onClick={() => go(-1)} title="Mois précédent">
                <ChevronLeft size={18} />
              </button>
              <button className="btn icon ghost" onClick={() => go(1)} title="Mois suivant">
                <ChevronRight size={18} />
              </button>
            </div>
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.h2
                key={monthKey}
                className="cal-title"
                custom={dir}
                initial={{ opacity: 0, y: dir * 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: dir * -14 }}
                transition={{ duration: 0.22 }}
              >
                {label}
              </motion.h2>
            </AnimatePresence>
            <span className="muted cal-sub">
              {inMonth} tournage{inMonth > 1 ? 's' : ''} ce mois-ci
            </span>
            <button className="btn sm" style={{ marginLeft: 'auto' }} onClick={goToday}>
              Aujourd’hui
            </button>
          </div>
          <div className="cal-weekdays">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <AnimatePresence mode="wait" initial={false} custom={dir}>
            <motion.div
              key={monthKey}
              className="cal-grid"
              initial={{ opacity: 0, x: dir * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -40 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              {days.map((d) => (
                <Day key={d} date={d} cards={byDay.get(d) ?? []} inMonth={d.startsWith(monthKey)} today={today} />
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
        <Tray cards={undated} />
      </motion.div>
      <DragOverlay dropAnimation={dropAnimation}>{active ? <Chip card={active} overlay /> : null}</DragOverlay>
    </DndContext>
  )
}

// ============================================================
// Téléphone : mois compact (une pastille par fiche), puis la liste du jour touché
// et les fiches sans date, qu'un bouton planifie sur ce jour (pas de glisser-déposer).
// ============================================================
const shortDate = (s: string) => parse(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

function PhoneRow({ card, action }: { card: Card; action?: ReactNode }) {
  const setOpen = useStore((s) => s.setOpenCard)
  const status = getStatus(card.status)
  const cat = getCategory(card.categoryId)
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="pcal-row"
      style={{ ['--s' as string]: status.color, ['--cat' as string]: cat.color }}
    >
      <button className="pcal-open" onClick={() => setOpen(card.id)}>
        {card.media?.poster ? <span className="pcal-poster" style={{ backgroundImage: `url("${card.media.poster}")` }} /> : <span className="pcal-emoji">{cat.emoji}</span>}
        <span className="pcal-txt">
          <b>{card.title || 'Sans titre'}</b>
          <span className="pcal-status">
            <i />
            {status.label}
            <span className="muted">· {cat.label}</span>
          </span>
        </span>
      </button>
      {action}
    </motion.div>
  )
}

function PhoneCalendar({ cards }: { cards: Card[] }) {
  const updateCard = useStore((s) => s.updateCard)
  const today = useToday()
  const [selected, setSelected] = useState(today)
  const [cursor, setCursor] = useState(() => {
    const n = new Date()
    return new Date(n.getFullYear(), n.getMonth(), 1)
  })
  const [dir, setDir] = useState(0)
  const monthKey = iso(cursor).slice(0, 7)

  // 5 ou 6 semaines, en commençant le lundi
  const days = useMemo(() => {
    const offset = (cursor.getDay() + 6) % 7
    const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - offset)
    const all = Array.from({ length: 42 }, (_, i) => iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)))
    return all[35].startsWith(monthKey) ? all : all.slice(0, 35)
  }, [cursor, monthKey])

  const byDay = useMemo(() => {
    const m = new Map<string, Card[]>()
    cards.forEach((c) => c.shootDate && m.set(c.shootDate, [...(m.get(c.shootDate) ?? []), c]))
    return m
  }, [cards])
  const undated = cards.filter((c) => !c.shootDate && c.status !== 'published')
  const dayCards = byDay.get(selected) ?? []

  const go = (delta: number) => {
    setDir(delta)
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1))
  }
  const pick = (d: string) => {
    setSelected(d)
    if (!d.startsWith(monthKey)) {
      const p = parse(d)
      setDir(d < monthKey ? -1 : 1)
      setCursor(new Date(p.getFullYear(), p.getMonth(), 1))
    }
  }
  const goToday = () => {
    setDir(today < monthKey ? -1 : 1)
    pick(today)
    const n = new Date()
    setCursor(new Date(n.getFullYear(), n.getMonth(), 1))
  }
  const setDate = (card: Card, next: string | undefined) => {
    const prev = card.shootDate
    updateCard(card.id, { shootDate: next })
    toast(next ? `📅 « ${card.title} » → ${longDate(next)}` : `« ${card.title} » n’a plus de date`, {
      label: 'Annuler',
      run: () => updateCard(card.id, { shootDate: prev }),
    })
  }

  // glisser le doigt sur le mois : mois précédent / suivant
  const [touch, setTouch] = useState<{ x: number; y: number } | null>(null)
  const label = cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

  return (
    <motion.div className="pcal" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
      <div className="pcal-month">
        <div className="pcal-toolbar">
          <button className="btn icon ghost" onClick={() => go(-1)} aria-label="Mois précédent">
            <ChevronLeft size={20} />
          </button>
          <h2 className="cal-title">{label}</h2>
          <button className="btn icon ghost" onClick={() => go(1)} aria-label="Mois suivant">
            <ChevronRight size={20} />
          </button>
          <button className="btn sm" onClick={goToday}>
            Aujourd’hui
          </button>
        </div>
        <div className="pcal-weekdays">
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={monthKey}
            className="pcal-grid"
            initial={{ opacity: 0, x: dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -40 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onTouchStart={(e) => setTouch({ x: e.touches[0].clientX, y: e.touches[0].clientY })}
            onTouchEnd={(e) => {
              if (!touch) return
              const dx = e.changedTouches[0].clientX - touch.x
              const dy = e.changedTouches[0].clientY - touch.y
              setTouch(null)
              if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1)
            }}
          >
            {days.map((d) => {
              const list = byDay.get(d) ?? []
              const cls = ['pcal-day', !d.startsWith(monthKey) && 'out', d === today && 'today', d === selected && 'sel', d < today && 'past'].filter(Boolean).join(' ')
              return (
                <button key={d} className={cls} onClick={() => pick(d)} aria-label={`${longDate(d)}${list.length ? `, ${list.length} fiche${list.length > 1 ? 's' : ''}` : ''}`}>
                  <span className="n">{parse(d).getDate()}</span>
                  <span className="dots">
                    {list.slice(0, 3).map((c) => (
                      <i key={c.id} style={{ background: getStatus(c.status).color }} />
                    ))}
                    {list.length > 3 && <small>+{list.length - 3}</small>}
                  </span>
                </button>
              )
            })}
          </motion.div>
        </AnimatePresence>
      </div>

      <section className="pcal-section">
        <h3>
          <span>{longDate(selected)}</span>
          {selected === today && <em>Aujourd’hui</em>}
          {dayCards.length > 0 && <small>{dayCards.length}</small>}
        </h3>
        <div className="pcal-list">
          <AnimatePresence initial={false} mode="popLayout">
            {dayCards.map((c) => (
              <PhoneRow
                key={c.id}
                card={c}
                action={
                  <button className="btn ghost icon" onClick={() => setDate(c, undefined)} aria-label="Retirer la date" title="Retirer la date">
                    <X size={16} />
                  </button>
                }
              />
            ))}
          </AnimatePresence>
          {!dayCards.length && <p className="pcal-empty">Rien de prévu ce jour-là.{undated.length ? ' Planifie une fiche sans date ci-dessous.' : ''}</p>}
        </div>
      </section>

      <section className="pcal-section">
        <h3>
          <CalendarOff size={14} />
          <span>Sans date</span>
          <small>{undated.length}</small>
        </h3>
        <div className="pcal-list">
          <AnimatePresence initial={false} mode="popLayout">
            {undated.map((c) => (
              <PhoneRow
                key={c.id}
                card={c}
                action={
                  <button className="btn sm pcal-plan" onClick={() => setDate(c, selected)} title={`Planifier le ${longDate(selected)}`}>
                    <CalendarPlus size={14} /> {shortDate(selected)}
                  </button>
                }
              />
            ))}
          </AnimatePresence>
          {!undated.length && <p className="pcal-empty">Tout est planifié 🎬</p>}
        </div>
      </section>
    </motion.div>
  )
}
