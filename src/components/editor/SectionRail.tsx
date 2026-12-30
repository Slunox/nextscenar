import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Frown, Meh, Smile } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { Section } from '../../types'
import { TONES } from '../../tone'

const toneIcon = (t: Section['tone']) => (t === 'positive' ? <Smile size={16} /> : t === 'negative' ? <Frown size={16} /> : <Meh size={16} />)

/** Sous le numéro de la section : marquage spoiler et avis (positif / neutre / négatif) */
export function SectionRail({ section, index, onChange }: { section: Section; index: number; onChange: (patch: Partial<Section>) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const label = TONES.find((t) => t.id === section.tone)?.label ?? 'Neutre'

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
    <div className="section-rail">
      <span className="section-num">{String(index + 1).padStart(2, '0')}</span>
      <button
        className={`rail-btn spoil${section.spoiler ? ' on' : ''}`}
        title={section.spoiler ? 'Retirer le marquage spoiler' : 'Marquer comme spoiler'}
        aria-pressed={!!section.spoiler}
        onClick={() => onChange({ spoiler: !section.spoiler })}
      >
        {section.spoiler ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
      <div className="tone-pick" ref={box}>
        <button className={`rail-btn tone-${section.tone ?? 'neutral'}`} title={`Avis : ${label}`} aria-expanded={open} onClick={() => setOpen(!open)}>
          <motion.span key={section.tone ?? 'neutral'} initial={{ scale: 0.3, rotate: -50 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 16 }}>
            {toneIcon(section.tone)}
          </motion.span>
        </button>
        <AnimatePresence>
          {open && (
            <motion.div
              className="tone-menu"
              role="group"
              aria-label="Avis de la section"
              initial={{ opacity: 0, scale: 0.7, x: -10 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.8, x: -8 }}
              transition={{ type: 'spring', stiffness: 480, damping: 28 }}
            >
              {TONES.map((t) => (
                <button
                  key={t.label}
                  className={`tone-${t.id ?? 'neutral'}${section.tone === t.id ? ' on' : ''}`}
                  aria-pressed={section.tone === t.id}
                  onClick={() => {
                    onChange({ tone: t.id })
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
    </div>
  )
}
