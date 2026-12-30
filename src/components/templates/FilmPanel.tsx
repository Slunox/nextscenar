import { Film, Trash2, X } from 'lucide-react'
import type { Template } from '../../types'
import { FILM, varUses } from '../../variables'
import { Modal } from '../../ui'

/** « Film de la fiche » : ce qu'il fait, où il sert, et comment le retirer du modèle */
export function FilmPanel({ template, onRemove, onClose }: { template: Template; onRemove: () => void; onClose: () => void }) {
  const uses = varUses(template, FILM)
  return (
    <Modal side onClose={onClose}>
      <div className="vp" style={{ ['--k' as string]: '#ff8a3d' }}>
        <div className="modal-head">
          <span className="tv-ico">
            <Film size={16} />
          </span>
          <h2>Film de la fiche</h2>
          <button className="btn ghost icon" aria-label="Fermer" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="vp-body">
          <p>Le film ou la série dont parle la vidéo. Il est demandé à la création de la fiche, qui prend son affiche et ses infos ; son nom s’écrit partout où tu mets cette variable.</p>
          <p className="hint">Pour l’insérer, tape / dans un titre ou un texte.</p>
          {uses.length > 0 && (
            <>
              <span className="label">Utilisé ici</span>
              <ul className="vp-uses">
                {uses.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="vp-foot">
          <button className="btn ghost danger" onClick={onRemove}>
            <Trash2 size={15} /> Retirer du modèle
          </button>
          <span className="grow" />
          <button className="btn primary" onClick={onClose}>
            OK
          </button>
        </div>
      </div>
    </Modal>
  )
}
