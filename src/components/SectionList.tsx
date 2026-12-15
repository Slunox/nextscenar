import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AnimatePresence } from 'motion/react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripHorizontal } from 'lucide-react'
import type { Card, Section } from '../types'
import { countWords, formatDuration, stripHtml, useStore } from '../store'
import { SectionBlock, type DragHandle } from './SectionBlock'

/**
 * Sections réordonnables par glisser-déposer (poignée en haut au centre de chaque section).
 * Pendant le glisser, toutes les sections se replient sur leur titre : on voit tout le plan
 * d'un coup, même avec de longs textes. Elles se redéplient au dépôt.
 */
const dropAnimation: DropAnimation = {
  duration: 200,
  easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
  sideEffects: ({ dragOverlay }) => {
    dragOverlay.node.classList.add('dropping')
  },
}

// L'aperçu glissé est compact, mais dnd-kit garde la hauteur de la section d'origine :
// on calcule la cible avec une zone de la taille de l'aperçu (en haut, sous le pointeur)
const collision: CollisionDetection = (args) => {
  const r = args.collisionRect
  const h = 64
  return closestCenter({ ...args, collisionRect: { ...r, height: h, bottom: r.top + h } })
}

function SortableSection(props: {
  cardId: string
  section: Section
  index: number
  total: number
  animateLayout: boolean
  onPickMedia: () => void
  onMove: (d: -1 | 1) => void
  onPrepare: (id: string, y: number) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: props.section.id,
    transition: { duration: 220, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
  })
  // dès l'appui sur la poignée : on replie les sections (avant que le glisser ne mesure quoi que ce soit)
  const handle: DragHandle = {
    ref: setActivatorNodeRef,
    attributes,
    listeners: {
      ...listeners,
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button === 0) props.onPrepare(props.section.id, e.clientY)
        listeners?.onPointerDown?.(e)
      },
    },
  }
  return (
    <div ref={setNodeRef} className={`section-sortable${isDragging ? ' is-dragging' : ''}`} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <SectionBlock cardId={props.cardId} section={props.section} index={props.index} total={props.total} animateLayout={props.animateLayout} onPickMedia={props.onPickMedia} onMove={props.onMove} handle={handle} />
    </div>
  )
}

function SectionPreview({ section, index }: { section: Section; index: number }) {
  const wpm = useStore((s) => s.settings.wpm)
  const words = countWords(section.content)
  const excerpt = stripHtml(section.content).replace(/\s+/g, ' ').trim()
  return (
    <div className={`section-preview${section.spoiler ? ' spoiler' : ''}`}>
      <span className="section-grip static">
        <GripHorizontal size={14} />
      </span>
      <div className="section-preview-row">
        <span className="section-num">{String(index + 1).padStart(2, '0')}</span>
        <strong>{section.title || 'Sans titre'}</strong>
        {section.spoiler && <span className="spoiler-tag">Spoiler</span>}
        <span className="muted">{words ? `${words} mots · ~${formatDuration(words, wpm)}` : 'vide'}</span>
      </div>
      {excerpt && <p>{excerpt.slice(0, 120)}</p>}
    </div>
  )
}

export function SectionList({
  card,
  onPickMedia,
}: {
  card: Card
  onPickMedia: (sectionId: string) => void
}) {
  const reorder = useStore((s) => s.reorderSections)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const savedScroll = useRef(0)
  const dragging = useRef(false)
  // pas d'animation de mise en page juste après un dépôt (dnd-kit a déjà placé la section)
  const [settling, setSettling] = useState(false)
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // La zone qui défile : les sections (ordinateur), ou toute la fiche sur téléphone (.sections n'y défile pas)
  const scrollerOf = () => {
    const sections = listRef.current?.closest<HTMLElement>('.sections')
    if (sections && getComputedStyle(sections).overflowY !== 'visible') return sections
    return listRef.current?.closest<HTMLElement>('.editor-grid') ?? null
  }

  /** Replie toutes les sections et garde celle attrapée sous le pointeur */
  const prepare = (id: string, y: number) => {
    const list = listRef.current
    const sc = scrollerOf()
    if (!list || !sc) return
    savedScroll.current = sc.scrollTop
    clearTimeout(settleTimer.current)
    flushSync(() => {
      setSettling(true)
      setPreparing(true)
    })
    const slot = document.getElementById(`sec-${id}`)
    if (!slot) return
    let diff = y - slot.getBoundingClientRect().top
    if (diff < 0) sc.scrollTop += -diff
    else {
      const up = Math.min(diff, sc.scrollTop)
      sc.scrollTop -= up
      diff -= up
      list.style.paddingTop = diff > 0 ? `${diff}px` : ''
    }
    // simple clic sans glisser : on remet tout comme avant
    window.addEventListener(
      'pointerup',
      () =>
        requestAnimationFrame(() => {
          if (dragging.current) return
          unprepare()
          sc.scrollTop = savedScroll.current
        }),
      { once: true },
    )
  }
  const unprepare = () => {
    if (listRef.current) listRef.current.style.paddingTop = ''
    setPreparing(false)
    settleTimer.current = setTimeout(() => setSettling(false), 350)
  }

  const onStart = ({ active }: DragStartEvent) => {
    dragging.current = true
    clearTimeout(settleTimer.current)
    setSettling(true)
    setActiveId(String(active.id))
  }
  const finish = () => {
    dragging.current = false
    setActiveId(null)
    unprepare()
  }
  const onEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id)
    if (over && active.id !== over.id) {
      reorder(
        card.id,
        card.sections.findIndex((s) => s.id === active.id),
        card.sections.findIndex((s) => s.id === over.id),
      )
    }
    finish()
    // une fois redéplié, on ramène la section déplacée sous les yeux
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })),
    )
  }

  const activeIndex = card.sections.findIndex((s) => s.id === activeId)
  const active = activeIndex >= 0 ? card.sections[activeIndex] : null

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onStart}
      onDragEnd={onEnd}
      onDragCancel={finish}
      autoScroll={{ threshold: { x: 0, y: 0.15 } }}
    >
      <SortableContext items={card.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <div ref={listRef} className={`section-list${activeId || preparing ? ' reordering' : ''}`}>
          <AnimatePresence initial={false}>
            {card.sections.map((s, i) => (
              <SortableSection
                key={s.id}
                cardId={card.id}
                section={s}
                index={i}
                total={card.sections.length}
                animateLayout={!settling}
                onPickMedia={() => onPickMedia(s.id)}
                onMove={(d) => reorder(card.id, i, i + d)}
                onPrepare={prepare}
              />
            ))}
          </AnimatePresence>
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={dropAnimation}>{active ? <SectionPreview section={active} index={activeIndex} /> : null}</DragOverlay>
    </DndContext>
  )
}
