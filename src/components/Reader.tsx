import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, Check, ChevronLeft, ChevronRight, Frown, RotateCcw, SlidersHorizontal, Smile, X } from 'lucide-react'
import type { Card } from '../types'
import { readableParts, type Part } from '../sections'
import { countWords, formatDuration, useStore } from '../store'
import { SIZE, keyPoints, loadPrefs, loadSaid, savePrefs, saveSaid, type ReaderPrefs } from '../reader'
import { useWakeLock } from '../wakeLock'
import { Switch } from '../ui'

/** haut d'une section, sous le titre collant du bloc qui la contient */
const topOf = (el: HTMLElement) => el.offsetTop - 24 - (el.closest('.r-cluster')?.querySelector<HTMLElement>('.r-cluster-title')?.offsetHeight ?? 0)

/** Lecture de la fiche pendant le tournage : rien à éditer, tout pour lire de loin */
export function Reader({ card }: { card: Card }) {
  useWakeLock()
  const wpm = useStore((s) => s.settings.wpm)
  const [prefs, setPrefs] = useState(loadPrefs)
  const [said, setSaid] = useState(() => loadSaid(card.id))
  const [current, setCurrent] = useState(0)
  const [panel, setPanel] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  /** section visée par un saut : le défilement en cours ne doit pas la changer */
  const jump = useRef<number | null>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => savePrefs(prefs), [prefs])
  useEffect(() => saveSaid(card.id, said), [card.id, said])
  const set = (patch: Partial<ReaderPrefs>) => setPrefs((p) => ({ ...p, ...patch }))
  const resize = (d: number) => setPrefs((p) => ({ ...p, size: Math.min(SIZE.max, Math.max(SIZE.min, p.size + d)) }))

  const sections = useMemo(
    () => readableParts(card.sections, prefs.spoilers),
    [card.sections, prefs.spoilers],
  )
  const last = sections.length - 1
  const cur = Math.max(0, Math.min(current, last))
  const left = sections.filter((s) => !said.includes(s.id)).reduce((n, s) => n + countWords(s.content), 0)
  const saidCount = sections.filter((s) => said.includes(s.id)).length

  const go = useCallback(
    (i: number) => {
      const to = Math.max(0, Math.min(i, last))
      setCurrent(to)
      const box = scroller.current
      if (!box) return
      if (prefs.single) return void (box.scrollTop = 0)
      const el = box.querySelector<HTMLElement>(`[data-r="${to}"]`)
      if (!el) return
      jump.current = to
      box.scrollTo({ top: topOf(el), behavior: 'smooth' })
    },
    [last, prefs.single],
  )

  // lecture continue : la section courante suit le défilement
  useEffect(() => {
    const box = scroller.current
    if (!box || prefs.single) return
    let idle: ReturnType<typeof setTimeout> | undefined
    const compute = () => {
      if (jump.current !== null) return
      const line = box.scrollTop + Math.min(box.clientHeight * 0.3, 200)
      let at = 0
      box.querySelectorAll<HTMLElement>('[data-r]').forEach((el, i) => el.offsetTop <= line && (at = i))
      setCurrent(at)
    }
    const onScroll = () => {
      compute()
      clearTimeout(idle)
      idle = setTimeout(() => (jump.current = null), 140)
    }
    // geste de l'utilisateur : il reprend la main tout de suite
    const release = () => (jump.current = null)
    box.addEventListener('scroll', onScroll, { passive: true })
    box.addEventListener('wheel', release, { passive: true })
    box.addEventListener('touchstart', release, { passive: true })
    return () => {
      clearTimeout(idle)
      jump.current = null
      box.removeEventListener('scroll', onScroll)
      box.removeEventListener('wheel', release)
      box.removeEventListener('touchstart', release)
    }
  }, [prefs.single])

  // changer la taille ou le contenu affiché ne fait pas perdre la section en cours
  const curRef = useRef(cur)
  useEffect(() => {
    curRef.current = cur
  })
  useEffect(() => {
    const box = scroller.current
    if (!box) return
    if (prefs.single) return void (box.scrollTop = 0)
    const el = box.querySelector<HTMLElement>(`[data-r="${curRef.current}"]`)
    if (el) box.scrollTop = curRef.current === 0 ? 0 : topOf(el)
  }, [prefs.size, prefs.spacing, prefs.single, prefs.titles, prefs.points])

  const toggleSaid = useCallback(
    (s: Part, i: number) => {
      const was = said.includes(s.id)
      setSaid(was ? said.filter((x) => x !== s.id) : [...said, s.id])
      if (!was && i < last) go(i + 1)
    },
    [said, last, go],
  )

  const close = () => useStore.getState().setReader(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') {
        // seulement la lecture (ou son panneau), pas la fiche derrière
        e.preventDefault()
        e.stopPropagation()
        if (panel) setPanel(false)
        else close()
        return
      }
      if ((e.target as HTMLElement).closest?.('input')) return
      const run: Record<string, () => void> = {
        ArrowRight: () => go(cur + 1),
        ArrowLeft: () => go(cur - 1),
        Enter: () => sections[cur] && toggleSaid(sections[cur], cur),
        '+': () => resize(2),
        '=': () => resize(2),
        '-': () => resize(-2),
        t: () => set({ titles: !prefs.titles }),
        r: () => set({ points: !prefs.points }),
      }
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (key === 'Enter' && (e.target as HTMLElement).closest?.('button')) return
      if (!run[key]) return
      e.preventDefault()
      e.stopPropagation()
      run[key]()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [go, cur, panel, sections, toggleSaid, prefs.titles, prefs.points])

  // une section et ses sous-blocs forment un seul ensemble, sous le même titre
  const clusters: { id: string; parts: Part[]; grouped: boolean }[] = []
  for (const s of prefs.single ? sections.slice(cur, cur + 1) : sections) {
    const last = clusters.at(-1)
    if (s.groupId && last?.id === s.groupId) {
      last.parts.push(s)
      last.grouped = true
    } else clusters.push({ id: s.groupId ?? s.id, parts: [s], grouped: !!s.groupId && !prefs.single })
  }
  const renderPart = (s: Part, inCluster: boolean) => {
    const i = sections.indexOf(s)
    return <ReaderSection key={s.id} section={s} index={i} prefs={prefs} inCluster={inCluster} active={i === cur} said={said.includes(s.id)} onSaid={() => toggleSaid(s, i)} />
  }
  const keepFocus = (e: React.MouseEvent) => e.preventDefault() // un clic ne prend pas le clavier

  return (
    <motion.div
      className={`reader ${prefs.paper} sp-${prefs.spacing}${prefs.single ? ' single' : ''}`}
      role="dialog"
      aria-label={`Lecture : ${card.title}`}
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.22 }}
    >
      <header className="reader-top">
        <strong>{card.title}</strong>
        <span className="reader-left">
          {saidCount}/{sections.length} dites · reste ≈ {formatDuration(left, wpm)}
        </span>
        {saidCount > 0 && (
          <button className="reader-btn" title="Tout remettre à dire" onMouseDown={keepFocus} onClick={() => (setSaid([]), go(0))}>
            <RotateCcw size={17} />
          </button>
        )}
        <button className="reader-btn" title="Fermer la lecture (Échap)" onMouseDown={keepFocus} onClick={close}>
          <X size={20} />
        </button>
      </header>
      <nav className="reader-steps" aria-label="Sections">
        {sections.map((s, i) => (
          <button
            key={s.id}
            title={s.title}
            aria-label={`Aller à ${s.title || `la section ${i + 1}`}`}
            className={`${i === cur ? 'cur' : ''}${said.includes(s.id) ? ' said' : ''}`}
            onMouseDown={keepFocus}
            onClick={() => go(i)}
          />
        ))}
      </nav>

      <div
        className="reader-scroll"
        ref={scroller}
        onTouchStart={(e) => (swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={(e) => {
          const from = swipe.current
          swipe.current = null
          if (!from || !prefs.single) return
          const dx = e.changedTouches[0].clientX - from.x
          const dy = e.changedTouches[0].clientY - from.y
          if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) go(cur + (dx < 0 ? 1 : -1))
        }}
      >
        <div className="reader-text" style={{ fontSize: prefs.size }}>
          {sections.length === 0 && (
            <p className="reader-empty">
              <BookOpen size={28} /> Rien à lire pour l’instant : écris du texte dans une section.
            </p>
          )}
          {clusters.map(({ id, parts, grouped }) => {
            if (!grouped) return renderPart(parts[0], false)
            const owner = card.sections.find((s) => s.id === id)
            return (
              <div key={id} className="r-cluster">
                {prefs.titles && owner && (
                  <h2 className="r-cluster-title">
                    {owner.title || 'Sans titre'}
                    {owner.spoiler && <em>Spoiler</em>}
                  </h2>
                )}
                {parts.filter((s) => !s.group).map((s) => renderPart(s, true))}
                <div className="r-items">{parts.filter((s) => s.group).map((s) => renderPart(s, true))}</div>
              </div>
            )
          })}
        </div>
      </div>

      <footer className="reader-bar">
        <div className="reader-group">
          <button className="reader-btn" title="Texte plus petit (−)" disabled={prefs.size <= SIZE.min} onMouseDown={keepFocus} onClick={() => resize(-2)}>
            <span style={{ fontSize: 14 }}>A</span>
          </button>
          <span className="reader-size">{prefs.size}</span>
          <button className="reader-btn" title="Texte plus grand (+)" disabled={prefs.size >= SIZE.max} onMouseDown={keepFocus} onClick={() => resize(2)}>
            <span style={{ fontSize: 22 }}>A</span>
          </button>
        </div>
        <div className="reader-group">
          <button className="reader-btn" title="Section précédente (←)" disabled={cur === 0} onMouseDown={keepFocus} onClick={() => go(cur - 1)}>
            <ChevronLeft size={22} />
          </button>
          <span className="reader-size">
            {sections.length ? cur + 1 : 0}/{sections.length}
          </span>
          <button className="reader-btn" title="Section suivante (→)" disabled={cur >= last} onMouseDown={keepFocus} onClick={() => go(cur + 1)}>
            <ChevronRight size={22} />
          </button>
        </div>
        <button className={`reader-btn wide${panel ? ' on' : ''}`} title="Options d’affichage" aria-expanded={panel} onMouseDown={keepFocus} onClick={() => setPanel(!panel)}>
          <SlidersHorizontal size={17} /> <span>Affichage</span>
        </button>
      </footer>

      <AnimatePresence>
        {panel && (
          <>
            <div className="reader-away" onClick={() => setPanel(false)} />
            <motion.div
              className="reader-panel"
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            >
              <Choice
                label="Lecture"
                value={prefs.single}
                options={[
                  [false, 'Tout à la suite'],
                  [true, 'Une par une'],
                ]}
                onChange={(single) => set({ single })}
              />
              <Choice
                label="Interligne"
                value={prefs.spacing}
                options={[
                  ['tight', 'Serré'],
                  ['normal', 'Normal'],
                  ['wide', 'Aéré'],
                ]}
                onChange={(spacing) => set({ spacing })}
              />
              <Choice
                label="Fond"
                value={prefs.paper}
                options={[
                  ['black', 'Noir'],
                  ['grey', 'Gris'],
                  ['paper', 'Papier'],
                ]}
                onChange={(paper) => set({ paper })}
              />
              <Toggle label="Titres des sections" on={prefs.titles} onChange={(titles) => set({ titles })} />
              <Toggle label="Repères seulement" hint="Surligné, gras, sous-titres et listes" on={prefs.points} onChange={(points) => set({ points })} />
              <Toggle label="Sections spoiler" on={prefs.spoilers} onChange={(spoilers) => set({ spoilers })} />
              <Toggle label="Avis positif / négatif" on={prefs.tones} onChange={(tones) => set({ tones })} />
              <p className="reader-keys">← → section · Entrée : c’est dit · + − taille · T titres · R repères</p>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

function ReaderSection({ section: s, index, prefs, inCluster, active, said, onSaid }: { section: Part; index: number; prefs: ReaderPrefs; inCluster: boolean; active: boolean; said: boolean; onSaid: () => void }) {
  const tone = prefs.tones ? s.tone : undefined
  const empty = countWords(s.content) === 0
  // le titre d'un sous-bloc est un repère à lui seul
  const title = s.group ? prefs.titles || prefs.points || empty : prefs.titles && !inCluster
  // déjà indiqué par le titre du bloc quand il est affiché
  const spoiler = s.spoiler && !(inCluster && prefs.titles)
  return (
    <section data-r={index} className={`r-section${said ? ' said' : ''}${active ? ' cur' : ''}${tone ? ` tone-${tone}` : ''}${s.group ? ' item' : ''}`}>
      {/* une par une : le bloc parent n'est pas à l'écran, on le rappelle */}
      {s.group && prefs.titles && !inCluster && (
        <p className="r-group">
          {s.group} <span>{s.rank}</span>
        </p>
      )}
      {(title || spoiler) && (
        <h2>
          {title && (s.title || 'Sans titre')}
          {tone === 'positive' && <Smile size="1.1em" />}
          {tone === 'negative' && <Frown size="1.1em" />}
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
      {empty ? null : prefs.points ? <Points html={s.content} /> : <div className="r-body" dangerouslySetInnerHTML={{ __html: s.content }} />}
      <button className="r-said" aria-pressed={said} onMouseDown={(e) => e.preventDefault()} onClick={onSaid}>
        <i>
          <Check size={14} strokeWidth={3} />
        </i>
        {said ? 'Dite' : 'C’est dit'}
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

function Choice<T extends string | boolean>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="reader-row">
      <span>{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={text} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="reader-row">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <Switch on={on} onChange={onChange} />
    </label>
  )
}
