import { create } from 'zustand'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'

interface Toast {
  id: number
  text: ReactNode
  action?: { label: string; run: () => void }
}

const useToasts = create<{ list: Toast[] }>(() => ({ list: [] }))
let n = 0

export function toast(text: ReactNode, action?: Toast['action'], ms = 3200) {
  const id = ++n
  useToasts.setState((s) => ({ list: [...s.list, { id, text, action }] }))
  setTimeout(() => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) })), ms)
}

export function Toasts() {
  const list = useToasts((s) => s.list)
  return (
    <div className="toasts">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div
            key={t.id}
            className="toast"
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          >
            {t.text}
            {t.action && (
              <button
                className="btn sm"
                onClick={() => {
                  t.action!.run()
                  useToasts.setState((s) => ({ list: s.list.filter((x) => x.id !== t.id) }))
                }}
              >
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

/** Petite explosion de confettis à une position écran. */
export function burst(x: number, y: number, colors = ['#7c5cff', '#ff4f8b', '#ffb547', '#3fd0c9', '#4ade80']) {
  const host = document.createElement('div')
  host.className = 'burst'
  host.style.left = `${x}px`
  host.style.top = `${y}px`
  for (let i = 0; i < 34; i++) {
    const p = document.createElement('i')
    const a = (Math.PI * 2 * i) / 34 + Math.random() * 0.4
    const d = 60 + Math.random() * 110
    p.style.background = colors[i % colors.length]
    p.style.setProperty('--x', `${Math.cos(a) * d}px`)
    p.style.setProperty('--y', `${Math.sin(a) * d - 40}px`)
    p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`)
    p.style.animationDelay = `${Math.random() * 80}ms`
    if (i % 3 === 0) p.style.borderRadius = '50%'
    host.appendChild(p)
  }
  document.body.appendChild(host)
  setTimeout(() => host.remove(), 1300)
}

export function Ring({ value, size = 22, color = '#4ade80' }: { value: number; size?: number; color?: string }) {
  const r = (size - 4) / 2
  const c = 2 * Math.PI * r
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="2.5" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  )
}

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button type="button" className={`switch${on ? ' on' : ''}`} onClick={() => onChange(!on)} aria-pressed={on} />
}

export function Modal({ children, onClose, width }: { children: ReactNode; onClose: () => void; width?: number }) {
  // Échap ferme la fenêtre du dessus, sans fermer aussi ce qu'il y a derrière (la fiche ouverte…)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const scrims = document.querySelectorAll('.scrim')
      if (scrims[scrims.length - 1] !== ref.current) return
      e.preventDefault()
      e.stopPropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  const ref = useRef<HTMLDivElement>(null)
  return (
    <motion.div
      ref={ref}
      className="scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        className="modal"
        style={width ? { width: `min(${width}px, 100%)` } : undefined}
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      >
        {children}
      </motion.div>
    </motion.div>
  )
}
