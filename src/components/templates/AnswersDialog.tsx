import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import type { Card } from '../../types'
import { useStore } from '../../store'
import { toast } from '../../notify'
import { adjustCard, missingAnswers } from '../../variables'
import { Modal } from '../../ui'
import { Questions } from './Questions'
import { showMissing } from './showMissing'

/** Change les réponses d'une fiche (top 5 → top 10), en montrant d'abord ce que ça donne */
export function AnswersDialog({ card, onClose }: { card: Card; onClose: () => void }) {
  const { source, values: before } = card.template!
  const [values, setValues] = useState(before)
  const [drop, setDrop] = useState(false)
  const [tried, setTried] = useState(false)
  const missing = missingAnswers(source, values).map((v) => v.id)
  const a = useMemo(() => adjustCard(card, values, drop), [card, values, drop])
  const same = JSON.stringify(values) === JSON.stringify(before)
  const added = new Set(a.added.map((s) => s.id))
  const written = new Set(a.written.map((s) => s.id))
  const names = (list: Card['sections']) => list.map((s) => s.title || 'Sans titre').join(', ')

  const apply = () => {
    if (missing.length) {
      setTried(true)
      return showMissing(missing[0])
    }
    const undo = { sections: card.sections, title: card.title, template: card.template }
    useStore.getState().setAnswers(card.id, values, drop)
    onClose()
    toast('Fiche mise à jour', { label: 'Annuler', run: () => useStore.getState().updateCard(card.id, undo) }, 6000)
  }

  return (
    <Modal onClose={onClose} width={860}>
      <div className="modal-head">
        <h2>Modifier les réponses</h2>
        <button className="btn ghost icon" aria-label="Fermer" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <p className="modal-sub">Les blocs s’ajoutent ou se retirent, tes textes restent.</p>
      <div className="modal-body">
        <div className="nc">
          <div className="nc-form">
            <Questions vars={source.vars} values={values} missing={tried ? missing : []} onChange={setValues} />
            {a.written.length > 0 && (
              <div className="aj-warn" role="group" aria-label="Blocs en trop déjà écrits">
                <p>
                  <b>{names(a.written)}</b> : {a.written.length > 1 ? 'ces blocs sont en trop, mais tu y as écrit.' : 'ce bloc est en trop, mais tu y as écrit.'}
                </p>
                <div className="segmented">
                  <button className={drop ? '' : 'on'} aria-pressed={!drop} onClick={() => setDrop(false)}>
                    Garder
                  </button>
                  <button className={drop ? 'on' : ''} aria-pressed={drop} onClick={() => setDrop(true)}>
                    Retirer
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="nc-side">
            <h4>
              Résultat{' '}
              <span>
                {a.sections.length} bloc{a.sections.length > 1 ? 's' : ''}
              </span>
            </h4>
            {a.title !== card.title && <b className="aj-title">{a.title}</b>}
            <ul className="aj-list">
              {a.sections.map((s) => (
                <li key={added.has(s.id) ? `${s.origin?.block}#${s.origin?.rank}` : s.id} className={added.has(s.id) ? 'new' : ''}>
                  <span>{s.title || 'Sans titre'}</span>
                  {added.has(s.id) && <em>Ajouté</em>}
                  {written.has(s.id) && <em>Gardé</em>}
                </li>
              ))}
            </ul>
            {a.removed.length > 0 && <p className="hint">Retirés, car vides : {names(a.removed)}</p>}
            {drop && a.written.length > 0 && <p className="hint">Retirés avec leur texte : {names(a.written)}</p>}
          </div>
        </div>
        <div className="nc-foot">
          <button className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button className="btn primary" disabled={same} onClick={apply}>
            Appliquer
          </button>
        </div>
      </div>
    </Modal>
  )
}
