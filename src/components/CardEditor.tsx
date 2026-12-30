import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, CalendarDays, CopyPlus, Film, Flame, History, ImagePlus, LayoutTemplate, ListChecks, ListOrdered, MonitorPlay, PanelRightClose, PanelRightOpen, PenLine, SlidersHorizontal, Plus, Star, Trash2, Tv, X } from 'lucide-react'
import type { Card, MediaInfo } from '../types'
import { STATUSES, getStatus } from '../templates'
import { useLook, useVisibleTemplates } from '../library'
import { useIsMobile } from '../useMobile'
import { cardProgress, cardWords, formatDuration, useStore } from '../store'
import { formatDate } from '../tmdb'
import { Modal, Ring } from '../ui'
import { burst, toast } from '../notify'
import { SectionBlock } from './SectionBlock'
import { MediaPicker } from './MediaPicker'
import { HistoryDialog } from './HistoryDialog'
import { saveVersion } from '../history'
import { TargetDuration } from './TargetDuration'
import { ExportMenu } from './ExportMenu'
import { Outline } from './editor/Outline'
import { Inserter } from './editor/Inserter'
import { Tags } from './editor/TagsField'
import { Checklist } from './editor/Checklist'
import { Takes } from './editor/Takes'
import { MediaFields } from './editor/MediaFields'
import { AnswersDialog } from './templates/AnswersDialog'
import { SaveAsTemplate } from './templates/SaveAsTemplate'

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
  const [dialog, setDialog] = useState<'answers' | 'template' | null>(null)
  // dernière section ajoutée ici : mise en avant, titre prêt à être tapé
  const [fresh, setFresh] = useState<string | null>(null)
  const [active, setActive] = useState<string | undefined>(card.sections[0]?.id)
  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const cat = useLook(card)
  const visible = useVisibleTemplates()
  // le modèle de la fiche reste dans la liste même masqué ou supprimé
  const choices = visible.some((t) => t.id === card.categoryId) ? visible : [{ id: card.categoryId, ...cat }, ...visible]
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
  // panneau de droite replié : propre à cet appareil (sur téléphone, c'est l'onglet Détails)
  const [sideShut, setSideShut] = useState(() => localStorage.getItem('nextscenar-side') === 'shut')
  const toggleSide = () => {
    localStorage.setItem('nextscenar-side', sideShut ? 'open' : 'shut')
    setSideShut(!sideShut)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pick && !useStore.getState().prompterCardId && !useStore.getState().readerCardId) close()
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

  /** saute à une section, ou à l'une de ses sous-parties (target) */
  const goTo = (id: string, target = id) => {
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
        const sub = target === id ? null : document.getElementById(`sec-${target}`)
        // 60 : la barre d'outils reste affichée en haut du bloc
        if (el && g) g.scrollTop = el.offsetTop - g.offsetTop - 8 + (sub ? sub.offsetTop - 60 : 0)
      })
    } else document.getElementById(`sec-${target}`)?.scrollIntoView({ behavior: 'smooth', block: target === id ? 'start' : 'center' })
    // déjà à la bonne place : pas de défilement, donc pas de fin de défilement
    setTimeout(() => {
      if (jump.current === id) jump.current = null
    }, 1200)
  }

  const insert = (afterId?: string | null) => {
    const id = addSection(card.id, afterId)
    setFresh(id)
    if (mobile) setTab('script')
    requestAnimationFrame(() => {
      const el = document.getElementById(`sec-${id}`)
      if (!el) return
      const title = el.querySelector<HTMLInputElement>('.section-title')
      title?.focus({ preventScroll: true })
      title?.select()
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  const onPicked = (media: MediaInfo) => {
    if (pick?.kind === 'card') {
      updateCard(card.id, { media })
      toast(<>🎬 Infos de <b>{media.title}</b> importées</>)
    } else if (pick?.kind === 'section') {
      const s = card.sections.find((x) => x.id === pick.id)
      updateSection(card.id, pick.id, {
        media,
        title: s && (/^(#|Sortie |Visionnage )\d+$/.test(s.title) || (s.origin?.rank && /\d$/.test(s.title))) ? `${s.title} — ${media.title}` : s?.title })
    }
    setPick(null)
  }

  const del = () => {
    const snapshot = structuredClone(card)
    // dernière fiche : la surveillance du store ne la distingue pas d'une déconnexion, on la garde ici
    if (useStore.getState().cards.length === 1) void saveVersion(snapshot, 'delete')
    useStore.getState().deleteCard(card.id)
    toast(<>Fiche mise à la corbeille</>, { label: 'Annuler', run: () => useStore.getState().importCards([snapshot], false) }, 6000)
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
              <ExportMenu card={card} />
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
              <button className="btn sm" onClick={() => useStore.getState().setReader(card.id)} title="Lire la fiche pendant le tournage">
                <BookOpen size={15} /> <span className="lbl">Lecture</span>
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
              {mobile ? (
                <TitleArea value={card.title} onChange={(title) => updateCard(card.id, { title })} />
              ) : (
                <input className="title-input" value={card.title} onChange={(e) => updateCard(card.id, { title: e.target.value })} />
              )}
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

        <div className={`editor-grid${sideShut && !mobile ? ' side-shut' : ''}`} ref={grid} data-tab={mobile ? tab : undefined}>
          {/* ---------- Plan ---------- */}
          <Outline card={card} active={active} onGo={goTo} onReorder={(a, b) => reorder(card.id, a, b)} onAdd={mobile ? () => insert() : undefined} />

          {/* ---------- Sections ---------- */}
          <div className="sections" ref={scroller}>
            {card.sections.length > 0 && <Inserter first onAdd={() => insert(null)} />}
            <AnimatePresence initial={false}>
              {card.sections.map((s, i) => (
                <SectionBlock
                  key={s.id}
                  cardId={card.id}
                  section={s}
                  index={i}
                  total={card.sections.length}
                  fresh={fresh === s.id}
                  onPickMedia={() => setPick({ kind: 'section', id: s.id })}
                  onMove={(d) => reorder(card.id, i, i + d)}
                  onInsert={() => insert(s.id)}
                />
              ))}
            </AnimatePresence>
            <button className="add-section" onClick={() => insert()}>
              <Plus size={16} /> Ajouter une section
            </button>
          </div>

          {/* ---------- Panneau latéral ---------- */}
          {!mobile && (
            <button className="side-toggle" title={sideShut ? 'Afficher les détails' : 'Replier les détails'} aria-expanded={!sideShut} onClick={toggleSide}>
              {sideShut ? <PanelRightOpen size={16} /> : <PanelRightClose size={16} />}
              <span>Détails</span>
            </button>
          )}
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
                <select className="select grow" value={card.categoryId} aria-label="Modèle" onChange={(e) => {
                    const t = choices.find((c) => c.id === e.target.value)!
                    updateCard(card.id, { categoryId: t.id, look: { label: t.label, emoji: t.emoji, color: t.color } })
                  }}>
                  {choices.map((c) => (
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
              <div className="tpl-links">
                {card.template && (
                  <button className="btn sm" onClick={() => setDialog('answers')}>
                    <ListChecks size={14} /> Modifier les réponses
                  </button>
                )}
                <button className="btn ghost sm" onClick={() => setDialog('template')}>
                  <LayoutTemplate size={14} /> Enregistrer comme modèle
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
            <Takes card={card} />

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
      <AnimatePresence>
        {dialog === 'answers' && card.template && <AnswersDialog key="answers" card={card} onClose={() => setDialog(null)} />}
        {dialog === 'template' && <SaveAsTemplate key="template" card={card} onClose={() => setDialog(null)} />}
      </AnimatePresence>
      <AnimatePresence>{!!history && <HistoryDialog key={history} card={card} onClose={() => setHistory(0)} />}</AnimatePresence>
    </motion.div>
  )
}

/** Téléphone : le titre passe à la ligne au lieu d'être coupé (la zone grandit avec le texte). */
function TitleArea({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      className="title-input title-area"
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
    />
  )
}
