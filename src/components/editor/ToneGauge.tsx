import { Frown, Smile } from 'lucide-react'
import { motion } from 'motion/react'
import type { Section } from '../../types'
import { toneBalance } from '../../tone'

/** Balance positif / négatif de la fiche, en bas du plan */
export function ToneGauge({ sections }: { sections: Section[] }) {
  const b = toneBalance(sections)
  if (b.share === null)
    return (
      <div className="tone-gauge empty">
        <Smile size={14} /> Marque tes sections en positif ou négatif pour voir la balance.
      </div>
    )
  const pct = Math.round(b.share * 100)
  const spring = { type: 'spring', stiffness: 170, damping: 22 } as const
  return (
    <div className="tone-gauge" title="Calculée sur le temps de parole des sections marquées">
      <div className="tone-head">
        <span>Avis</span>
        <b>{b.label}</b>
      </div>
      <div className="tone-bar" role="img" aria-label={`${pct} % positif, ${100 - pct} % négatif`}>
        <motion.i className="pos" initial={false} animate={{ flexGrow: b.share }} transition={spring} />
        <motion.i className="neg" initial={false} animate={{ flexGrow: 1 - b.share }} transition={spring} />
      </div>
      <div className="tone-legend">
        <span className="pos">
          <Smile size={14} /> {pct} %
        </span>
        {b.neutral > 0 && (
          <span>
            {b.neutral} neutre{b.neutral > 1 ? 's' : ''}
          </span>
        )}
        <span className="neg">
          {100 - pct} % <Frown size={14} />
        </span>
      </div>
    </div>
  )
}
