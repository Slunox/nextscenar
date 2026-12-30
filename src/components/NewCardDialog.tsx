import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import type { MediaInfo, StatusId, Template } from '../types'
import { useVisibleTemplates } from '../library'
import { useStore } from '../store'
import { blockName } from '../variables'
import { Modal } from '../ui'
import { MediaPicker } from './MediaPicker'

export function NewCardDialog({
  status,
  onClose,
  onOpenSettings,
}: {
  status: StatusId
  onClose: () => void
  onOpenSettings: () => void
}) {
  const createCard = useStore((s) => s.createCard)
  const updateCard = useStore((s) => s.updateCard)
  const setOpen = useStore((s) => s.setOpenCard)
  const [cat, setCat] = useState<Template | null>(null)
  const templates = useVisibleTemplates()
  const [title, setTitle] = useState('')

  const create = (media?: MediaInfo) => {
    if (!cat) return
    const id = createCard(cat.id, media, title.trim() || undefined)
    if (status !== 'idea') updateCard(id, { status })
    onClose()
    setTimeout(() => setOpen(id), 120)
  }

  return (
    <Modal onClose={onClose} width={cat ? 820 : 780}>
      <div className="modal-head">
        {cat && (
          <button className="btn ghost sm icon" style={{ marginLeft: 0 }} onClick={() => setCat(null)}>
            <ArrowLeft size={16} />
          </button>
        )}
        <h2>{cat ? `${cat.emoji} ${cat.label}` : 'Nouvelle fiche'}</h2>
        <button className="btn ghost icon" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <p className="modal-sub">
        {cat ? cat.description : 'Choisis un format : la fiche est préremplie avec les sections du template.'}
      </p>
      <div className="modal-body">
        <AnimatePresence mode="wait" initial={false}>
          {!cat ? (
            <motion.div key="cats" className="cat-grid" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              {templates.map((c, i) => (
                <motion.button
                  key={c.id}
                  className="cat-tile"
                  style={{ ['--c' as string]: c.color }}
                  onClick={() => setCat(c)}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.035 }}
                >
                  <span className="emo">{c.emoji}</span>
                  <b>{c.label}</b>
                  <small>{c.description}</small>
                  <div className="secs">
                    {c.blocks.slice(0, 5).map((s, j) => (
                      <span key={j}>{blockName(s.title, c.vars)}</span>
                    ))}
                    {c.blocks.length > 5 && <span>+{c.blocks.length - 5}</span>}
                  </div>
                </motion.button>
              ))}
            </motion.div>
          ) : (
            <motion.div key="details" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <div className="field">
                <label>Titre de la vidéo</label>
                <div className="row">
                  <input
                    className="input grow"
                    autoFocus={!cat.needsMedia}
                    placeholder={cat.needsMedia ? 'Optionnel : repris du film / de la série choisi(e)' : `Ex. ${cat.label} de la semaine`}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !cat.needsMedia && create()}
                  />
                  <button className={`btn ${cat.needsMedia ? '' : 'primary'}`} onClick={() => create()}>
                    {cat.needsMedia ? 'Créer sans TMDB' : 'Créer la fiche'} <ArrowRight size={15} />
                  </button>
                </div>
              </div>
              {cat.needsMedia ? (
                <>
                  <div className="label" style={{ marginBottom: 8 }}>
                    Film ou série
                  </div>
                  <MediaPicker onPick={(m) => create(m)} onOpenSettings={onOpenSettings} />
                </>
              ) : (
                <p className="hint">
                  Astuce : chaque entrée du template ({cat.blocks.filter((s) => s.withMedia).length || 'aucune'}) pourra être liée à un
                  film ou une série depuis l’éditeur.
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  )
}
