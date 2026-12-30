import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import type { Editor } from '@tiptap/react'
import type { SubSection } from '../../types'
import { useStore } from '../../store'
import { useDictation } from '../../dictation'
import { toast } from '../../notify'
import { ConflictBanner } from '../ConflictBanner'
import { TextEditor } from './TextEditor'

/** Sous-bloc d'une section : juste du texte (titre, avis et barre d'outils sont ceux de la section) */
export function SubBlock({
  cardId,
  sectionId,
  item,
  index,
  total,
  onActive,
  onAdd,
}: {
  cardId: string
  sectionId: string
  item: SubSection
  index: number
  total: number
  onActive: (id: string, editor: Editor) => void
  onAdd: () => void
}) {
  const dictating = useDictation((s) => s.active === item.id)
  const set = (patch: Partial<SubSection>) => useStore.getState().updateItem(cardId, sectionId, item.id, patch)
  const drop = () => useStore.getState().setItems(cardId, sectionId, (list) => list.filter((i) => i.id !== item.id))

  const move = (d: -1 | 1) =>
    useStore.getState().setItems(cardId, sectionId, (list) => {
      const from = list.findIndex((i) => i.id === item.id)
      return list.toSpliced(from, 1).toSpliced(from + d, 0, list[from])
    })

  const remove = () => {
    const gone = structuredClone(item)
    drop()
    if (!gone.content) return
    toast('Sous-bloc supprimé', {
      label: 'Annuler',
      run: () => useStore.getState().setItems(cardId, sectionId, (list) => (list.some((i) => i.id === gone.id) ? list : list.toSpliced(index, 0, gone))),
    }, 6000)
  }

  return (
    <motion.div
      id={`sec-${item.id}`}
      className={`sub${dictating ? ' rec' : ''}`}
      layout="position"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      onKeyDownCapture={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault()
          e.stopPropagation()
          onAdd()
        } else if (e.key === 'Backspace' && !item.content && (e.target as HTMLElement).closest('.ProseMirror')) {
          // déjà vide : effacer encore retire le sous-bloc et remonte au texte d'avant
          e.preventDefault()
          e.stopPropagation()
          const all = [...(e.currentTarget.closest('.section')?.querySelectorAll<HTMLElement>('.ProseMirror') ?? [])]
          all[all.indexOf(e.currentTarget.querySelector<HTMLElement>('.ProseMirror')!) - 1]?.focus()
          drop()
        }
      }}
    >
      <ConflictBanner section={item} onResolve={set} />
      <div className="sub-row">
        <TextEditor id={item.id} content={item.content} placeholder="Écris ton point ici…" onChange={(content) => set({ content })} onActive={onActive} />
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
      </div>
    </motion.div>
  )
}
