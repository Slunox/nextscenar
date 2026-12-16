import { useState } from 'react'
import { GitMerge } from 'lucide-react'
import type { Section } from '../types'
import { useStore } from '../store'

/**
 * Section écrite en parallèle sur deux appareils : on montre l'autre version
 * et on laisse choisir (rien n'est perdu tant qu'on n'a pas choisi).
 */
export function ConflictBanner({ cardId, section }: { cardId: string; section: Section }) {
  const update = useStore((s) => s.updateSection)
  const [open, setOpen] = useState(false)
  const c = section.conflict
  if (!c) return null
  const when = new Date(c.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
  const resolve = (content: string) => update(cardId, section.id, { content, conflict: undefined })

  return (
    <div className="conflict">
      <div className="conflict-head">
        <GitMerge size={15} />
        <span>
          <strong>Deux versions de cette section.</strong> Elle a aussi été modifiée sur un autre appareil (synchro du {when}).
        </span>
        <button className="btn ghost sm" onClick={() => setOpen((o) => !o)}>
          {open ? 'Masquer' : 'Voir l’autre version'}
        </button>
      </div>
      {open && <div className="conflict-other" dangerouslySetInnerHTML={{ __html: c.content || '<p><em>(vide)</em></p>' }} />}
      <div className="conflict-actions">
        <button className="btn sm" onClick={() => resolve(section.content)}>
          Garder celle-ci
        </button>
        <button className="btn sm" onClick={() => resolve(c.content)}>
          Garder l’autre
        </button>
        <button className="btn primary sm" onClick={() => resolve(section.content + c.content)}>
          Garder les deux (à la suite)
        </button>
      </div>
    </div>
  )
}
