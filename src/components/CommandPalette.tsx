import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { BookOpen, CornerDownLeft, FileText, MonitorPlay, Search } from 'lucide-react'
import { useStore } from '../store'
import { getStatus } from '../templates'
import { cardLook } from '../library'

export interface Command {
  id: string
  label: string
  hint?: string
  icon: ReactNode
  keywords?: string
  run: () => void
}

/** minuscules sans accents, pour chercher « ecriture » et trouver « Écriture » */
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/**
 * Palette de commandes (Ctrl + K) : ouvrir une fiche, lancer le prompteur, changer de vue…
 * Tout au clavier : ↑ ↓ pour choisir, Entrée pour lancer, Échap pour fermer.
 */
export function CommandPalette({ actions, onClose }: { actions: Command[]; onClose: () => void }) {
  const cards = useStore((s) => s.cards)
  const [q, setQ] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLDivElement>(null)

  const commands = useMemo<Command[]>(() => {
    const st = useStore.getState()
    const fromCards = cards.flatMap((c) => {
      const cat = cardLook(c)
      const where = `${cat.emoji} ${cat.label} · ${getStatus(c.status).label}`
      return [
        { id: `open-${c.id}`, label: c.title, hint: where, icon: <FileText size={16} />, keywords: `${c.tags.join(' ')} ${c.media?.title ?? ''}`, run: () => st.setOpenCard(c.id) },
        { id: `prompt-${c.id}`, label: `Prompteur : ${c.title}`, hint: 'Lancer la lecture', icon: <MonitorPlay size={16} />, keywords: 'prompteur lire tourner', run: () => st.setPrompter(c.id) },
        { id: `read-${c.id}`, label: `Lecture : ${c.title}`, hint: 'Lire la fiche', icon: <BookOpen size={16} />, keywords: 'lecture lire tourner visualiser', run: () => st.setReader(c.id) },
      ]
    })
    return [...actions, ...fromCards]
  }, [actions, cards])

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    // sans recherche : les actions puis les fiches récentes (sans les doublons « Prompteur »)
    if (!words.length) return commands.filter((c) => !/^(prompt|read)-/.test(c.id)).slice(0, 12)
    return commands.filter((c) => {
      const hay = norm(`${c.label} ${c.hint ?? ''} ${c.keywords ?? ''}`)
      return words.every((w) => hay.includes(w))
    }).slice(0, 40)
  }, [commands, q])

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const run = (c: Command | undefined) => {
    if (!c) return
    onClose()
    // après la fermeture, pour que le focus revienne bien à l'écran ouvert
    setTimeout(c.run, 0)
  }

  const onKey = (e: React.KeyboardEvent) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => setIndex((i) => Math.min(results.length - 1, i + 1)),
      ArrowUp: () => setIndex((i) => Math.max(0, i - 1)),
      Enter: () => run(results[index]),
      Escape: () => {
        e.stopPropagation()
        onClose()
      },
    }
    if (!keys[e.key]) return
    e.preventDefault()
    keys[e.key]()
  }

  return (
    <motion.div className="scrim palette-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        className="palette"
        role="dialog"
        aria-label="Palette de commandes"
        initial={{ opacity: 0, y: -14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      >
        <label className="palette-input">
          <Search size={17} className="muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setIndex(0)
            }}
            onKeyDown={onKey}
            placeholder="Chercher une fiche ou une action…"
            role="combobox"
            aria-expanded
            aria-controls="palette-list"
            aria-activedescendant={results[index] ? `cmd-${results[index].id}` : undefined}
          />
          <span className="kbd">Échap</span>
        </label>
        <div className="palette-list" id="palette-list" role="listbox" ref={list}>
          {results.length === 0 && <div className="palette-empty muted">Rien ne correspond à « {q} »</div>}
          {results.map((c, i) => (
            <button
              key={c.id}
              id={`cmd-${c.id}`}
              data-i={i}
              role="option"
              aria-selected={i === index}
              className={`palette-item${i === index ? ' on' : ''}`}
              onMouseMove={() => i !== index && setIndex(i)}
              onClick={() => run(c)}
            >
              <span className="palette-icon">{c.icon}</span>
              <span className="palette-label">{c.label}</span>
              {c.hint && <span className="palette-hint">{c.hint}</span>}
              {i === index && <CornerDownLeft size={14} className="palette-enter" />}
            </button>
          ))}
        </div>
        <div className="palette-foot muted">
          <span>
            <span className="kbd">↑</span> <span className="kbd">↓</span> choisir
          </span>
          <span>
            <span className="kbd">Entrée</span> ouvrir
          </span>
          <span>
            <span className="kbd">Ctrl</span> + <span className="kbd">K</span> à tout moment
          </span>
        </div>
      </motion.div>
    </motion.div>
  )
}
