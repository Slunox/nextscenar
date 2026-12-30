import { Frown, Smile } from 'lucide-react'
import { motion } from 'motion/react'
import type { Section } from '../../types'
import { toneBalance } from '../../tone'

/** Balance positif / négatif de la fiche, en bas du plan */
export function ToneGauge({ sections }: { sections: Section[] }) {
  const { positive, negative, neutral, score } = toneBalance(sections)
  if (!positive && !negative)
    return (
      <div className="tone-gauge empty">
        <Smile size={14} /> Marque tes sections en positif ou négatif pour voir la balance.
      </div>
    )
  const spring = { type: 'spring', stiffness: 170, damping: 22 } as const
  return (
    <div className="tone-gauge" title="+1 par section positive, −1 par section négative">
      <div className="tone-head">
        <span>Avis</span>
        <b className={score > 0 ? 'tone-pos' : score < 0 ? 'tone-neg' : undefined}>{score > 0 ? `+${score}` : score < 0 ? `−${-score}` : '0'}</b>
      </div>
      <div className="tone-bar" role="img" aria-label={`${positive} positif, ${negative} négatif`}>
        <motion.i className="pos" initial={false} animate={{ flexGrow: positive }} transition={spring} />
        <motion.i className="neg" initial={false} animate={{ flexGrow: negative }} transition={spring} />
      </div>
      <div className="tone-legend">
        <span className="pos">
          <Smile size={14} /> {positive}
        </span>
        {neutral > 0 && (
          <span>
            {neutral} neutre{neutral > 1 ? 's' : ''}
          </span>
        )}
        <span className="neg">
          {negative} <Frown size={14} />
        </span>
      </div>
    </div>
  )
}
