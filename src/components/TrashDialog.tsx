import { useEffect, useState } from 'react'
import { RotateCcw, Trash2, X } from 'lucide-react'
import { cardWords, useStore } from '../store'
import { forgetCards, listDeleted, type Version } from '../history'
import { getCategory } from '../templates'
import { Modal } from '../ui'
import { toast } from '../notify'

/** Fiches supprimées, gardées dans ce navigateur : à restaurer ou à effacer pour de bon */
export default function TrashDialog({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<Version[] | null>(null)
  // effacement définitif : demande un second clic (id de la fiche, ou « all »)
  const [confirm, setConfirm] = useState<string | null>(null)

  useEffect(() => {
    listDeleted(new Set(useStore.getState().cards.map((c) => c.id)))
      .then(setItems)
      .catch(() => setItems([]))
  }, [])

  const drop = (ids: string[]) => setItems((list) => list && list.filter((v) => !ids.includes(v.cardId)))

  const restore = (v: Version) => {
    useStore.getState().importCards([{ ...structuredClone(v.card), updatedAt: Date.now() }], false)
    drop([v.cardId])
    toast(<>↩️ « {v.card.title} » restaurée</>, { label: 'Ouvrir', run: () => (onClose(), useStore.getState().setOpenCard(v.cardId)) }, 6000)
  }

  const erase = async (key: string, ids: string[]) => {
    if (confirm !== key) return setConfirm(key)
    setConfirm(null)
    try {
      await forgetCards(ids)
      drop(ids)
    } catch {
      toast('❌ Impossible de vider la corbeille')
    }
  }

  return (
    <Modal onClose={onClose} width={620}>
      <div className="modal-head">
        <h2>
          <Trash2 size={19} /> Corbeille
        </h2>
        <button className="btn ghost icon" onClick={onClose} aria-label="Fermer">
          <X size={18} />
        </button>
      </div>
      <p className="muted history-note">Fiches supprimées, gardées dans ce navigateur. Se déconnecter vide la corbeille.</p>
      {items === null ? (
        <div className="history-empty">
          <span className="spinner" />
        </div>
      ) : items.length === 0 ? (
        <div className="history-empty muted">La corbeille est vide.</div>
      ) : (
        <>
          <ul className="trash-list">
            {items.map((v) => (
              <li key={v.cardId}>
                <div className="trash-info">
                  <strong>{v.card.title}</strong>
                  <span className="muted">
                    {getCategory(v.card.categoryId).label} · {cardWords(v.card)} mots · supprimée le{' '}
                    {new Date(v.at).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </div>
                <button className="btn sm" onClick={() => restore(v)}>
                  <RotateCcw size={14} /> Restaurer
                </button>
                <button className={`btn ghost sm danger${confirm === v.cardId ? '' : ' icon'}`} title="Effacer définitivement" onClick={() => erase(v.cardId, [v.cardId])}>
                  {confirm === v.cardId ? 'Effacer ?' : <X size={15} />}
                </button>
              </li>
            ))}
          </ul>
          <div className="trash-foot">
            <button className="btn ghost sm danger" onClick={() => erase('all', items.map((v) => v.cardId))}>
              <Trash2 size={14} /> {confirm === 'all' ? 'Tout effacer définitivement ?' : 'Vider la corbeille'}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
