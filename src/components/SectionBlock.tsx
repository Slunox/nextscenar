import { useEffect } from 'react'
import { useEditor, EditorContent, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import {
  Bold,
  ChevronDown,
  GripHorizontal,
  ChevronUp,
  Plus,
  Eye,
  EyeOff,
  Film,
  Heading2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Quote,
  Strikethrough,
  Trash2,
  Underline,
  X,
} from 'lucide-react'
import { motion } from 'motion/react'
import type { Section } from '../types'
import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import { countWords, formatDuration, useStore } from '../store'

/** Poignée de glisser fournie par la liste réordonnable */
export interface DragHandle {
  ref: (el: HTMLElement | null) => void
  attributes: DraggableAttributes
  listeners: DraggableSyntheticListeners
}

export function SectionBlock({
  cardId,
  section,
  index,
  total,
  onPickMedia,
  onMove,
  handle,
  animateLayout = true,
}: {
  cardId: string
  section: Section
  index: number
  total: number
  onPickMedia: () => void
  onMove: (dir: -1 | 1) => void
  handle?: DragHandle
  animateLayout?: boolean
}) {
  const update = useStore((s) => s.updateSection)
  const remove = useStore((s) => s.removeSection)
  const addSection = useStore((s) => s.addSection)
  const wpm = useStore((s) => s.settings.wpm)
  const words = countWords(section.content)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Highlight,
      Placeholder.configure({ placeholder: section.hint || 'Écris ton texte ici…' }),
    ],
    content: section.content,
    onUpdate: ({ editor }) => update(cardId, section.id, { content: editor.isEmpty ? '' : editor.getHTML() }),
  })

  // synchronise si le contenu change hors de l'éditeur (insertion du synopsis, import…)
  useEffect(() => {
    if (!editor || editor.isFocused) return
    const cur = editor.isEmpty ? '' : editor.getHTML()
    if (cur !== section.content) editor.commands.setContent(section.content, { emitUpdate: false })
  }, [editor, section.content])

  const st = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            bold: e.isActive('bold'),
            italic: e.isActive('italic'),
            underline: e.isActive('underline'),
            strike: e.isActive('strike'),
            mark: e.isActive('highlight'),
            h2: e.isActive('heading', { level: 2 }),
            ul: e.isActive('bulletList'),
            ol: e.isActive('orderedList'),
            quote: e.isActive('blockquote'),
          }
        : null,
  })

  const tools: [keyof NonNullable<typeof st>, typeof Bold, string, () => void][] = editor
    ? [
        ['bold', Bold, 'Gras (Ctrl+B)', () => editor.chain().focus().toggleBold().run()],
        ['italic', Italic, 'Italique (Ctrl+I)', () => editor.chain().focus().toggleItalic().run()],
        ['underline', Underline, 'Souligné (Ctrl+U)', () => editor.chain().focus().toggleUnderline().run()],
        ['strike', Strikethrough, 'Barré', () => editor.chain().focus().toggleStrike().run()],
        ['mark', Highlighter, 'Surligner (mise en valeur au prompteur)', () => editor.chain().focus().toggleHighlight().run()],
        ['h2', Heading2, 'Sous-titre', () => editor.chain().focus().toggleHeading({ level: 2 }).run()],
        ['ul', List, 'Liste', () => editor.chain().focus().toggleBulletList().run()],
        ['ol', ListOrdered, 'Liste numérotée', () => editor.chain().focus().toggleOrderedList().run()],
        ['quote', Quote, 'Citation', () => editor.chain().focus().toggleBlockquote().run()],
      ]
    : []

  const m = section.media

  return (
    <motion.article
      id={`sec-${section.id}`}
      data-section={section.id}
      className={`section${section.spoiler ? ' spoiler' : ''}`}
      layout={animateLayout ? 'position' : false}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
    >
      {handle && (
        <button
          type="button"
          ref={handle.ref}
          className="section-grip"
          title="Glisser pour déplacer la section"
          {...handle.attributes}
          {...handle.listeners}
        >
          <GripHorizontal size={14} />
        </button>
      )}
      <div className="section-head">
        <span className="section-num">{String(index + 1).padStart(2, '0')}</span>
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
          <button
            className="btn ghost sm icon"
            title={section.spoiler ? 'Retirer le marquage spoiler' : 'Marquer comme spoiler'}
            onClick={() => update(cardId, section.id, { spoiler: !section.spoiler })}
          >
            {section.spoiler ? <Eye size={15} /> : <EyeOff size={15} />}
          </button>
          {!m && !section.mediaSlot && (
            <button className="btn ghost sm icon" title="Lier un film / une série" onClick={onPickMedia}>
              <Film size={15} />
            </button>
          )}
          <button className="btn ghost sm icon" title="Ajouter une section après" onClick={() => addSection(cardId, section.id)}>
            <Plus size={15} />
          </button>
          <button className="btn ghost sm icon danger" title="Supprimer la section" onClick={() => remove(cardId, section.id)}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>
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

      <div className="toolbar">
        {tools.map(([k, Icon, label, run], i) => (
          <span key={k} style={{ display: 'contents' }}>
            {(i === 5 || i === 4) && <span className="sep" />}
            <button title={label} className={st?.[k] ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={run}>
              <Icon size={14} />
            </button>
          </span>
        ))}
      </div>
      <div className="prose">
        <EditorContent editor={editor} />
      </div>
      <div className="section-foot">
        <span>{words} mots</span>
        <span>≈ {formatDuration(words, wpm)}</span>
      </div>
    </motion.article>
  )
}
