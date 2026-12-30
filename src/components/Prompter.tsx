import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronsLeft,
  ChevronsRight,
  EyeOff,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Maximize,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Rows3,
  Smartphone,
  ThumbsDown,
  ThumbsUp,
  Timer,
  X,
} from 'lucide-react'
import type { Card } from '../types'
import { readableParts } from '../sections'
import { countWords, formatDuration, uid, useStore } from '../store'
import { useIsMobile } from '../useMobile'
import { useWakeLock } from '../wakeLock'
import { toast } from '../notify'
import { HEARTBEAT_MS, deviceId, publishHost, useRemote, type RemoteCmd } from '../remote'
import { dictationSupported, startDictation, stopDictation, useDictation } from '../dictation'
import { indexWords, locate, splitWords, wordTop, type WordSpot } from '../voiceFollow'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
/** écart signé, « +12 s » / « −1:05 » */
const gap = (s: number) => {
  const a = Math.round(Math.abs(s))
  return `${s >= 0 ? '+' : '−'}${a >= 60 ? fmt(a) : `${a} s`}`
}

interface Summary {
  times: number[]
  elapsed: number
  rehearse: boolean
}

export function Prompter({ card }: { card: Card }) {
  useWakeLock()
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
  // répétition chronométrée : pas de défilement, Espace passe à la section suivante
  const [rehearse, setRehearse] = useState(false)
  // le texte suit la voix (reconnaissance vocale) au lieu de défiler à vitesse fixe
  const [voice, setVoice] = useState(false)
  const spots = useRef<WordSpot[]>([])
  const spotWords = useRef<string[]>([])
  // dernier mot du script reconnu
  const wordAt = useRef(-1)
  const [summary, setSummary] = useState<Summary | null>(null)
  // temps passé sur chaque section (secondes)
  const times = useRef<number[]>([])
  // part du texte déjà défilée (0 → 1), pour le temps restant
  const [frac, setFrac] = useState(0)
  // incrémenté à chaque « Recommencer » : la télécommande reçoit aussitôt le chrono remis à zéro
  const [epoch, setEpoch] = useState(0)
  // identifiant de cette ouverture du prompteur, pour la télécommande
  const [session] = useState(() => Math.random().toString(36).slice(2, 10))
  // valeurs courantes pour les minuteries et la télécommande (mises à jour après chaque rendu)
  const curRef = useRef(0)
  const elapsedRef = useRef(0)
  useLayoutEffect(() => {
    curRef.current = current
    elapsedRef.current = elapsed
  })
  const scroller = useRef<HTMLDivElement>(null)
  const pos = useRef(0)
  const started = useRef(false)

  // les pastilles du bas (.dock) passent au-dessus de la barre de commandes, quelle que soit sa hauteur
  const hud = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = hud.current
    if (!el) return
    const root = document.documentElement.style
    const lift = () => root.setProperty('--dock-lift', `${Math.round(el.offsetHeight + parseFloat(getComputedStyle(el).bottom) + 10)}px`)
    lift()
    const ro = new ResizeObserver(lift)
    ro.observe(el)
    window.addEventListener('resize', lift)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', lift)
      root.removeProperty('--dock-lift')
    }
  }, [])

  const { prompterFont: font, prompterSpeed: speed, prompterMirror: mirror, prompterWidth: width } = settings
  // Téléphone : le réglage (partagé avec l'ordinateur) est réduit pour tenir sur un petit écran.
  const mobile = useIsMobile()
  const shown = mobile ? Math.max(20, Math.round(font * 0.55)) : font
  const sections = useMemo(
    () => readableParts(card.sections, withSpoilers),
    [card.sections, withSpoilers],
  )
  const totalWords = sections.reduce((n, s) => n + countWords(s.content), 0)

  /** fin de lecture : bilan (réel / estimé) si on a vraiment lu */
  function finish() {
    setPlaying(false)
    if (elapsedRef.current >= 3) setSummary({ times: [...times.current], elapsed: elapsedRef.current, rehearse: rehearse || voice })
  }
  const finishRef = useRef(finish)
  useLayoutEffect(() => {
    finishRef.current = finish
  })

  // défilement automatique fluide
  useEffect(() => {
    if (!playing || rehearse || voice) return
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
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) return finishRef.current()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, shown, rehearse, voice])

  // mots du script et leur place, pour suivre la voix
  useEffect(() => {
    if (!scroller.current) return
    spots.current = indexWords(scroller.current)
    spotWords.current = spots.current.map((s) => s.word)
  }, [sections])

  // suit la voix : le texte glisse jusqu'au dernier mot reconnu, et s'arrête quand on se tait
  useEffect(() => {
    if (!voice || !playing) return
    const el = scroller.current
    if (!el) return
    let target: number | null = null
    let raf = 0
    const glide = () => {
      if (target !== null) {
        const d = target - el.scrollTop
        if (Math.abs(d) > 1) el.scrollTop += d * 0.12
        pos.current = el.scrollTop
      }
      raf = requestAnimationFrame(glide)
    }
    raf = requestAnimationFrame(glide)
    startDictation(
      'prompter',
      () => {},
      (recent) => {
        const j = locate(spotWords.current, splitWords(recent), wordAt.current)
        if (j === null || j < wordAt.current - 30) return
        wordAt.current = j
        target = Math.max(0, wordTop(spots.current[j], el) - el.clientHeight * 0.38)
        if (j >= spots.current.length - 1) setTimeout(() => finishRef.current(), 1200)
      },
    )
    // micro refusé ou coupé : la lecture se met en pause
    const off = useDictation.subscribe((s) => s.active !== 'prompter' && setPlaying(false))
    return () => {
      off()
      cancelAnimationFrame(raf)
      stopDictation('prompter')
    }
  }, [voice, playing])

  // chrono, et temps passé sur chaque section
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const dt = (now - last) / 1000
      last = now
      times.current[curRef.current] = (times.current[curRef.current] ?? 0) + dt
      setElapsed((e) => e + dt)
    }, 250)
    return () => clearInterval(timer)
  }, [playing])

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
    setFrac(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight))
  }, [playing])

  useEffect(onScroll, [sections, shown, width, onScroll])

  const toggle = () => {
    if (summary) return
    if (playing) return setPlaying(false)
    // pendant le compte à rebours : on l'annule
    if (count !== null) return setCount(null)
    if (!started.current) {
      started.current = true
      setCount(3)
    } else if (!rehearse && !voice) {
      // reprise après une pause : on remonte de deux lignes et on laisse 3 secondes pour se replacer
      const el = scroller.current
      if (el) {
        const back = Math.max(0, el.scrollTop - shown * 1.6 * 2)
        el.scrollTo({ top: back, behavior: 'smooth' })
        pos.current = back
      }
      setCount(3)
    } else setPlaying(true)
  }

  // compte à rebours 3-2-1
  useEffect(() => {
    if (count === null) return
    const t = setTimeout(() => {
      if (count > 1) return setCount(count - 1)
      setCount(null)
      setPlaying(true)
    }, 750)
    return () => clearTimeout(t)
  }, [count])

  // répétition : Espace (ou un clic) fait d'abord défiler une section trop longue pour l'écran,
  // puis passe à la section suivante ; après la dernière, c'est le bilan
  const advance = () => {
    if (!rehearse || !playing) return toggle()
    const el = scroller.current
    const node = el?.querySelectorAll<HTMLElement>('[data-p]')[current]
    if (el && node) {
      const end = node.offsetTop + node.offsetHeight
      // bas de la zone lisible (sous le fondu du bas)
      const visible = el.scrollTop + el.clientHeight * 0.85
      if (end > visible + 4) {
        const target = Math.min(el.scrollTop + el.clientHeight * 0.5, end - el.clientHeight * 0.85)
        el.scrollTo({ top: target, behavior: 'smooth' })
        pos.current = target
        return
      }
    }
    if (current >= sections.length - 1) finish()
    else jump(current + 1)
  }

  const jump = (i: number) => {
    const el = scroller.current
    const node = el?.querySelectorAll<HTMLElement>('[data-p]')[Math.max(0, Math.min(sections.length - 1, i))]
    if (!el || !node) return
    const target = node.offsetTop - el.clientHeight * 0.38 + 8
    el.scrollTo({ top: target, behavior: playing && !rehearse ? 'auto' : 'smooth' })
    pos.current = target
    // la voix reprend au début de cette section
    const first = spots.current.findIndex((s) => s.section === Math.max(0, Math.min(sections.length - 1, i)))
    wordAt.current = first - 1
  }

  const restart = () => {
    setEpoch((n) => n + 1)
    setPlaying(false)
    started.current = false
    setElapsed(0)
    setSummary(null)
    times.current = []
    scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
    pos.current = 0
    wordAt.current = -1
    setCount(null)
  }

  // prise marquée (bonne ou ratée), avec l'heure pour la retrouver dans les rushes
  const markTake = (good: boolean) => {
    const take = { id: uid(), at: Date.now(), t: Math.round(elapsedRef.current), section: sections[curRef.current]?.title ?? '', good }
    const st = useStore.getState()
    const takes = st.cards.find((c) => c.id === card.id)?.takes ?? []
    st.updateCard(card.id, { takes: [...takes, take] })
    toast(`${good ? '👍 Bonne prise' : '👎 Prise ratée'} notée · ${fmt(take.t)}${take.section ? ` · ${take.section}` : ''}`)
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
      if (summary) {
        if (k === 'Escape' || k === 'Enter') {
          e.preventDefault()
          setSummary(null)
        }
        return
      }
      const keys: Record<string, () => void> = {
        ' ': advance,
        Enter: advance,
        Escape: close,
        ArrowUp: () => setSpeed(speed + 5),
        ArrowDown: () => setSpeed(speed - 5),
        ArrowRight: () => jump(current + 1),
        PageDown: () => jump(current + 1),
        ArrowLeft: () => jump(current - 1),
        PageUp: () => jump(current - 1),
        '+': () => setFont(font + 4),
        '=': () => setFont(font + 4),
        '-': () => setFont(font - 4),
        m: () => updateSettings({ prompterMirror: !mirror }),
        f: fullscreen,
        Home: restart,
        b: () => markTake(true),
        x: () => markTake(false),
      }
      const run = keys[k.length === 1 ? k.toLowerCase() : k] ?? (/^[1-9]$/.test(k) ? () => jump(Number(k) - 1) : null)
      if (!run) return
      e.preventDefault()
      run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // télécommande : l'état est publié pour le téléphone, ses commandes sont exécutées ici
  const remoteOn = useRemote((s) => !!s.write)
  const titles = sections.map((s) => s.title).join('\n')
  useEffect(() => {
    if (!remoteOn) return
    const publish = () =>
      publishHost({ session, title: card.title, sections: titles.split('\n'), current: curRef.current, playing, speed, elapsed: Math.round(elapsedRef.current), rehearse, voice })
    if (document.visibilityState === 'visible') publish()
    // signe de vie régulier : sans nouvelles, le téléphone considère le prompteur fermé
    const beat = setInterval(() => document.visibilityState === 'visible' && publish(), HEARTBEAT_MS)
    // appli mise en arrière-plan (étape par laquelle passe une appli qu'on tue) : le téléphone
    // est prévenu tout de suite ; de retour au premier plan, le prompteur se réannonce
    const onVisibility = () => (document.visibilityState === 'visible' ? publish() : publishHost(null))
    const onHide = () => publishHost(null)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onHide)
    return () => {
      clearInterval(beat)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onHide)
    }
  }, [remoteOn, session, card.title, titles, current, playing, speed, rehearse, voice, epoch])
  useEffect(() => () => publishHost(null), [])

  const actions = useRef<Record<RemoteCmd, () => void> | null>(null)
  useLayoutEffect(() => {
    actions.current = {
      toggle: () => (summary ? setSummary(null) : toggle()),
      next: () => (rehearse && playing ? advance() : jump(current + 1)),
      prev: () => jump(current - 1),
      faster: () => setSpeed(speed + 5),
      slower: () => setSpeed(speed - 5),
      restart,
      close,
      good: () => markTake(true),
      bad: () => markTake(false),
    }
  })
  useEffect(() => {
    // une commande déjà là à l'ouverture n'est pas rejouée
    let handled = useRemote.getState().command?.id
    return useRemote.subscribe((s) => {
      const c = s.command
      if (!c || c.id === handled || c.to !== deviceId || Date.now() - c.at > 30_000) return
      handled = c.id
      actions.current?.[c.cmd]?.()
    })
  }, [])

  // masquer l'interface pendant la lecture
  useEffect(() => {
    if (!playing) return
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
      setIdle(false)
      window.removeEventListener('mousemove', wake)
      window.removeEventListener('touchstart', wake)
    }
  }, [playing])

  const remaining = Math.max(0, (totalWords / settings.wpm) * 60 * (1 - frac))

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
          {rehearse && <span className="p-rehearse">Répétition</span>}
          {voice && <span className="p-rehearse">À la voix</span>}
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
      <div className="prompter-scroll" ref={scroller} onScroll={onScroll} onClick={advance}>
        <div className="prompter-text" style={{ fontSize: shown, width: mobile ? '92%' : `${width}%` }}>
          {sections.map((s, i) => (
            <section key={s.id} data-p={i} className={`p-section${s.spoiler ? ' spoiler' : ''}${s.group ? ' item' : ''}`} style={{ opacity: i === current ? 1 : 0.42 }}>
              {/* les sous-blocs suivent le titre de leur section, sans le répéter */}
              {(!s.group || s.lead) && (
                <h2>
                  {s.spoiler && '⚠️ '}
                  {s.group ?? s.title}
                </h2>
              )}
              {s.media && (
                <div className="p-media">
                  {s.media.poster && <img src={s.media.poster} alt="" />}
                  <span>
                    {s.media.title} {s.media.year && `(${s.media.year})`}
                  </span>
                </div>
              )}
              <div className="p-body" dangerouslySetInnerHTML={{ __html: s.content }} />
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

      <div className="prompter-hud" ref={hud} onClick={(e) => e.stopPropagation()}>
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
        <div className="grp" title="Marquer la prise (pour le montage)">
          <button className="btn ghost icon" title="Bonne prise (B)" onClick={() => markTake(true)}>
            <ThumbsUp size={17} />
          </button>
          <button className="btn ghost icon" title="Prise ratée (X)" onClick={() => markTake(false)}>
            <ThumbsDown size={17} />
          </button>
        </div>
        {!voice && (
        <div className="grp" title="Vitesse (↑ ↓)">
          <button className="btn ghost sm icon" onClick={() => setSpeed(speed - 5)}>
            <Minus size={14} />
          </button>
          <span className="val">⚡ {speed}</span>
          <button className="btn ghost sm icon" onClick={() => setSpeed(speed + 5)}>
            <Plus size={14} />
          </button>
        </div>
        )}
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
          <button
            className={`btn ghost icon${rehearse ? ' primary' : ''}`}
            title="Répétition chronométrée : lis à ton rythme, Espace passe à la section suivante, bilan à la fin"
            onClick={() => {
              restart()
              setVoice(false)
              setRehearse(!rehearse)
              toast(rehearse ? '▶️ Défilement automatique' : '⏱️ Répétition : lis à ton rythme, Espace pour avancer. Le bilan donne ton vrai temps par section')
            }}
          >
            <Timer size={17} />
          </button>
          {dictationSupported() && (
            <button
              className={`btn ghost icon${voice ? ' primary' : ''}`}
              title="Le texte suit ta voix : il avance quand tu parles et attend quand tu t'arrêtes"
              onClick={() => {
                restart()
                setRehearse(false)
                setVoice(!voice)
                toast(voice ? '▶️ Défilement automatique' : '🎙️ À la voix : lance la lecture et parle, le texte te suit. Il faut autoriser le micro')
              }}
            >
              <Mic size={17} />
            </button>
          )}
          <button className="btn ghost icon" title="Plein écran (F)" onClick={fullscreen}>
            <Maximize size={17} />
          </button>
        </div>
      </div>

      <div className="p-help">
        {voice ? 'Espace écoute / pause · le texte suit ta voix' : rehearse ? 'Espace avancer' : 'Espace lecture'}
        {!voice && ' · ↑↓ vitesse'} · ←→ sections
        <br />B bonne prise · X ratée · + − taille · M miroir · F plein écran · Échap quitter
        {remoteOn && (
          <>
            <br />
            <Smartphone size={12} style={{ verticalAlign: -2 }} /> Télécommande : ouvre NextScenar sur ton téléphone
          </>
        )}
      </div>

      <AnimatePresence>
        {summary && (
          <RehearsalSummary
            key="summary"
            summary={summary}
            sections={sections.map((s) => ({ title: s.title, words: countWords(s.content) }))}
            wpm={settings.wpm}
            onWpm={(v) => {
              updateSettings({ wpm: v })
              toast(`🗣️ Débit réglé sur ${v} mots/min : les durées estimées en tiennent compte`)
              setSummary(null)
            }}
            onRestart={restart}
            onClose={() => setSummary(null)}
          />
        )}
      </AnimatePresence>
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

/** Bilan d'une lecture : temps réel par section comparé à l'estimation */
function RehearsalSummary(props: {
  summary: Summary
  sections: { title: string; words: number }[]
  wpm: number
  onWpm: (wpm: number) => void
  onRestart: () => void
  onClose: () => void
}) {
  const { summary, sections, wpm } = props
  const rows = sections.map((s, i) => ({ ...s, est: (s.words / wpm) * 60, real: summary.times[i] ?? 0 }))
  const est = rows.reduce((n, r) => n + r.est, 0)
  const words = rows.filter((r) => r.real > 0).reduce((n, r) => n + r.words, 0)
  const measured = Math.round(Math.max(80, Math.min(300, words / (summary.elapsed / 60))))
  const tone = (d: number, ref: number) => (Math.abs(d) <= Math.max(3, ref * 0.1) ? 'ok' : d > 0 ? 'over' : 'under')
  return (
    <motion.div className="p-summary-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.stopPropagation()}>
      <motion.div className="p-summary" initial={{ y: 20, scale: 0.97 }} animate={{ y: 0, scale: 1 }} role="dialog" aria-label="Bilan de la lecture">
        <h3>{summary.rehearse ? 'Bilan de la répétition' : 'Bilan de la lecture'}</h3>
        <p className="p-summary-total">
          <strong>{fmt(summary.elapsed)}</strong> lus pour <strong>~{fmt(est)}</strong> estimées
          <span className={`p-gap ${tone(summary.elapsed - est, est)}`}>{gap(summary.elapsed - est)}</span>
        </p>
        <table>
          <thead>
            <tr>
              <th>Section</th>
              <th>Estimé</th>
              <th>Réel</th>
              <th>Écart</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.title}</td>
                <td>{fmt(r.est)}</td>
                <td>{r.real ? fmt(r.real) : '—'}</td>
                <td className={r.real ? `p-gap ${tone(r.real - r.est, r.est)}` : ''}>{r.real ? gap(r.real - r.est) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {summary.rehearse && words > 0 && Math.abs(measured - wpm) >= 5 && (
          <p className="p-summary-wpm">
            Ton débit réel : <strong>{measured} mots/min</strong> (réglage actuel : {wpm}).
          </p>
        )}
        <div className="p-summary-actions">
          {summary.rehearse && words > 0 && Math.abs(measured - wpm) >= 5 && (
            <button className="btn primary" onClick={() => props.onWpm(measured)}>
              Utiliser {measured} mots/min
            </button>
          )}
          <button className="btn ghost" onClick={props.onRestart}>
            <RotateCcw size={15} /> Recommencer
          </button>
          <button className="btn ghost" onClick={props.onClose}>
            Fermer
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
