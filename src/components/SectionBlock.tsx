import { ChevronDown, ChevronUp, Film, Plus, Trash2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { Section } from '../types'
import { formatDuration, sectionWords, uid, useStore } from '../store'
import { toast } from '../notify'
import { ConflictBanner } from './ConflictBanner'
import { SectionRail } from './editor/SectionRail'
import { Inserter } from './editor/Inserter'
import { TextEditor } from './editor/TextEditor'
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

  const change = (patch: Partial<Section>) => {
    // les sous-blocs qui avaient le même avis que la section la suivent
    if ('tone' in patch && items.length) patch = { ...patch, items: items.map((i) => (i.tone === section.tone ? { ...i, tone: patch.tone } : i)) }
    update(cardId, section.id, patch)
  }

  const addItem = () => {
    const id = uid()
    useStore.getState().setItems(cardId, section.id, (list) => [...list, { id, title: '', content: '', tone: section.tone }])
    requestAnimationFrame(() => {
      const el = document.getElementById(`sec-${id}`)
      el?.querySelector<HTMLInputElement>('.sub-title')?.focus({ preventScroll: true })
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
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
      <SectionRail section={section} index={index} onChange={change} />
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

      <TextEditor id={section.id} content={section.content} placeholder={section.hint} onChange={(content) => update(cardId, section.id, { content })} />
      {items.length > 0 && (
        <div className="subs">
          <AnimatePresence initial={false}>
            {items.map((item, i) => (
              <SubBlock key={item.id} cardId={cardId} sectionId={section.id} item={item} index={i} total={items.length} />
            ))}
          </AnimatePresence>
          <button className="add-section add-sub" onClick={addItem}>
            <Plus size={14} /> Ajouter un sous-bloc
          </button>
        </div>
      )}
      <div className="section-foot">
        {items.length === 0 && (
          <button className="first-sub" title="Découper cette section en sous-blocs (un par point fort, par exemple)" onClick={addItem}>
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
