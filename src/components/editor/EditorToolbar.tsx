import { useEditorState, type Editor } from '@tiptap/react'
import { Selection } from '@tiptap/pm/state'
import { Bold, Heading2, Highlighter, Italic, List, ListOrdered, Mic, MicOff, Quote, Strikethrough, Underline } from 'lucide-react'
import { dictationSupported, spokenToPieces, startDictation, stopDictation, useDictation } from '../../dictation'

/** Barre d'outils d'une section : agit sur `editor`, le texte de la section ou du sous-bloc où l'on écrit */
export function EditorToolbar({ id, editor, ids }: { id: string; editor: Editor; ids: string[] }) {
  // la dictée peut être en cours dans un autre texte de la section : le micro reste celui qui l'arrête
  const live = useDictation((s) => !!s.active && ids.includes(s.active))
  const interim = useDictation((s) => (live ? s.interim : ''))

  // dictée : chaque phrase reconnue s'insère au curseur (à la fin du texte si on n'y a pas cliqué)
  const insertSpoken = (phrase: string) => {
    if (editor.isDestroyed) return
    const $from = editor.state.selection.$from
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, ' ')
    let chain = editor.chain()
    for (const p of spokenToPieces(phrase, before)) chain = typeof p === 'string' ? chain.insertContent({ type: 'text', text: p }) : chain.splitBlock()
    chain.run()
  }
  const toggleDictation = () => {
    if (live) return stopDictation()
    if (!editor.isDestroyed && !editor.isFocused) editor.view.dispatch(editor.state.tr.setSelection(Selection.atEnd(editor.state.doc)))
    startDictation(id, insertSpoken)
  }

  const st = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e && !e.isDestroyed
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

  const tools: [keyof NonNullable<typeof st>, typeof Bold, string, () => void][] = [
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


  return (
    <div className="toolbar-dock">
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
              className={`mic${live ? ' live' : ''}`}
              title={live ? 'Arrêter la dictée' : 'Dicter le texte'}
              aria-pressed={live}
              onMouseDown={(e) => e.preventDefault()}
              onClick={toggleDictation}
            >
              {live ? <MicOff size={14} /> : <Mic size={14} />}
            </button>
          </>
        )}
      </div>
      {live && (
        <div className="dictating" aria-live="polite">
          <span className="rec-dot" />
          {interim || 'Je t’écoute… dis « virgule », « point » ou « à la ligne » pour la ponctuation'}
        </div>
      )}
    </div>
  )
}
