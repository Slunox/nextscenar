import { useEffect, useRef, useState } from 'react'
import { Frown, Meh, Smile } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { Tone } from '../../types'
import { TONES } from '../../tone'

const toneIcon = (t?: Tone) => (t === 'positive' ? <Smile size={16} /> : t === 'negative' ? <Frown size={16} /> : <Meh size={16} />)

/** Bouton d'avis : ouvre le choix positif / neutre / négatif (vers la gauche avec « left ») */
export function TonePick({ tone, onChange, left }: { tone?: Tone; onChange: (t: Tone | undefined) => void; left?: boolean }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const label = TONES.find((t) => t.id === tone)?.label ?? 'Neutre'

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    // Échap ferme le choix, pas la fiche
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <div className={`tone-pick${left ? ' left' : ''}`} ref={box}>
      <button className={`rail-btn tone-${tone ?? 'neutral'}`} title={`Avis : ${label}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <motion.span key={tone ?? 'neutral'} initial={{ scale: 0.3, rotate: -50 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 16 }}>
          {toneIcon(tone)}
        </motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="tone-menu"
            role="group"
            aria-label="Avis"
            initial={{ opacity: 0, scale: 0.7, x: left ? 10 : -10 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.8, x: left ? 8 : -8 }}
            transition={{ type: 'spring', stiffness: 480, damping: 28 }}
          >
            {TONES.map((t) => (
              <button
                key={t.label}
                className={`tone-${t.id ?? 'neutral'}${tone === t.id ? ' on' : ''}`}
                aria-pressed={tone === t.id}
                onClick={() => {
                  onChange(t.id)
                  setOpen(false)
                }}
              >
                {toneIcon(t.id)} {t.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
