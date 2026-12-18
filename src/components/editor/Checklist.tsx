import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Plus, X } from 'lucide-react'
import type { Card } from '../../types'
import { uid, useStore } from '../../store'
import { DictateButton, DictationLive } from '../Dictate'

/* ---------------- Checklist ---------------- */
export function Checklist({ card }: { card: Card }) {
  const update = useStore((s) => s.updateCard)
  const set = (checklist: Card['checklist']) => update(card.id, { checklist })
  const done = card.checklist.filter((c) => c.done).length
  // élément tout juste ajouté : son texte est sélectionné, prêt à être remplacé
  const [fresh, setFresh] = useState<string | null>(null)
  const add = () => {
    const id = uid()
    set([...card.checklist, { id, text: 'Nouvel élément', done: false }])
    setFresh(id)
  }
  return (
    <div className="side-block">
      <h4>
        Checklist tournage
        {card.checklist.length > 0 && (
          <span className="muted" style={{ marginLeft: 'auto', letterSpacing: 0 }}>
            {done}/{card.checklist.length}
          </span>
        )}
      </h4>
      <div>
        <AnimatePresence initial={false}>
          {card.checklist.map((c) => (
            <motion.div
              key={c.id}
              className={`check${c.done ? ' done' : ''}`}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              <button className="box" onClick={() => set(card.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))}>
                {c.done && <Check size={12} strokeWidth={3} />}
              </button>
              <input
                className="txt"
                value={c.text}
                ref={(el) => {
                  if (el && c.id === fresh) {
                    el.focus()
                    el.select()
                    setFresh(null)
                  }
                }}
                onChange={(e) => set(card.checklist.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)))}
                onKeyDown={(e) => {
                  // Entrée : élément suivant
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    add()
                  }
                }}
                aria-label="Élément de la checklist"
              />
              <button className="btn ghost sm icon del" onClick={() => set(card.checklist.filter((x) => x.id !== c.id))}>
                <X size={13} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        <div className="row" style={{ marginTop: 4, gap: 4 }}>
          <button className="btn ghost sm" onClick={add}>
            <Plus size={14} /> Ajouter
          </button>
          <DictateButton
            id={`checklist-${card.id}`}
            title="Dicter des éléments : un par phrase"
            onEntry={(text) => {
              const now = useStore.getState().cards.find((c) => c.id === card.id)?.checklist ?? []
              set([...now, { id: uid(), text: text[0].toLocaleUpperCase('fr') + text.slice(1), done: false }])
            }}
          />
        </div>
        <DictationLive id={`checklist-${card.id}`} hint="Dis un élément par phrase, « à la ligne » entre deux" />
      </div>
    </div>
  )
}
