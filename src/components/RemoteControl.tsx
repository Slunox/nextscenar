import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronsLeft, ChevronsRight, Minus, Pause, Play, Plus, RotateCcw, Smartphone, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { leftover, liveHost, publishHost, sendCommand, useRemote, type RemoteCmd, type RemoteHost } from '../remote'
import { useStore } from '../store'
import { useWakeLock } from '../wakeLock'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** chrono du prompteur distant, qui continue d'avancer entre deux nouvelles */
function useClock(h: RemoteHost) {
  // instant du dernier battement (null = pas encore) : le chrono part du dernier état connu
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    if (!h.playing) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [h.playing])
  return h.elapsed + (h.playing && now ? Math.max(0, (now - h.at) / 1000) : 0)
}

/**
 * Sur un autre appareil connecté au même compte (le téléphone) : quand le prompteur est ouvert
 * ailleurs, une pastille propose de le piloter.
 */
export function RemoteControl() {
  const raw = useRemote((s) => s.host)
  const busy = useStore((s) => !!s.prompterCardId)
  const [open, setOpen] = useState(false)
  // pastille fermée à la main pour ce prompteur-là
  const [dismissed, setDismissed] = useState<string | null>(null)
  // revérifie régulièrement : un prompteur qui ne donne plus de nouvelles disparaît
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 5_000)
    return () => clearInterval(t)
  }, [])
  // prompteur de cet appareil resté affiché ailleurs (appli tuée) : on l'efface pour les autres
  useEffect(() => {
    if (!busy && leftover(raw)) publishHost(null)
  }, [raw, busy])
  const host = liveHost(raw)
  const shown = host && !busy
  const key = host ? `${host.host}:${host.session ?? ''}` : ''

  return (
    <AnimatePresence>
      {shown && !open && (
        dismissed !== key && (
          <motion.div key="pill" className="remote-pill" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}>
            <button className="remote-pill-open" onClick={() => setOpen(true)}>
              <Smartphone size={16} /> Télécommande du prompteur
            </button>
            <button className="remote-pill-close" onClick={() => setDismissed(key)} aria-label="Masquer la télécommande" title="Masquer">
              <X size={15} />
            </button>
          </motion.div>
        )
      )}
      {shown && open && <Pad key="pad" host={host} onClose={() => setOpen(false)} />}
    </AnimatePresence>
  )
}

function Pad({ host, onClose }: { host: RemoteHost; onClose: () => void }) {
  useWakeLock()
  const elapsed = useClock(host)
  const cmd = (c: RemoteCmd) => () => {
    navigator.vibrate?.(15)
    sendCommand(c)
  }
  // confirmation visible d'une prise marquée
  const [marked, setMarked] = useState<'good' | 'bad' | null>(null)
  useEffect(() => {
    if (!marked) return
    const t = setTimeout(() => setMarked(null), 1600)
    return () => clearTimeout(t)
  }, [marked])
  const take = (c: 'good' | 'bad') => () => {
    cmd(c)()
    setMarked(c)
  }
  return (
    <motion.div className="remote" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} role="dialog" aria-label="Télécommande du prompteur">
      <div className="remote-head">
        <div>
          <small>Prompteur · {host.voice ? 'à la voix' : host.rehearse ? 'répétition' : 'défilement'}</small>
          <strong>{host.title}</strong>
        </div>
        <button className="btn ghost icon" onClick={onClose} aria-label="Fermer la télécommande">
          <X size={20} />
        </button>
      </div>

      <div className="remote-time">{fmt(elapsed)}</div>
      <div className="remote-section">
        <span>
          Section {host.current + 1} / {host.sections.length}
        </span>
        <strong>{host.sections[host.current] ?? '—'}</strong>
      </div>

      <div className="remote-main">
        <button className="remote-btn" onClick={cmd('prev')} aria-label="Section précédente">
          <ChevronsLeft size={30} />
        </button>
        <button className="remote-play" onClick={cmd('toggle')} aria-label={host.playing ? 'Pause' : 'Lecture'}>
          {host.playing ? <Pause size={42} fill="#fff" /> : <Play size={42} fill="#fff" />}
        </button>
        <button className="remote-btn" onClick={cmd('next')} aria-label="Section suivante">
          <ChevronsRight size={30} />
        </button>
      </div>

      <div className="remote-takes">
        <button className={`remote-take good${marked === 'good' ? ' on' : ''}`} onClick={take('good')}>
          <ThumbsUp size={18} /> {marked === 'good' ? 'Notée !' : 'Bonne prise'}
        </button>
        <button className={`remote-take bad${marked === 'bad' ? ' on' : ''}`} onClick={take('bad')}>
          <ThumbsDown size={18} /> {marked === 'bad' ? 'Notée !' : 'Ratée'}
        </button>
      </div>

      {!host.rehearse && !host.voice && (
        <div className="remote-speed">
          <button className="remote-btn sm" onClick={cmd('slower')} aria-label="Plus lent">
            <Minus size={20} />
          </button>
          <span>⚡ {host.speed}</span>
          <button className="remote-btn sm" onClick={cmd('faster')} aria-label="Plus rapide">
            <Plus size={20} />
          </button>
        </div>
      )}

      <div className="remote-foot">
        <button className="btn ghost" onClick={cmd('restart')}>
          <RotateCcw size={15} /> Recommencer
        </button>
        <button className="btn ghost" onClick={cmd('close')}>
          <X size={15} /> Fermer le prompteur
        </button>
      </div>
    </motion.div>
  )
}
