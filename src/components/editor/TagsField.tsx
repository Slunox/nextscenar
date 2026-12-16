import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import type { Card } from '../../types'
import { useStore } from '../../store'
import { normalizeTag, tagHue, useAllTags } from '../../tagUtils'

/* ---------------- Tags ---------------- */
export function Tags({ card }: { card: Card }) {
  const update = useStore((s) => s.updateCard)
  const all = useAllTags()
  const [v, setV] = useState('')
  const [focus, setFocus] = useState(false)
  const [hi, setHi] = useState(0)
  const [nav, setNav] = useState(false)
  const q = normalizeTag(v)
  // tags déjà utilisés ailleurs : ceux qui commencent par la saisie d'abord
  const suggestions = all
    .map((x) => x.tag)
    .filter((x) => !card.tags.includes(x) && (!q || x.includes(q)))
    .sort((a, b) => Number(b.startsWith(q)) - Number(a.startsWith(q)))
    .slice(0, 6)
  const open = focus && suggestions.length > 0

  const add = (raw = v) => {
    const tag = normalizeTag(raw)
    if (tag && !card.tags.includes(tag)) update(card.id, { tags: [...card.tags, tag] })
    setV('')
    setHi(0)
    setNav(false)
  }
  const remove = (tag: string) => update(card.id, { tags: card.tags.filter((x) => x !== tag) })

  return (
    <div className="tags-field">
      <div className="tags">
        <AnimatePresence>
          {card.tags.map((tag) => (
            <motion.span
              key={tag}
              layout
              className="tag"
              style={{ ['--h' as string]: tagHue(tag) }}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
            >
              #{tag}
              <button onClick={() => remove(tag)} title="Retirer">
                <X size={12} />
              </button>
            </motion.span>
          ))}
        </AnimatePresence>
        <input
          className="tag-input"
          placeholder="+ tag"
          value={v}
          onFocus={() => setFocus(true)}
          onBlur={() => {
            setFocus(false)
            if (q) add()
          }}
          onChange={(e) => {
            setV(e.target.value)
            setHi(0)
            setNav(false)
          }}
          onKeyDown={(e) => {
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && open) {
              e.preventDefault()
              setNav(true)
              const step = e.key === 'ArrowDown' ? 1 : -1
              setHi((h) => (h + step + suggestions.length) % suggestions.length)
            } else if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
              // Entrée : la suggestion surlignée si on a tapé quelque chose qui y ressemble, sinon le texte tapé
              const pick = open && (nav || (q && suggestions[hi].startsWith(q))) ? suggestions[hi] : v
              if (!normalizeTag(pick)) return
              e.preventDefault()
              add(pick)
            } else if (e.key === 'Backspace' && !v && card.tags.length) remove(card.tags[card.tags.length - 1])
            else if (e.key === 'Escape') {
              e.stopPropagation()
              e.currentTarget.blur()
            }
          }}
        />
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="tag-suggest" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.12 }}>
            {suggestions.map((s, i) => (
              <button
                key={s}
                className={i === hi ? 'on' : ''}
                style={{ ['--h' as string]: tagHue(s) }}
                onMouseEnter={() => (setHi(i), setNav(true))}
                onMouseDown={(e) => {
                  e.preventDefault()
                  add(s)
                }}
              >
                <i />#{s}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
