import { useEffect } from 'react'
import { useEditor, EditorContent, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import { Selection } from '@tiptap/pm/state'
import {
  Bold,
  ChevronDown,
  ChevronUp,
  Film,
  Heading2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Mic,
  MicOff,
  Quote,
  Strikethrough,
  Trash2,
  Underline,
  X,
} from 'lucide-react'
import { motion } from 'motion/react'
import type { Section } from '../types'
import { countWords, formatDuration, useStore } from '../store'
import { toast } from '../notify'
import { ConflictBanner } from './ConflictBanner'
import { SectionRail } from './editor/SectionRail'
import { Inserter } from './editor/Inserter'
import { dictationSupported, spokenToPieces, startDictation, stopDictation, useDictation } from '../dictation'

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
  const words = countWords(section.content)
  const dictating = useDictation((s) => s.active === section.id)
  const interim = useDictation((s) => (s.active === section.id ? s.interim : ''))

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
    // éditeur détruit (remontage pendant un chargement à la demande) : rien à synchroniser
    if (!editor || editor.isDestroyed || editor.isFocused) return
    const cur = editor.isEmpty ? '' : editor.getHTML()
    if (cur !== section.content) editor.commands.setContent(section.content, { emitUpdate: false })
  }, [editor, section.content])

  // dictée : chaque phrase reconnue s'insère au curseur (à la fin du texte si on n'y a pas cliqué)
  const insertSpoken = (phrase: string) => {
    if (!editor || editor.isDestroyed) return
    const $from = editor.state.selection.$from
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, ' ')
    let chain = editor.chain()
    for (const p of spokenToPieces(phrase, before)) chain = typeof p === 'string' ? chain.insertContent({ type: 'text', text: p }) : chain.splitBlock()
    chain.run()
  }
  const toggleDictation = () => {
    if (dictating) return stopDictation(section.id)
    if (editor && !editor.isDestroyed && !editor.isFocused) editor.view.dispatch(editor.state.tr.setSelection(Selection.atEnd(editor.state.doc)))
    startDictation(section.id, insertSpoken)
  }
  useEffect(() => () => stopDictation(section.id), [section.id])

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
      <ConflictBanner cardId={cardId} section={section} />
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
        {dictationSupported() && (
          <>
            <span className="sep" />
            <button
              className={`mic${dictating ? ' live' : ''}`}
              title={dictating ? 'Arrêter la dictée' : 'Dicter le texte de cette section'}
              aria-pressed={dictating}
              onMouseDown={(e) => e.preventDefault()}
              onClick={toggleDictation}
            >
              {dictating ? <MicOff size={14} /> : <Mic size={14} />}
            </button>
          </>
        )}
      </div>
      {dictating && (
        <div className="dictating" aria-live="polite">
          <span className="rec-dot" />
          {interim || 'Je t’écoute… dis « virgule », « point » ou « à la ligne » pour la ponctuation'}
        </div>
      )}
      <div className="prose">
        <EditorContent editor={editor} />
      </div>
      <div className="section-foot">
        <span>{words} mots</span>
        <span>≈ {formatDuration(words, wpm)}</span>
      </div>
      {/* après la dernière section, c'est le grand bouton du bas qui prend le relais */}
      {index < total - 1 && <Inserter onAdd={onInsert} />}
    </motion.article>
  )
}
