import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useToasts } from './notify'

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
            <button className="toast-close" onClick={() => useToasts.setState((s) => ({ list: s.list.filter((x) => x.id !== t.id) }))} aria-label="Fermer le message" title="Fermer">
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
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

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" className={`switch${on ? ' on' : ''}`} onClick={() => onChange(!on)} aria-pressed={on} aria-label={label} />
}

/** `side` : panneau sur le bord droit (en bas sur téléphone) ; `top` : au-dessus d'un éditeur plein écran */
export function Modal({ children, onClose, width, side, top }: { children: ReactNode; onClose: () => void; width?: number; side?: boolean; top?: boolean }) {
  // Échap ferme la fenêtre du dessus, sans fermer aussi ce qu'il y a derrière (la fiche ouverte…)
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })
  // une fenêtre en train de disparaître ne retient plus Échap
  const present = useIsPresent()
  useEffect(() => {
    if (!present) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // l'éditeur de modèle s'ouvre par-dessus la bibliothèque et gère lui-même Échap
      const layers = document.querySelectorAll('.scrim, .tpl-editor')
      if (layers[layers.length - 1] !== ref.current) return
      e.preventDefault()
      e.stopPropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [present])
  const ref = useRef<HTMLDivElement>(null)
  return (
    <motion.div
      ref={ref}
      className={`scrim${side ? ' drawer' : ''}${top ? ' top' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        className="modal"
        style={width ? { width: `min(${width}px, 100%)` } : undefined}
        initial={side ? { opacity: 0, x: 60 } : { opacity: 0, y: 30, scale: 0.96 }}
        animate={side ? { opacity: 1, x: 0 } : { opacity: 1, y: 0, scale: 1 }}
        exit={side ? { opacity: 0, x: 40 } : { opacity: 0, y: 20, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      >
        {children}
      </motion.div>
    </motion.div>
  )
}
