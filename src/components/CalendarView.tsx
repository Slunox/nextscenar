import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
// Téléphone : mois compact (une pastille par fiche), puis la liste « À venir ».
// Les fiches sans date attendent dans un bandeau : il ouvre une feuille où l'on choisit
// la fiche, puis on touche un jour du mois pour la planifier (pas de glisser-déposer).
// ============================================================
const DAY_MS = 24 * 60 * 60 * 1000
/** « aujourd'hui », « demain », « dans 5 j » */
const relDay = (d: string, today: string) => {
  const n = Math.round((parse(d).getTime() - parse(today).getTime()) / DAY_MS)
  return n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} j`
}
/** lignes « À venir » visibles avant « Afficher tout » */
const SOON = 6

function PhoneRow({
  card,
  action,
  lead,
  onOpen,
  className = '',
}: {
  card: Card
  action?: ReactNode
  lead?: ReactNode
  onOpen?: () => void
  className?: string
}) {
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
      className={`pcal-row ${className}`}
      style={{ ['--s' as string]: status.color, ['--cat' as string]: cat.color }}
    >
      <button className="pcal-open" onClick={onOpen ?? (() => setOpen(card.id))}>
        {lead ?? (card.media?.poster ? <span className="pcal-poster" style={{ backgroundImage: `url("${card.media.poster}")` }} /> : <span className="pcal-emoji">{cat.emoji}</span>)}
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

/** Pavé date d'une ligne « À venir » : jour de la semaine et numéro */
function DateBlock({ date }: { date: string }) {
  const d = parse(date)
  return (
    <span className="pcal-date" aria-hidden="true">
      <small>{d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</small>
      <b>{d.getDate()}</b>
    </span>
  )
}

function PhoneCalendar({ cards }: { cards: Card[] }) {
  const updateCard = useStore((s) => s.updateCard)
  const today = useToday()
  // jour touché dans le mois (null : seulement « À venir »)
  const [selected, setSelected] = useState<string | null>(null)
  const [cursor, setCursor] = useState(() => {
    const n = new Date()
    return new Date(n.getFullYear(), n.getMonth(), 1)
  })
  const [dir, setDir] = useState(0)
  // feuille « Sans date » ouverte, et fiche dont on choisit le jour
  const [sheet, setSheet] = useState(false)
  const [picking, setPicking] = useState<string | null>(null)
  // fiche tout juste planifiée : surlignée un instant dans « À venir »
  const [fresh, setFresh] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const root = useRef<HTMLDivElement>(null)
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
  const upcoming = useMemo(
    () => cards.filter((c) => c.shootDate && c.shootDate >= today && c.status !== 'published').sort((a, b) => a.shootDate!.localeCompare(b.shootDate!)),
    [cards, today],
  )
  const undated = cards.filter((c) => !c.shootDate && c.status !== 'published')
  const pickingCard = picking ? undated.find((c) => c.id === picking) : undefined
  const dayCards = selected ? (byDay.get(selected) ?? []) : []
  const shown = showAll ? upcoming : upcoming.slice(0, SOON)

  useEffect(() => {
    if (!fresh) return
    // la fiche planifiée vient se placer au milieu de l'écran, au-dessus du message « Annuler »
    const r = requestAnimationFrame(() => root.current?.querySelector('.pcal-row.fresh')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
    const t = setTimeout(() => setFresh(null), 2600)
    return () => {
      cancelAnimationFrame(r)
      clearTimeout(t)
    }
  }, [fresh])

  const showMonthOf = (d: string) => {
    if (d.startsWith(monthKey)) return
    const p = parse(d)
    setDir(d < monthKey ? -1 : 1)
    setCursor(new Date(p.getFullYear(), p.getMonth(), 1))
  }
  const go = (delta: number) => {
    setDir(delta)
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1))
  }
  const goToday = () => {
    setDir(today < monthKey ? -1 : 1)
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
  const closeSheet = () => {
    setSheet(false)
    setPicking(null)
  }
  const openSheet = () => {
    setSelected(null)
    setPicking(null)
    setSheet(true)
    // le mois reste visible au-dessus de la feuille
    root.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const pick = (d: string) => {
    if (sheet) {
      // feuille ouverte : un jour touché planifie la fiche choisie
      if (!pickingCard) return
      setDate(pickingCard, d)
      setFresh(pickingCard.id)
      showMonthOf(d)
      closeSheet()
      return
    }
    setSelected((s) => (s === d ? null : d))
    showMonthOf(d)
  }

  // glisser le doigt sur le mois : mois précédent / suivant
  const [touch, setTouch] = useState<{ x: number; y: number } | null>(null)
  const label = cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

  return (
    <>
      <motion.div
        ref={root}
        className={`pcal${sheet ? ' with-sheet' : ''}`}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      >
        <AnimatePresence initial={false}>
          {sheet && (
            <motion.div key="hint" className="pcal-hint" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <div>
                <span>
                  {pickingCard ? (
                    <>
                      Touche un jour pour planifier <b>« {pickingCard.title || 'Sans titre'} »</b>
                    </>
                  ) : (
                    'Quelle fiche veux-tu planifier ?'
                  )}
                </span>
                <button className="btn sm" onClick={closeSheet}>
                  Annuler
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className={`pcal-month${sheet && !pickingCard ? ' dim' : ''}`}>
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
                const free = !!pickingCard && d >= today && !list.length
                const cls = ['pcal-day', !d.startsWith(monthKey) && 'out', d === today && 'today', d === selected && 'sel', d < today && 'past', free && 'free']
                  .filter(Boolean)
                  .join(' ')
                return (
                  <button
                    key={d}
                    className={cls}
                    onClick={() => pick(d)}
                    aria-label={
                      pickingCard ? `Planifier le ${longDate(d)}` : `${longDate(d)}${list.length ? `, ${list.length} fiche${list.length > 1 ? 's' : ''}` : ''}`
                    }
                  >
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

        {selected && (
          <section className="pcal-section">
            <h3>
              <span>{longDate(selected)}</span>
              {selected === today && <em>Aujourd’hui</em>}
              <button className="btn ghost icon sm" onClick={() => setSelected(null)} aria-label="Fermer ce jour" title="Fermer">
                <X size={15} />
              </button>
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
              {!dayCards.length && <p className="pcal-empty">Rien de prévu ce jour-là.</p>}
            </div>
          </section>
        )}

        <section className="pcal-section">
          <h3>
            <span>À venir</span>
            <small>{upcoming.length}</small>
          </h3>
          <div className="pcal-list">
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((c) => {
                const soon = c.shootDate! <= iso(new Date(parse(today).getTime() + 2 * DAY_MS))
                return (
                  <PhoneRow
                    key={c.id}
                    card={c}
                    className={fresh === c.id ? 'fresh' : ''}
                    lead={<DateBlock date={c.shootDate!} />}
                    action={<span className={`pcal-rel${soon ? ' soon' : ''}`}>{relDay(c.shootDate!, today)}</span>}
                  />
                )
              })}
            </AnimatePresence>
            {!upcoming.length && <p className="pcal-empty">Aucun tournage prévu.{undated.length ? ' Planifie une fiche sans date ci-dessous.' : ''}</p>}
            {upcoming.length > SOON && (
              <button className="pcal-more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Afficher moins' : `Afficher les ${upcoming.length} tournages`}
              </button>
            )}
          </div>
        </section>

        {undated.length > 0 && !sheet && (
          <button className="pcal-undated" onClick={openSheet}>
            <CalendarOff size={18} />
            <span>
              {undated.length} fiche{undated.length > 1 ? 's' : ''} sans date
            </span>
            <b>Planifier</b>
          </button>
        )}
      </motion.div>

      <AnimatePresence>
        {sheet && (
          <motion.div
            key="sheet"
            className="pcal-sheet"
            role="dialog"
            aria-label="Fiches sans date"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          >
            <span className="pcal-grip" aria-hidden="true" />
            <h3>
              <span>Sans date</span>
              <small>{undated.length}</small>
              <button className="btn ghost icon sm" onClick={closeSheet} aria-label="Fermer" title="Fermer">
                <X size={16} />
              </button>
            </h3>
            <div className="pcal-list">
              {(pickingCard ? [pickingCard] : undated).map((c) => (
                <PhoneRow
                  key={c.id}
                  card={c}
                  className={picking === c.id ? 'chosen' : ''}
                  onOpen={() => setPicking((p) => (p === c.id ? null : c.id))}
                  action={
                    pickingCard ? (
                      <button className="btn sm" onClick={() => setPicking(null)}>
                        Changer
                      </button>
                    ) : (
                      <CalendarPlus size={18} className="pcal-plan-icon" aria-hidden="true" />
                    )
                  }
                />
              ))}
              {!undated.length && <p className="pcal-empty">Tout est planifié 🎬</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
