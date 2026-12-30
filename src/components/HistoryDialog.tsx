import { useEffect, useState } from 'react'
import { History, RotateCcw, X } from 'lucide-react'
import type { Card } from '../types'
import { cardWords, useStore } from '../store'
import { listVersions, saveVersion, type Version } from '../history'
import { Modal } from '../ui'
import { toast } from '../notify'

const REASON: Record<Version['reason'], string> = {
  auto: 'Pendant l’écriture',
  restore: 'Avant une restauration',
  delete: 'Avant suppression',
}

function ago(at: number) {
  const m = Math.round((Date.now() - at) / 60000)
  if (m < 1) return 'à l’instant'
  if (m < 60) return `il y a ${m} min`
  const h = Math.round(m / 60)
  if (h < 24) return `il y a ${h} h`
  return new Date(at).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
}

/** Versions précédentes d'une fiche, avec aperçu et restauration */
export function HistoryDialog({ card, onClose }: { card: Card; onClose: () => void }) {
  const [versions, setVersions] = useState<Version[] | null>(null)
  const [sel, setSel] = useState<Version | null>(null)

  useEffect(() => {
    listVersions(card.id)
      .then((v) => {
        setVersions(v)
        setSel(v[0] ?? null)
      })
      .catch(() => setVersions([]))
  }, [card.id])

  const restore = async (v: Version) => {
    await saveVersion(card, 'restore')
    const { id: _id, createdAt: _c, ...rest } = v.card
    void _id
    void _c
    useStore.getState().updateCard(card.id, structuredClone(rest))
    toast(<>↩️ Version du {new Date(v.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} restaurée</>)
    onClose()
  }

  return (
    <Modal onClose={onClose} width={860}>
      <div className="modal-head">
        <h2>
          <History size={19} /> Historique
        </h2>
        <button className="btn ghost sm icon" onClick={onClose} title="Fermer">
          <X size={17} />
        </button>
      </div>
      <p className="muted history-note">Versions gardées dans ce navigateur pendant que tu écris (toutes les 10 min au plus, 40 max).</p>
      {versions === null ? (
        <div className="history-empty">
          <span className="spinner" />
        </div>
      ) : versions.length === 0 ? (
        <div className="history-empty muted">Pas encore de version précédente : elles apparaîtront au fil de tes modifications.</div>
      ) : (
        <div className="history">
          <ul className="history-list">
            {versions.map((v) => (
              <li key={v.id}>
                <button className={`history-item${sel?.id === v.id ? ' on' : ''}`} onClick={() => setSel(v)}>
                  <strong>{ago(v.at)}</strong>
                  <span className="muted">
                    {REASON[v.reason]} · {cardWords(v.card)} mots
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {sel && (
            <div className="history-preview">
              <div className="history-preview-head">
                <div>
                  <strong>{sel.card.title}</strong>
                  <span className="muted">{new Date(sel.at).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })}</span>
                </div>
                <button className="btn primary sm" onClick={() => restore(sel)}>
                  <RotateCcw size={14} /> Restaurer
                </button>
              </div>
              <div className="history-body">
                {sel.card.sections.map((s) => (
                  <section key={s.id}>
                    <h4>{s.title}</h4>
                    <div dangerouslySetInnerHTML={{ __html: s.content || '<p class="muted"><em>(vide)</em></p>' }} />
                    {s.items?.map((i) => (
                      <div key={i.id} className="history-sub">
                        <h5>{i.title}</h5>
                        <div dangerouslySetInnerHTML={{ __html: i.content }} />
                      </div>
                    ))}
                  </section>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
