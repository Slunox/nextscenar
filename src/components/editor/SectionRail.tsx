import { Eye, EyeOff } from 'lucide-react'
import type { Section } from '../../types'
import { TonePick } from './TonePick'

/** Sous le numéro de la section : marquage spoiler et avis (positif / neutre / négatif) */
export function SectionRail({ section, index, onChange }: { section: Pick<Section, 'spoiler' | 'tone'>; index: number; onChange: (patch: Pick<Partial<Section>, 'spoiler' | 'tone'>) => void }) {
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
      <TonePick tone={section.tone} onChange={(tone) => onChange({ tone })} />
    </div>
  )
}
