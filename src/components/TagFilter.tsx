import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Hash, X } from 'lucide-react'
import { tagHue, useAllTags, useTagFilter } from '../tagUtils'

/** Bouton « Tags » de la barre de filtres : liste des tags utilisés, un clic pour filtrer */
export function TagFilter() {
  const tags = useAllTags()
  const tag = useTagFilter((s) => s.tag)
  const setTag = useTagFilter((s) => s.setTag)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  // tag filtré qui n'existe plus (supprimé de toutes les fiches) : on retire le filtre
  useEffect(() => {
    if (tag && !tags.some((t) => t.tag === tag)) setTag(null)
  }, [tag, tags, setTag])

  if (!tags.length) return null
  const list = tags.filter((t) => t.tag.includes(q.trim().toLowerCase().replace(/^#/, '')))

  return (
    <div className="tag-filter" ref={ref}>
      {tag ? (
        <span className="chip on tag-active" style={{ ['--h' as string]: tagHue(tag) }}>
          <button onClick={() => setOpen((o) => !o)}>#{tag}</button>
          <button className="x" title="Retirer le filtre" onClick={() => setTag(null)}>
            <X size={13} />
          </button>
        </span>
      ) : (
        <button className="chip" onClick={() => setOpen((o) => !o)}>
          <Hash size={13} /> Tags
        </button>
      )}
      <AnimatePresence>
        {open && (
          <motion.div
            className="tag-menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
          >
            {tags.length > 8 && <input className="input" autoFocus placeholder="Chercher un tag…" value={q} onChange={(e) => setQ(e.target.value)} />}
            <div className="tag-menu-list">
              {list.map(({ tag: t, n }) => (
                <button
                  key={t}
                  className={`tag-menu-item${t === tag ? ' on' : ''}`}
                  style={{ ['--h' as string]: tagHue(t) }}
                  onClick={() => {
                    setTag(t === tag ? null : t)
                    setOpen(false)
                  }}
                >
                  <i />#{t}
                  <span>{n}</span>
                </button>
              ))}
              {!list.length && <div className="hint" style={{ padding: 8 }}>Aucun tag</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
