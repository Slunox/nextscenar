import { useState } from 'react'
import { X } from 'lucide-react'
import type { Card } from '../../types'
import { addTemplate } from '../../addTemplate'
import { templateFromCard } from '../../cardTemplate'
import { cardLook } from '../../library'
import { Modal, Switch } from '../../ui'

/** « Enregistrer comme modèle » : un nom, et le choix de garder les textes */
export function SaveAsTemplate({ card, onClose }: { card: Card; onClose: () => void }) {
  const [name, setName] = useState('')
  const [keep, setKeep] = useState(false)
  return (
    <Modal onClose={onClose} width={480}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onClose()
          addTemplate(templateFromCard(card, name, cardLook(card), keep))
        }}
      >
        <div className="modal-head">
          <h2>Enregistrer comme modèle</h2>
          <button type="button" className="btn ghost icon" aria-label="Fermer" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <p className="modal-sub">Blocs, checklist et tags de « {card.title} » serviront de départ. La fiche ne change pas.</p>
        <div className="modal-body">
          <label className="field">
            <span className="label">Nom du modèle</span>
            <input className="input" autoFocus maxLength={60} placeholder="Ex. Le duel" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="vp-switch">
            <div className="grow">
              <b>Garder les textes écrits</b>
              <span className="hint">Sinon, seuls les titres et les consignes sont repris</span>
            </div>
            <Switch label="Garder les textes écrits" on={keep} onChange={setKeep} />
          </div>
          <div className="nc-foot">
            <button type="button" className="btn ghost" onClick={onClose}>
              Annuler
            </button>
            <button className="btn primary" disabled={!name.trim()}>
              Créer le modèle
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
