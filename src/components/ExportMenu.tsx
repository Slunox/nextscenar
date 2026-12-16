import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ChevronDown, ClipboardCopy, Copy, FileText, Printer, TvMinimalPlay, X } from 'lucide-react'
import type { Card } from '../types'
import { stripHtml, useStore } from '../store'
import { Modal, toast } from '../ui'
import { youtubeDescription } from '../youtube'
import { printScript } from '../print'

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast(done)
  } catch {
    toast('❌ Copie refusée par le navigateur')
  }
}

export function scriptMarkdown(card: Card) {
  const m = card.media
  const lines = [`# ${card.title}`, '']
  if (m) lines.push(`> ${m.title}${m.year ? ` (${m.year})` : ''}${m.overview ? ` — ${m.overview}` : ''}`, '')
  card.sections.forEach((s) => lines.push(`## ${s.title}${s.spoiler ? ' ⚠️ SPOILER' : ''}`, '', stripHtml(s.content).trim(), ''))
  return lines.join('\n')
}

/** Menu « Exporter » de la fiche : Markdown, description YouTube avec chapitres, impression / PDF */
export function ExportMenu({ card }: { card: Card }) {
  // position du menu (sous le bouton) ; null = fermé
  const [open, setOpen] = useState<{ top: number; right: number } | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [yt, setYt] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const wpm = useStore((s) => s.settings.wpm)

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const n = e.target as Node
      if (!box.current?.contains(n) && !menu.current?.contains(n)) setOpen(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(null)
    }
    const close = () => setOpen(null)
    window.addEventListener('pointerdown', away)
    window.addEventListener('resize', close)
    window.addEventListener('keydown', esc, true)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', esc, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  const item = (Icon: typeof FileText, label: string, run: () => void) => (
    <button
      role="menuitem"
      onClick={() => {
        setOpen(null)
        run()
      }}
    >
      <Icon size={15} /> {label}
    </button>
  )

  return (
    <div className="menu-wrap" ref={box}>
      <button className="btn ghost sm" onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setOpen(open ? null : { top: r.bottom + 6, right: window.innerWidth - r.right })
        }}
        aria-haspopup="menu"
        aria-expanded={!!open} title="Exporter le script">
        <ClipboardCopy size={14} /> <span className="lbl">Exporter</span> <ChevronDown size={13} />
      </button>
      {/* dans <body> : l'en-tête de la fiche ne le rogne pas */}
      {createPortal(
        <AnimatePresence>
          {open && (
          <motion.div ref={menu} className="menu" role="menu" style={open} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {item(Copy, 'Copier le script (Markdown)', () => copy(scriptMarkdown(card), '📋 Script copié en Markdown'))}
            {item(TvMinimalPlay, 'Description YouTube avec chapitres', () => setYt(true))}
            {item(Printer, 'Imprimer ou enregistrer en PDF', () => printScript(card, wpm))}
          </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
      {createPortal(<AnimatePresence>{yt && <YoutubeDialog card={card} wpm={wpm} onClose={() => setYt(false)} />}</AnimatePresence>, document.body)}
    </div>
  )
}

function YoutubeDialog({ card, wpm, onClose }: { card: Card; wpm: number; onClose: () => void }) {
  const [d] = useState(() => youtubeDescription(card, wpm))
  const [text, setText] = useState(d.text)
  return (
    <Modal onClose={onClose} width={640}>
      <div className="modal-head">
        <h2>Description YouTube</h2>
        <button className="btn ghost icon" onClick={onClose} aria-label="Fermer">
          <X size={18} />
        </button>
      </div>
      <div className="modal-body">
        <p className="hint" style={{ marginTop: 0 }}>
          Horodatages estimés à {wpm} mots/min. Après le montage, ajuste-les au besoin avant de publier.
        </p>
        {d.warnings.map((w) => (
          <p key={w} className="yt-warning">
            <AlertTriangle size={14} /> {w}
          </p>
        ))}
        <textarea className="yt-text" value={text} onChange={(e) => setText(e.target.value)} rows={14} spellCheck={false} />
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <button className="btn primary" onClick={() => copy(text, '📋 Description copiée')}>
            <Copy size={15} /> Copier
          </button>
        </div>
      </div>
    </Modal>
  )
}
