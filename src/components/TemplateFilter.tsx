import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import type { Card } from '../types'
import { lookOf, useTemplates } from '../library'
import { useStore } from '../store'
import { fold } from '../search'
import { fitChips } from '../fitChips'
import { useDismiss } from '../useDismiss'

interface Filter {
  id: string
  label: string
  emoji: string
  color: string
  n: number
}

/** Modèles qui ont au moins une fiche, dans l'ordre de la bibliothèque (les supprimés à la fin) */
function useFilters(cards: Card[]): Filter[] {
  const templates = useTemplates()
  const saved = useStore((s) => s.templates)
  return useMemo(() => {
    const found = new Map<string, Filter>()
    for (const c of cards) {
      const f = found.get(c.categoryId)
      if (f) f.n++
      else {
        const { label, emoji, color } = lookOf(c, saved)
        found.set(c.categoryId, { id: c.categoryId, label, emoji, color, n: 1 })
      }
    }
    const order = new Map(templates.map((t, i) => [t.id, i]))
    const place = (f: Filter) => order.get(f.id) ?? order.size
    return [...found.values()].sort((a, b) => place(a) - place(b))
  }, [cards, templates, saved])
}

/** Filtres par modèle : ceux qui tiennent sur la ligne, les autres dans « Plus » */
export function TemplateFilter({ cards, value, onChange }: { cards: Card[]; value: string | null; onChange: (id: string | null) => void }) {
  const filters = useFilters(cards)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [sizes, setSizes] = useState<{ room: number; widths: number[] }>({ room: 0, widths: [] })
  const row = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLDivElement>(null)
  useDismiss(open, setOpen, more)

  // une copie invisible de tous les filtres donne leur largeur réelle
  useLayoutEffect(() => {
    const measure = () =>
      setSizes({
        room: row.current!.clientWidth,
        widths: [...ruler.current!.children].map((e) => e.getBoundingClientRect().width),
      })
    measure()
    const seen = new ResizeObserver(measure)
    seen.observe(row.current!)
    seen.observe(ruler.current!)
    return () => seen.disconnect()
  }, [filters])

  const [all = 0, plus = 0, ...widths] = sizes.widths
  // une fiche vient de partir : les largeurs comptent encore son filtre, jusqu'à la prochaine mesure
  const shown = fitChips(widths.slice(0, filters.length), sizes.room - all, plus, filters.findIndex((f) => f.id === value))
  const rest = filters.filter((_, i) => !shown.includes(i))
  const find = fold(q.trim()).text
  const list = rest.filter((f) => fold(f.label).text.includes(find))
  const pick = (id: string) => {
    onChange(id === value ? null : id)
    setOpen(false)
  }

  return (
    <div className="chips" ref={row}>
      <div className="chips-ruler" aria-hidden="true">
        <div ref={ruler}>
          <span className="chip">Tout</span>
          <span className="chip">
            Plus ({filters.length}) <ChevronDown size={13} />
          </span>
          {filters.map((f) => (
            <span key={f.id} className="chip">
              {f.emoji} <b>{f.label}</b>
            </span>
          ))}
        </div>
      </div>
      {filters.length > 0 && (
        <button className={`chip${value ? '' : ' on'}`} onClick={() => onChange(null)}>
          Tout
        </button>
      )}
      {shown.map((i) => filters[i]).map((f) => (
        <button key={f.id} className={`chip${value === f.id ? ' on' : ''}`} style={{ ['--c' as string]: f.color }} aria-pressed={value === f.id} title={f.label} onClick={() => pick(f.id)}>
          {f.emoji} <b>{f.label}</b>
        </button>
      ))}
      {rest.length > 0 && sizes.room > 0 && (
        <div className="more-filter" ref={more}>
          <button className="chip" aria-expanded={open} title="Autres modèles" onClick={() => (setQ(''), setOpen((o) => !o))}>
            Plus ({rest.length}) <ChevronDown size={13} />
          </button>
          <AnimatePresence>
            {open && (
              <motion.div
                className="tag-menu"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.15 }}
              >
                {rest.length > 8 && <input className="input" autoFocus placeholder="Chercher un modèle…" value={q} onChange={(e) => setQ(e.target.value)} />}
                <div className="tag-menu-list">
                  {list.map((f) => (
                    <button key={f.id} className="tag-menu-item" style={{ ['--c' as string]: f.color }} onClick={() => pick(f.id)}>
                      {f.emoji} <b>{f.label}</b>
                      <span title={`${f.n} fiche${f.n > 1 ? 's' : ''}`}>{f.n}</span>
                    </button>
                  ))}
                  {!list.length && <div className="hint" style={{ padding: 8 }}>Aucun modèle</div>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
