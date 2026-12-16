import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  CalendarDays,
  Check,
  ClipboardCopy,
  CopyPlus,
  Film,
  Flame,
  GripVertical,
  History,
  ImagePlus,
  ListOrdered,
  MonitorPlay,
  PenLine,
  SlidersHorizontal,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Tv,
  X,
  Clapperboard,
} from 'lucide-react'
import type { Card, MediaInfo, Section } from '../types'
import { CATEGORIES, STATUSES, getCategory, getStatus } from '../templates'
import { useIsMobile } from '../useMobile'
import { cardProgress, cardWords, countWords, formatDuration, stripHtml, uid, useStore } from '../store'
import { formatDate, getDetails } from '../tmdb'
import { Modal, Ring, burst, toast } from '../ui'
import { normalizeTag, tagHue, useAllTags } from '../tags'
import { SectionBlock } from './SectionBlock'
import { MediaPicker } from './MediaPicker'
import { HistoryDialog } from './HistoryDialog'
import { TargetDuration } from './TargetDuration'

type PickTarget = { kind: 'card' } | { kind: 'section'; id: string } | null
type MobileTab = 'script' | 'plan' | 'details'

export function CardEditor({ card, onOpenSettings }: { card: Card; onOpenSettings: () => void }) {
  const close = () => useStore.getState().setOpenCard(null)
  const updateCard = useStore((s) => s.updateCard)
  const updateSection = useStore((s) => s.updateSection)
  const addSection = useStore((s) => s.addSection)
  const reorder = useStore((s) => s.reorderSections)
  const setPrompter = useStore((s) => s.setPrompter)
  const wpm = useStore((s) => s.settings.wpm)
  const [pick, setPick] = useState<PickTarget>(null)
  // chaque ouverture recharge la liste (nouvelle clé)
  const [history, setHistory] = useState(0)
  const [active, setActive] = useState<string | undefined>(card.sections[0]?.id)
  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const cat = getCategory(card.categoryId)
  const m = card.media
  const words = cardWords(card)

  // Téléphone : la fiche est découpée en trois onglets (Script / Plan / Détails).
  // Chaque onglet garde sa propre position de défilement.
  const mobile = useIsMobile()
  const [tab, setTabState] = useState<MobileTab>('script')
  const scrollPos = useRef<Partial<Record<MobileTab, number>>>({})
  const setTab = (t: MobileTab) => {
    if (t === tab) return
    if (grid.current) scrollPos.current[tab] = grid.current.scrollTop
    setTabState(t)
  }
  useLayoutEffect(() => {
    if (grid.current) grid.current.scrollTop = scrollPos.current[tab] ?? 0
  }, [tab])
  const status = getStatus(card.status)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pick && !useStore.getState().prompterCardId) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pick])

  // section active = la dernière dont le haut a passé la ligne de lecture (30 % de la zone d'écriture)
  // en bas de page : la dernière section ; pendant un saut depuis le plan : la section visée
  const jump = useRef<string | null>(null)
  useEffect(() => {
    const list = scroller.current
    // sur téléphone, c'est toute la fiche qui défile, pas la colonne des sections
    const root = mobile ? grid.current : list
    if (!list || !root) return
    let frame = 0
    let idle: ReturnType<typeof setTimeout> | undefined
    const compute = () => {
      frame = 0
      if (!list.offsetParent) return // onglet Plan ou Détails : sections masquées
      const els = [...list.querySelectorAll<HTMLElement>('[data-section]')]
      if (!els.length) return
      if (jump.current) return setActive(jump.current)
      const box = root.getBoundingClientRect()
      const atBottom = root.scrollTop + root.clientHeight >= root.scrollHeight - 4
      if (atBottom && root.scrollTop > 0) return setActive(els[els.length - 1].dataset.section)
      const line = box.top + Math.min(root.clientHeight * 0.3, 240)
      let current = els[0]
      for (const el of els) {
        if (el.getBoundingClientRect().top <= line) current = el
        else break
      }
      setActive(current.dataset.section)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(compute)
      // fin du défilement (plus d'événement pendant 120 ms) : on libère le saut
      clearTimeout(idle)
      idle = setTimeout(() => {
        if (jump.current) {
          jump.current = null
          compute()
        }
      }, 120)
    }
    root.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    compute()
    return () => {
      root.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
      clearTimeout(idle)
    }
  }, [card.sections.length, mobile])

  const goTo = (id: string) => {
    jump.current = id
    setActive(id)
    if (mobile && tab !== 'script') {
      // depuis l'onglet Plan : on revient au script, puis on saute à la section une fois affichée
      setTab('script')
      // position de mise en page (offsetTop) et non à l'écran : les sections qui réapparaissent
      // sont encore en cours d'animation et fausseraient scrollIntoView
      requestAnimationFrame(() => {
        const el = document.getElementById(`sec-${id}`)
        const g = grid.current
        if (el && g) g.scrollTop = el.offsetTop - g.offsetTop - 8
      })
    } else document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    // déjà à la bonne place : pas de défilement, donc pas de fin de défilement
    setTimeout(() => {
      if (jump.current === id) jump.current = null
    }, 1200)
  }

  const onPicked = (media: MediaInfo) => {
    if (pick?.kind === 'card') {
      updateCard(card.id, { media })
      toast(<>🎬 Infos de <b>{media.title}</b> importées</>)
    } else if (pick?.kind === 'section') {
      const s = card.sections.find((x) => x.id === pick.id)
      updateSection(card.id, pick.id, {
        media,
        title: s && /^(#\d|Sortie \d|Visionnage \d)$/.test(s.title) ? `${s.title} — ${media.title}` : s?.title,
      })
    }
    setPick(null)
  }

  const exportMd = async () => {
    const lines = [`# ${card.title}`, '']
    if (m) lines.push(`> ${m.title}${m.year ? ` (${m.year})` : ''}${m.overview ? ` — ${m.overview}` : ''}`, '')
    card.sections.forEach((s) => {
      lines.push(`## ${s.title}${s.spoiler ? ' ⚠️ SPOILER' : ''}`, '', stripHtml(s.content).trim(), '')
    })
    await navigator.clipboard.writeText(lines.join('\n'))
    toast('📋 Script copié en Markdown')
  }

  const del = () => {
    const snapshot = structuredClone(card)
    useStore.getState().deleteCard(card.id)
    toast(<>Fiche supprimée</>, { label: 'Annuler', run: () => useStore.getState().importCards([snapshot], false) }, 6000)
  }

  return (
    <motion.div className="editor-wrap" initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
      <motion.div className="editor-scrim" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div
        className="editor"
        style={{ ['--cat' as string]: cat.color }}
        initial={{ opacity: 0, y: 60, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 300, damping: 32 }}
      >
        {/* ---------- En-tête cinéma ---------- */}
        <header className="hero">
          <div className={`hero-bg${m?.backdrop ? '' : ' none'}`} style={m?.backdrop ? { backgroundImage: `url("${m.backdrop}")` } : undefined} />
          <div className="hero-bar">
            <span className="pill" style={{ ['--c' as string]: cat.color }}>
              {cat.emoji} {cat.label}
            </span>
            <span className="hint modified">Modifiée {new Date(card.updatedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
            <div className="row" style={{ marginLeft: 'auto', gap: 6 }}>
              <button className="btn ghost sm" onClick={exportMd} title="Copier le script en Markdown">
                <ClipboardCopy size={14} /> <span className="lbl">Copier</span>
              </button>
              <button className="btn ghost sm" title="Historique des versions" onClick={() => setHistory(Date.now())}>
                <History size={14} />
              </button>
              <button
                className="btn ghost sm"
                title="Dupliquer"
                onClick={() => {
                  const id = useStore.getState().duplicateCard(card.id)
                  useStore.getState().setOpenCard(id)
                  toast('Fiche dupliquée')
                }}
              >
                <CopyPlus size={14} />
              </button>
              <button className="btn ghost sm danger" onClick={del} title="Supprimer la fiche">
                <Trash2 size={14} />
              </button>
              <button className="btn primary sm" onClick={() => setPrompter(card.id)} title="Prompteur">
                <MonitorPlay size={15} /> <span className="lbl">Prompteur</span>
              </button>
              <button className="btn ghost sm icon" onClick={close} title="Fermer (Échap)">
                <X size={17} />
              </button>
            </div>
          </div>
          <div className="hero-main">
            <div className="hero-poster" style={m?.poster ? { backgroundImage: `url("${m.poster}")` } : undefined}>
              {!m?.poster && (cat.needsMedia ? <Film size={28} /> : <span style={{ fontSize: 40 }}>{cat.emoji}</span>)}
              <button onClick={() => setPick({ kind: 'card' })} title="Lier un film / une série">
                <ImagePlus size={22} />
              </button>
            </div>
            <div className="grow">
              <input className="title-input" value={card.title} onChange={(e) => updateCard(card.id, { title: e.target.value })} />
              <div className="hero-facts">
                {m ? (
                  <>
                    <span>
                      {m.type === 'tv' ? <Tv size={14} /> : <Film size={14} />} {m.title}
                      {m.originalTitle && m.originalTitle !== m.title && <i className="muted"> ({m.originalTitle})</i>}
                    </span>
                    {m.releaseDate && <span>{formatDate(m.releaseDate)}</span>}
                    {m.type === 'tv' && m.seasons != null && (
                      <span>
                        {m.seasons} saison{m.seasons > 1 ? 's' : ''} · {m.episodes} épisodes
                      </span>
                    )}
                    {m.runtime ? <span>{m.runtime} min{m.type === 'tv' ? ' / ép.' : ''}</span> : null}
                    {m.rating ? (
                      <span>
                        <Star size={13} className="star" fill="currentColor" /> {m.rating}/10
                      </span>
                    ) : null}
                    {m.genres?.length ? <span>{m.genres.join(', ')}</span> : null}
                  </>
                ) : (
                  <button className="btn sm" onClick={() => setPick({ kind: 'card' })}>
                    <Film size={14} /> Lier un film ou une série
                  </button>
                )}
              </div>
              {mobile && (
                <button className="m-summary" style={{ ['--c' as string]: status.color }} onClick={() => setTab('details')}>
                  <i /> {status.label}
                  {card.shootDate && <> · {new Date(card.shootDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</>}
                  {words > 0 && <> · ≈ {formatDuration(words, wpm)}</>}
                  {card.priority === 'high' && <Flame size={13} className="m-flame" />}
                </button>
              )}
            </div>
          </div>
        </header>

        {mobile && (
          <nav className="tabs m-tabs" aria-label="Parties de la fiche">
            <button className={tab === 'script' ? 'on' : ''} aria-pressed={tab === 'script'} onClick={() => setTab('script')}>
              <PenLine size={15} /> Script
            </button>
            <button className={tab === 'plan' ? 'on' : ''} aria-pressed={tab === 'plan'} onClick={() => setTab('plan')}>
              <ListOrdered size={15} /> Plan <span className="m-count">{card.sections.length}</span>
            </button>
            <button className={tab === 'details' ? 'on' : ''} aria-pressed={tab === 'details'} onClick={() => setTab('details')}>
              <SlidersHorizontal size={15} /> Détails
            </button>
          </nav>
        )}

        <div className="editor-grid" ref={grid} data-tab={mobile ? tab : undefined}>
          {/* ---------- Plan ---------- */}
          <Outline card={card} active={active} onGo={goTo} onReorder={(a, b) => reorder(card.id, a, b)} onAdd={mobile ? () => addSection(card.id) : undefined} />

          {/* ---------- Sections ---------- */}
          <div className="sections" ref={scroller}>
            <AnimatePresence initial={false}>
              {card.sections.map((s, i) => (
                <SectionBlock
                  key={s.id}
                  cardId={card.id}
                  section={s}
                  index={i}
                  total={card.sections.length}
                  onPickMedia={() => setPick({ kind: 'section', id: s.id })}
                  onMove={(d) => reorder(card.id, i, i + d)}
                />
              ))}
            </AnimatePresence>
            <button className="add-section" onClick={() => addSection(card.id)}>
              <Plus size={16} /> Ajouter une section
            </button>
          </div>

          {/* ---------- Panneau latéral ---------- */}
          <aside className="side">
            <div className="side-block">
              <h4>Statut</h4>
              <div className="status-picker">
                {STATUSES.map((s) => (
                  <button
                    key={s.id}
                    className={`status-opt${card.status === s.id ? ' on' : ''}`}
                    style={{ ['--c' as string]: s.color }}
                    onClick={(e) => {
                      if (s.id === 'published' && card.status !== 'published') burst(e.clientX, e.clientY)
                      updateCard(card.id, { status: s.id })
                    }}
                  >
                    <i /> {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="side-block">
              <h4>Planning</h4>
              <div className="row">
                <CalendarDays size={16} className="muted" />
                <input
                  type="date"
                  className="input grow"
                  value={card.shootDate ?? ''}
                  onChange={(e) => updateCard(card.id, { shootDate: e.target.value || undefined })}
                />
              </div>
              <div className="row">
                <select className="select grow" value={card.categoryId} onChange={(e) => updateCard(card.id, { categoryId: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emoji} {c.label}
                    </option>
                  ))}
                </select>
                <button
                  className={`btn icon${card.priority === 'high' ? ' primary' : ''}`}
                  title="Prioritaire"
                  onClick={() => updateCard(card.id, { priority: card.priority === 'high' ? 'normal' : 'high' })}
                >
                  <Flame size={16} />
                </button>
              </div>
              <Tags card={card} />
            </div>

            <div className="side-block">
              <h4>
                Script <span style={{ marginLeft: 'auto' }}><Ring value={cardProgress(card)} size={18} /></span>
              </h4>
              <div className="row hint" style={{ justifyContent: 'space-between' }}>
                <span>{words} mots</span>
                <span>≈ {formatDuration(words, wpm)} à l’oral</span>
              </div>
              <TargetDuration card={card} words={words} />
            </div>

            <Checklist card={card} />

            {m && <MediaFields card={card} media={m} onChange={() => setPick({ kind: 'card' })} />}
          </aside>
        </div>
      </motion.div>

      <AnimatePresence>
        {pick && (
          <Modal onClose={() => setPick(null)} width={820}>
            <div className="modal-head">
              <h2>{pick.kind === 'card' ? 'Film ou série de la fiche' : 'Lier un titre à la section'}</h2>
              <button className="btn ghost icon" onClick={() => setPick(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <MediaPicker
                onPick={onPicked}
                initialQuery={pick.kind === 'card' ? m?.title ?? '' : ''}
                onOpenSettings={() => {
                  setPick(null)
                  onOpenSettings()
                }}
              />
            </div>
          </Modal>
        )}
      </AnimatePresence>
      <AnimatePresence>{!!history && <HistoryDialog key={history} card={card} onClose={() => setHistory(0)} />}</AnimatePresence>
    </motion.div>
  )
}

/* ---------------- Plan (réordonnable) ---------------- */
function OutlineItem({ s, i, active, onGo }: { s: Section; i: number; active: boolean; onGo: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id })
  const w = countWords(s.content)
  const btn = useRef<HTMLButtonElement>(null)
  // garde la section active visible dans le plan (sans faire défiler le reste de la page)
  useEffect(() => {
    const el = btn.current
    const list = el?.closest('.outline') as HTMLElement | null
    if (!active || !el || !list) return
    const r = el.getBoundingClientRect()
    const l = list.getBoundingClientRect()
    if (r.top < l.top + 40) list.scrollBy({ top: r.top - l.top - 40, behavior: 'smooth' })
    else if (r.bottom > l.bottom - 40) list.scrollBy({ top: r.bottom - l.bottom + 40, behavior: 'smooth' })
  }, [active])
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <button ref={btn} className={`outline-item${active ? ' active' : ''}${isDragging ? ' dragging' : ''}`} onClick={onGo}>
        <span className="grip" {...attributes} {...listeners} onClick={(e) => e.stopPropagation()}>
          <GripVertical size={13} />
        </span>
        <span className={`dot${w >= 5 ? ' done' : ''}`} />
        <span className="t" style={s.spoiler ? { color: 'var(--red)' } : undefined}>
          {i + 1}. {s.title || 'Sans titre'}
        </span>
        <span className="w">{w || ''}</span>
      </button>
    </div>
  )
}

function Outline({
  card,
  active,
  onGo,
  onReorder,
  onAdd,
}: {
  card: Card
  active?: string
  onGo: (id: string) => void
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
  const spoilWords = spoilers.reduce((n, s) => n + countWords(s.content), 0)
  const total = cardWords(card)
  return (
    <nav className="outline">
      <h4>Plan</h4>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
        <SortableContext items={card.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {card.sections.map((s, i) => (
            <OutlineItem key={s.id} s={s} i={i} active={active === s.id} onGo={() => onGo(s.id)} />
          ))}
        </SortableContext>
      </DndContext>
      {onAdd && (
        <button className="add-section" onClick={onAdd}>
          <Plus size={16} /> Ajouter une section
        </button>
      )}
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
      </div>
    </nav>
  )
}

/* ---------------- Tags ---------------- */
function Tags({ card }: { card: Card }) {
  const update = useStore((s) => s.updateCard)
  const all = useAllTags()
  const [v, setV] = useState('')
  const [focus, setFocus] = useState(false)
  const [hi, setHi] = useState(0)
  const [nav, setNav] = useState(false)
  const q = normalizeTag(v)
  // tags déjà utilisés ailleurs : ceux qui commencent par la saisie d'abord
  const suggestions = all
    .map((x) => x.tag)
    .filter((x) => !card.tags.includes(x) && (!q || x.includes(q)))
    .sort((a, b) => Number(b.startsWith(q)) - Number(a.startsWith(q)))
    .slice(0, 6)
  const open = focus && suggestions.length > 0

  const add = (raw = v) => {
    const tag = normalizeTag(raw)
    if (tag && !card.tags.includes(tag)) update(card.id, { tags: [...card.tags, tag] })
    setV('')
    setHi(0)
    setNav(false)
  }
  const remove = (tag: string) => update(card.id, { tags: card.tags.filter((x) => x !== tag) })

  return (
    <div className="tags-field">
      <div className="tags">
        <AnimatePresence>
          {card.tags.map((tag) => (
            <motion.span
              key={tag}
              layout
              className="tag"
              style={{ ['--h' as string]: tagHue(tag) }}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
            >
              #{tag}
              <button onClick={() => remove(tag)} title="Retirer">
                <X size={12} />
              </button>
            </motion.span>
          ))}
        </AnimatePresence>
        <input
          className="tag-input"
          placeholder="+ tag"
          value={v}
          onFocus={() => setFocus(true)}
          onBlur={() => {
            setFocus(false)
            if (q) add()
          }}
          onChange={(e) => {
            setV(e.target.value)
            setHi(0)
            setNav(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && open) (e.preventDefault(), setNav(true), setHi((h) => (h + 1) % suggestions.length))
            else if (e.key === 'ArrowUp' && open) (e.preventDefault(), setNav(true), setHi((h) => (h - 1 + suggestions.length) % suggestions.length))
            else if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
              // Entrée : la suggestion surlignée si on a tapé quelque chose qui y ressemble, sinon le texte tapé
              const pick = open && (nav || (q && suggestions[hi].startsWith(q))) ? suggestions[hi] : v
              if (!normalizeTag(pick)) return
              e.preventDefault()
              add(pick)
            } else if (e.key === 'Backspace' && !v && card.tags.length) remove(card.tags[card.tags.length - 1])
            else if (e.key === 'Escape') (e.stopPropagation(), (e.target as HTMLInputElement).blur())
          }}
        />
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="tag-suggest" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.12 }}>
            {suggestions.map((s, i) => (
              <button
                key={s}
                className={i === hi ? 'on' : ''}
                style={{ ['--h' as string]: tagHue(s) }}
                onMouseEnter={() => (setHi(i), setNav(true))}
                onMouseDown={(e) => {
                  e.preventDefault()
                  add(s)
                }}
              >
                <i />#{s}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ---------------- Checklist ---------------- */
function Checklist({ card }: { card: Card }) {
  const update = useStore((s) => s.updateCard)
  const set = (checklist: Card['checklist']) => update(card.id, { checklist })
  const done = card.checklist.filter((c) => c.done).length
  return (
    <div className="side-block">
      <h4>
        Checklist tournage
        {card.checklist.length > 0 && (
          <span className="muted" style={{ marginLeft: 'auto', letterSpacing: 0 }}>
            {done}/{card.checklist.length}
          </span>
        )}
      </h4>
      <div>
        <AnimatePresence initial={false}>
          {card.checklist.map((c) => (
            <motion.div
              key={c.id}
              className={`check${c.done ? ' done' : ''}`}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              <button className="box" onClick={() => set(card.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))}>
                {c.done && <Check size={12} strokeWidth={3} />}
              </button>
              <input className="txt" value={c.text} onChange={(e) => set(card.checklist.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)))} />
              <button className="btn ghost sm icon del" onClick={() => set(card.checklist.filter((x) => x.id !== c.id))}>
                <X size={13} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        <button className="btn ghost sm" style={{ marginTop: 4 }} onClick={() => set([...card.checklist, { id: uid(), text: 'Nouvel élément', done: false }])}>
          <Plus size={14} /> Ajouter
        </button>
      </div>
    </div>
  )
}

/* ---------------- Infos TMDB éditables ---------------- */
function MediaFields({ card, media, onChange }: { card: Card; media: MediaInfo; onChange: () => void }) {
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
