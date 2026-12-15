import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronsLeft,
  ChevronsRight,
  EyeOff,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Maximize,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Rows3,
  X,
} from 'lucide-react'
import type { Card } from '../types'
import { countWords, formatDuration, useStore } from '../store'
import { useIsMobile } from '../useMobile'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function Prompter({ card }: { card: Card }) {
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const close = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    useStore.getState().setPrompter(null)
  }

  const [playing, setPlaying] = useState(false)
  const [count, setCount] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [idle, setIdle] = useState(false)
  const [current, setCurrent] = useState(0)
  const [progress, setProgress] = useState<number[]>([])
  const [withSpoilers, setWithSpoilers] = useState(true)
  const [mirrorV, setMirrorV] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const pos = useRef(0)
  const started = useRef(false)

  const { prompterFont: font, prompterSpeed: speed, prompterMirror: mirror, prompterWidth: width } = settings
  // Téléphone : le réglage (partagé avec l'ordinateur) est réduit pour tenir sur un petit écran.
  const mobile = useIsMobile()
  const shown = mobile ? Math.max(20, Math.round(font * 0.55)) : font
  const sections = useMemo(
    () => card.sections.filter((s) => (withSpoilers || !s.spoiler) && (countWords(s.content) > 0 || s.media)),
    [card.sections, withSpoilers],
  )
  const totalWords = sections.reduce((n, s) => n + countWords(s.content), 0)

  // défilement automatique fluide
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const el = scroller.current!
    pos.current = el.scrollTop
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      // vitesse proportionnelle à la taille du texte → même rythme de lecture
      pos.current += dt * speed * (shown / 40) * 1.1
      el.scrollTop = pos.current
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) setPlaying(false)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const timer = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(timer)
    }
  }, [playing, speed, shown])

  // section courante + progression par section (ligne de lecture à 38 %)
  const onScroll = useCallback(() => {
    const el = scroller.current
    if (!el) return
    if (!playing) pos.current = el.scrollTop
    const guide = el.getBoundingClientRect().top + el.clientHeight * 0.38
    const nodes = [...el.querySelectorAll<HTMLElement>('[data-p]')]
    let cur = 0
    const prog = nodes.map((n, i) => {
      const r = n.getBoundingClientRect()
      if (r.top <= guide) cur = i
      return Math.max(0, Math.min(1, (guide - r.top) / Math.max(1, r.height)))
    })
    setCurrent(cur)
    setProgress(prog)
  }, [playing])

  useEffect(onScroll, [sections, shown, width, onScroll])

  const toggle = () => {
    if (playing) return setPlaying(false)
    if (!started.current) {
      started.current = true
      setCount(3)
    } else setPlaying(true)
  }

  // compte à rebours 3-2-1
  useEffect(() => {
    if (count === null) return
    if (count === 0) {
      setCount(null)
      setPlaying(true)
      return
    }
    const t = setTimeout(() => setCount(count - 1), 750)
    return () => clearTimeout(t)
  }, [count])

  const jump = (i: number) => {
    const el = scroller.current
    const node = el?.querySelectorAll<HTMLElement>('[data-p]')[Math.max(0, Math.min(sections.length - 1, i))]
    if (!el || !node) return
    const target = node.offsetTop - el.clientHeight * 0.38 + 8
    el.scrollTo({ top: target, behavior: playing ? 'auto' : 'smooth' })
    pos.current = target
  }

  const restart = () => {
    setPlaying(false)
    started.current = false
    setElapsed(0)
    scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
    pos.current = 0
  }

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen().catch(() => {})
  }

  const setSpeed = (v: number) => updateSettings({ prompterSpeed: Math.max(5, Math.min(200, v)) })
  const setFont = (v: number) => updateSettings({ prompterFont: Math.max(24, Math.min(160, v)) })

  // raccourcis clavier (compatibles télécommande / pédale qui envoient des flèches ou PageUp/Down)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key
      if (k === ' ' || k === 'Enter') (e.preventDefault(), toggle())
      else if (k === 'Escape') close()
      else if (k === 'ArrowUp') (e.preventDefault(), setSpeed(speed + 5))
      else if (k === 'ArrowDown') (e.preventDefault(), setSpeed(speed - 5))
      else if (k === 'ArrowRight' || k === 'PageDown') (e.preventDefault(), jump(current + 1))
      else if (k === 'ArrowLeft' || k === 'PageUp') (e.preventDefault(), jump(current - 1))
      else if (k === '+' || k === '=') setFont(font + 4)
      else if (k === '-') setFont(font - 4)
      else if (k.toLowerCase() === 'm') updateSettings({ prompterMirror: !mirror })
      else if (k.toLowerCase() === 'f') fullscreen()
      else if (k === 'Home') restart()
      else if (/^[1-9]$/.test(k)) jump(Number(k) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // masquer l'interface pendant la lecture
  useEffect(() => {
    if (!playing) return setIdle(false)
    let t = setTimeout(() => setIdle(true), 1800)
    const wake = () => {
      setIdle(false)
      clearTimeout(t)
      t = setTimeout(() => setIdle(true), 1800)
    }
    window.addEventListener('mousemove', wake)
    window.addEventListener('touchstart', wake)
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousemove', wake)
      window.removeEventListener('touchstart', wake)
    }
  }, [playing])

  const remaining = Math.max(0, (totalWords / settings.wpm) * 60 * (1 - (scroller.current ? scroller.current.scrollTop / Math.max(1, scroller.current.scrollHeight - scroller.current.clientHeight) : 0)))

  return (
    <motion.div
      className={`prompter${mirror ? ' mirror' : ''}${mirrorV ? ' mirror-v' : ''}${idle ? ' idle' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      <div className="prompter-top">
        <div className="p-timer">
          {fmt(elapsed)}
          <small>/ ~{formatDuration(totalWords, settings.wpm)} · reste ~{fmt(remaining)}</small>
        </div>
        <div className="p-progress">
          {sections.map((s, i) => (
            <button key={s.id} className={i === current ? 'cur' : ''} onClick={() => jump(i)} title={s.title}>
              <span>{s.title}</span>
              <i>
                <b style={{ width: `${(progress[i] ?? 0) * 100}%` }} />
              </i>
            </button>
          ))}
        </div>
        <button className="btn ghost icon" onClick={close} title="Quitter (Échap)">
          <X size={18} />
        </button>
      </div>

      <div className="prompter-fade top" />
      <div className="prompter-guide" style={{ height: shown * 1.6, marginTop: -shown * 0.3 }} />
      <div className="prompter-scroll" ref={scroller} onScroll={onScroll} onClick={toggle}>
        <div className="prompter-text" style={{ fontSize: shown, width: mobile ? '92%' : `${width}%` }}>
          {sections.map((s, i) => (
            <section key={s.id} data-p={i} className={`p-section${s.spoiler ? ' spoiler' : ''}`} style={{ opacity: i === current ? 1 : 0.42 }}>
              <h2>
                {s.spoiler && '⚠️ '}
                {s.title}
              </h2>
              {s.media && (
                <div className="p-media">
                  {s.media.poster && <img src={s.media.poster} alt="" />}
                  <span>
                    {s.media.title} {s.media.year && `(${s.media.year})`}
                  </span>
                </div>
              )}
              <div dangerouslySetInnerHTML={{ __html: s.content }} />
            </section>
          ))}
          {sections.length === 0 ? (
            <div className="p-end">Aucun texte à lire : écris d’abord tes sections ✍️</div>
          ) : (
            <div className="p-end">— FIN — Coupez ! 🎬</div>
          )}
        </div>
      </div>
      <div className="prompter-fade bottom" />

      <div className="prompter-hud" onClick={(e) => e.stopPropagation()}>
        <div className="grp">
          <button className="btn ghost icon" title="Recommencer (Début)" onClick={restart}>
            <RotateCcw size={17} />
          </button>
          <button className="btn ghost icon" title="Section précédente (←)" onClick={() => jump(current - 1)}>
            <ChevronsLeft size={18} />
          </button>
          <button className="play-btn" onClick={toggle} title="Lecture / pause (Espace)">
            {playing ? <Pause size={22} fill="#fff" /> : <Play size={22} fill="#fff" />}
          </button>
          <button className="btn ghost icon" title="Section suivante (→)" onClick={() => jump(current + 1)}>
            <ChevronsRight size={18} />
          </button>
        </div>
        <div className="grp" title="Vitesse (↑ ↓)">
          <button className="btn ghost sm icon" onClick={() => setSpeed(speed - 5)}>
            <Minus size={14} />
          </button>
          <span className="val">⚡ {speed}</span>
          <button className="btn ghost sm icon" onClick={() => setSpeed(speed + 5)}>
            <Plus size={14} />
          </button>
        </div>
        <div className="grp" title="Taille du texte (+ −)">
          <button className="btn ghost sm icon" onClick={() => setFont(font - 4)}>
            <Minus size={14} />
          </button>
          <span className="val">Aa {font}</span>
          <button className="btn ghost sm icon" onClick={() => setFont(font + 4)}>
            <Plus size={14} />
          </button>
        </div>
        <div className="grp p-width" title="Largeur du texte">
          <Rows3 size={15} className="muted" />
          <input type="range" min={40} max={95} value={width} onChange={(e) => updateSettings({ prompterWidth: Number(e.target.value) })} style={{ width: 80 }} />
        </div>
        <div className="grp">
          <button className={`btn ghost icon${mirror ? ' primary' : ''}`} title="Miroir horizontal (M) — pour vitre de prompteur" onClick={() => updateSettings({ prompterMirror: !mirror })}>
            <FlipHorizontal2 size={17} />
          </button>
          <button className={`btn ghost icon${mirrorV ? ' primary' : ''}`} title="Miroir vertical" onClick={() => setMirrorV(!mirrorV)}>
            <FlipVertical2 size={17} />
          </button>
          <button className="btn ghost icon" title={withSpoilers ? 'Masquer les sections spoiler' : 'Afficher les sections spoiler'} onClick={() => setWithSpoilers(!withSpoilers)}>
            {withSpoilers ? <Eye size={17} /> : <EyeOff size={17} />}
          </button>
          <button className="btn ghost icon" title="Plein écran (F)" onClick={fullscreen}>
            <Maximize size={17} />
          </button>
        </div>
      </div>

      <div className="p-help">
        Espace lecture · ↑↓ vitesse · ←→ sections
        <br />+ − taille · M miroir · F plein écran · Échap quitter
      </div>

      <AnimatePresence>
        {count !== null && count > 0 && (
          <motion.div className="countdown" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.span key={count} initial={{ scale: 1.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
              {count}
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
