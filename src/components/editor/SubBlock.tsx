import { useState } from 'react'
import { ChevronDown, ChevronRight, ChevronUp, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import type { SubSection } from '../../types'
import { countWords, useStore } from '../../store'
import { toast } from '../../notify'
import { ConflictBanner } from '../ConflictBanner'
import { TextEditor } from './TextEditor'
import { TonePick } from './TonePick'

/** Sous-bloc d'une section : un titre, un texte et un avis */
export function SubBlock({ cardId, sectionId, item, index, total }: { cardId: string; sectionId: string; item: SubSection; index: number; total: number }) {
  const [shut, setShut] = useState(false)
  const set = (patch: Partial<SubSection>) => useStore.getState().updateItem(cardId, sectionId, item.id, patch)
  const words = countWords(item.content)

  const move = (d: -1 | 1) =>
    useStore.getState().setItems(cardId, sectionId, (list) => {
      const from = list.findIndex((i) => i.id === item.id)
      return list.toSpliced(from, 1).toSpliced(from + d, 0, list[from])
    })

  const remove = () => {
    const gone = structuredClone(item)
    useStore.getState().setItems(cardId, sectionId, (list) => list.filter((i) => i.id !== item.id))
    toast(<>Sous-bloc « {gone.title || 'Sans titre'} » supprimé</>, {
      label: 'Annuler',
      run: () => useStore.getState().setItems(cardId, sectionId, (list) => (list.some((i) => i.id === gone.id) ? list : list.toSpliced(index, 0, gone))),
    }, 6000)
  }

  return (
    <motion.div
      id={`sec-${item.id}`}
      className={`sub${shut ? ' shut' : ''}${item.tone ? ` tone-${item.tone}` : ''}`}
      layout="position"
      initial={{ opacity: 0, y: -10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
    >
      <div className="sub-head">
        <button className="btn ghost sm icon" title={shut ? 'Déplier' : 'Replier'} aria-expanded={!shut} onClick={() => setShut(!shut)}>
          {shut ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
        </button>
        <input
          className="sub-title"
          value={item.title}
          placeholder="Titre du sous-bloc"
          onChange={(e) => set({ title: e.target.value })}
          onKeyDown={(e) => {
            // Entrée : on passe au texte
            if (e.key !== 'Enter' || shut) return
            e.preventDefault()
            e.currentTarget.closest('.sub')?.querySelector<HTMLElement>('.ProseMirror')?.focus()
          }}
        />
        {shut && words > 0 && <span className="sub-words">{words} mots</span>}
        <div className="section-tools">
          <button className="btn ghost sm icon" title="Monter le sous-bloc" disabled={index === 0} onClick={() => move(-1)}>
            <ChevronUp size={14} />
          </button>
          <button className="btn ghost sm icon" title="Descendre le sous-bloc" disabled={index === total - 1} onClick={() => move(1)}>
            <ChevronDown size={14} />
          </button>
          <button className="btn ghost sm icon danger" title="Supprimer le sous-bloc" onClick={remove}>
            <Trash2 size={13} />
          </button>
        </div>
        <TonePick tone={item.tone} onChange={(tone) => set({ tone })} left />
      </div>
      <div className="sub-body">
        <ConflictBanner section={item} onResolve={set} />
        <TextEditor id={item.id} content={item.content} placeholder="Développe ce point…" onChange={(content) => set({ content })} />
      </div>
    </motion.div>
  )
}
