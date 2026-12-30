import { useState } from 'react'
import type { Editor } from '@tiptap/react'
import { ChevronDown, ChevronUp, Film, Plus, Trash2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { Section } from '../types'
import { formatDuration, sectionWords, uid, useStore } from '../store'
import { toast } from '../notify'
import { ConflictBanner } from './ConflictBanner'
import { SectionRail } from './editor/SectionRail'
import { Inserter } from './editor/Inserter'
import { TextEditor } from './editor/TextEditor'
import { EditorToolbar } from './editor/EditorToolbar'
import { SubBlock } from './editor/SubBlock'

export function SectionBlock({
  cardId,
  section,
  index,
  total,
  fresh,
  onPickMedia,
  onMove,
  onInsert,
}: {
  cardId: string
  section: Section
  index: number
  total: number
  /** vient d'être ajoutée : petite entrée en scène */
  fresh: boolean
  onPickMedia: () => void
  onMove: (dir: -1 | 1) => void
  onInsert: () => void
}) {
  const update = useStore((s) => s.updateSection)
  const remove = useStore((s) => s.removeSection)
  const wpm = useStore((s) => s.settings.wpm)
  const words = sectionWords(section)
  const m = section.media
  const items = section.items ?? []

  // texte où l'on écrit : la barre d'outils de la section agit dessus
  const [target, setTarget] = useState<{ id: string; editor: Editor } | null>(null)
  const [main, setMain] = useState<Editor | null>(null)
  const ids = [section.id, ...items.map((i) => i.id)]
  const active = target && ids.includes(target.id) && !target.editor.isDestroyed ? target : main && !main.isDestroyed ? { id: section.id, editor: main } : null
  const onActive = (id: string, editor: Editor) => {
    setTarget({ id, editor })
    if (id === section.id) setMain(editor)
  }

  /** ajoute un sous-bloc à la fin, ou juste après celui donné, prêt à écrire */
  const addItem = (afterId?: string) => {
    const id = uid()
    useStore.getState().setItems(cardId, section.id, (list) => list.toSpliced(afterId ? list.findIndex((i) => i.id === afterId) + 1 : list.length, 0, { id, content: '' }))
    // la zone d'écriture est créée juste après l'affichage
    let tries = 0
    const focus = () => {
      const el = document.getElementById(`sec-${id}`)
      const text = el?.querySelector<HTMLElement>('.ProseMirror')
      if (!text) return void (tries++ < 20 && requestAnimationFrame(focus))
      text.focus({ preventScroll: true })
      el!.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
    requestAnimationFrame(focus)
  }

  const removeSection = () => {
    const gone = structuredClone(section)
    remove(cardId, section.id)
    toast(<>Section « {gone.title || 'Sans titre'} » supprimée</>, {
      label: 'Annuler',
      run: () => {
        const st = useStore.getState()
        const now = st.cards.find((c) => c.id === cardId)?.sections
        if (now && !now.some((s) => s.id === gone.id)) st.updateCard(cardId, { sections: now.toSpliced(index, 0, gone) })
      },
    }, 6000)
  }

  return (
    <motion.article
      id={`sec-${section.id}`}
      data-section={section.id}
      className={`section${section.spoiler ? ' spoiler' : ''}${section.tone ? ` tone-${section.tone}` : ''}${fresh ? ' fresh' : ''}`}
      layout="position"
      initial={{ opacity: 0, y: -14, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
    >
      <SectionRail section={section} index={index} onChange={(patch) => update(cardId, section.id, patch)} />
      <div className="section-head">
        <input
          className="section-title"
          value={section.title}
          onChange={(e) => update(cardId, section.id, { title: e.target.value })}
          placeholder="Titre de section"
        />
        {section.spoiler && <span className="spoiler-tag">Spoiler</span>}
        <div className="section-tools">
          <button className="btn ghost sm icon" title="Monter" disabled={index === 0} onClick={() => onMove(-1)}>
            <ChevronUp size={15} />
          </button>
          <button className="btn ghost sm icon" title="Descendre" disabled={index === total - 1} onClick={() => onMove(1)}>
            <ChevronDown size={15} />
          </button>
          {!m && !section.mediaSlot && (
            <button className="btn ghost sm icon" title="Lier un film / une série" onClick={onPickMedia}>
              <Film size={15} />
            </button>
          )}
          <button className="btn ghost sm icon danger" title="Supprimer la section" onClick={removeSection}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <ConflictBanner section={section} onResolve={(patch) => update(cardId, section.id, patch)} />
      {section.hint && <div className="section-hint">{section.hint}</div>}

      {(m || section.mediaSlot) && (
        <div className="section-media">
          {m ? (
            <div className="mini-media">
              <div className="p" style={m.poster ? { backgroundImage: `url("${m.poster}")` } : undefined} />
              <div className="grow">
                <b>{m.title}</b>
                <small>
                  {[m.type === 'tv' ? 'Série' : 'Film', m.year, m.type === 'tv' && m.seasons ? `${m.seasons} saisons` : null, m.genres?.slice(0, 2).join(', ')]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </div>
              <button className="btn ghost sm" onClick={onPickMedia}>
                Changer
              </button>
              <button className="btn ghost sm icon" title="Retirer" onClick={() => update(cardId, section.id, { media: undefined })}>
                <X size={14} />
              </button>
            </div>
          ) : (
            <button className="link-media" onClick={onPickMedia}>
              <Film size={15} /> Lier un film ou une série (TMDB)
            </button>
          )}
        </div>
      )}

      {active && <EditorToolbar key={active.id} id={active.id} editor={active.editor} ids={ids} />}
      <TextEditor main id={section.id} content={section.content} placeholder={section.hint} onChange={(content) => update(cardId, section.id, { content })} onActive={onActive} />
      {items.length > 0 && (
        <div className="subs">
          <AnimatePresence initial={false}>
            {items.map((item, i) => (
              <SubBlock key={item.id} cardId={cardId} sectionId={section.id} item={item} index={i} total={items.length} onActive={onActive} onAdd={() => addItem(item.id)} />
            ))}
          </AnimatePresence>
          <button className="add-section add-sub" title="Ctrl+Entrée depuis un sous-bloc" onClick={() => addItem()}>
            <Plus size={14} /> Ajouter un sous-bloc
          </button>
        </div>
      )}
      <div className="section-foot">
        {items.length === 0 && (
          <button className="first-sub" title="Découper cette section en sous-blocs (un par point fort, par exemple)" onClick={() => addItem()}>
            <Plus size={12} /> Sous-bloc
          </button>
        )}
        <span>{words} mots</span>
        <span>≈ {formatDuration(words, wpm)}</span>
      </div>
      {/* après la dernière section, c'est le grand bouton du bas qui prend le relais */}
      {index < total - 1 && <Inserter onAdd={onInsert} />}
    </motion.article>
  )
}
