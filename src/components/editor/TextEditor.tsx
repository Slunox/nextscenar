import { useEffect } from 'react'
import { useEditor, EditorContent, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import { Selection } from '@tiptap/pm/state'
import { Bold, Heading2, Highlighter, Italic, List, ListOrdered, Mic, MicOff, Quote, Strikethrough, Underline } from 'lucide-react'
import { dictationSupported, spokenToPieces, startDictation, stopDictation, useDictation } from '../../dictation'

/** Texte mis en forme d'une section ou d'un sous-bloc : barre d'outils, dictée et zone d'écriture */
export function TextEditor({ id, content, placeholder, onChange }: { id: string; content: string; placeholder?: string; onChange: (html: string) => void }) {
  const dictating = useDictation((s) => s.active === id)
  const interim = useDictation((s) => (s.active === id ? s.interim : ''))

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Highlight,
      Placeholder.configure({ placeholder: placeholder || 'Écris ton texte ici…' }),
    ],
    content: content,
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
  })

  // synchronise si le contenu change hors de l'éditeur (insertion du synopsis, import…)
  useEffect(() => {
    // éditeur détruit (remontage pendant un chargement à la demande) : rien à synchroniser
    if (!editor || editor.isDestroyed || editor.isFocused) return
    const cur = editor.isEmpty ? '' : editor.getHTML()
    if (cur !== content) editor.commands.setContent(content, { emitUpdate: false })
  }, [editor, content])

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
    if (dictating) return stopDictation(id)
    if (editor && !editor.isDestroyed && !editor.isFocused) editor.view.dispatch(editor.state.tr.setSelection(Selection.atEnd(editor.state.doc)))
    startDictation(id, insertSpoken)
  }
  useEffect(() => () => stopDictation(id), [id])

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

  return (
    <>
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
    </>
  )
}
