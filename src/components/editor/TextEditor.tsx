import { useEffect, useRef } from 'react'
import { useEditor, EditorContent, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import { stopDictation } from '../../dictation'

/**
 * Zone d'écriture d'une section ou d'un sous-bloc. La barre d'outils est commune à toute la section :
 * `onActive` lui donne le texte où l'on écrit (et, avec `main`, celui de la section dès l'ouverture).
 */
export function TextEditor({
  id,
  content,
  placeholder,
  main,
  onChange,
  onActive,
}: {
  id: string
  content: string
  placeholder?: string
  main?: boolean
  onChange: (html: string) => void
  onActive: (id: string, editor: Editor) => void
}) {
  const active = useRef(onActive)
  useEffect(() => {
    active.current = onActive
  })

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Highlight,
      Placeholder.configure({ placeholder: placeholder || 'Écris ton texte ici…' }),
    ],
    content,
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
    onFocus: ({ editor }) => active.current(id, editor),
  })

  // synchronise si le contenu change hors de l'éditeur (insertion du synopsis, import…)
  useEffect(() => {
    // éditeur détruit (remontage pendant un chargement à la demande) : rien à synchroniser
    if (!editor || editor.isDestroyed || editor.isFocused) return
    const cur = editor.isEmpty ? '' : editor.getHTML()
    if (cur !== content) editor.commands.setContent(content, { emitUpdate: false })
  }, [editor, content])

  useEffect(() => {
    if (main && editor && !editor.isDestroyed) active.current(id, editor)
  }, [main, id, editor])

  useEffect(() => () => stopDictation(id), [id])

  return (
    <div className="prose">
      <EditorContent editor={editor} />
    </div>
  )
}
