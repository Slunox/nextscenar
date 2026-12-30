import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EditorContent, Node, NodeViewWrapper, ReactNodeViewRenderer, useEditor, type Editor, type JSONContent, type NodeViewProps } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import Placeholder from '@tiptap/extension-placeholder'
import { Plus } from 'lucide-react'
import { FILM, RANK, varToken } from '../../variables'
import { stopDictation } from '../../dictation'
import { VarChip } from './VarChip'
import { useTpl, varFace } from './context'

/* ---------------- Variable dans un texte : une pastille insécable ---------------- */

function VariableView({ node, selected }: NodeViewProps) {
  const { vars, onEdit } = useTpl()
  const id = node.attrs.id as string
  return (
    <NodeViewWrapper as="span" className={`tv-node${selected ? ' sel' : ''}`}>
      <VarChip id={id} vars={vars} onClick={() => onEdit(id)} />
    </NodeViewWrapper>
  )
}

const Variable = Node.create({
  name: 'variable',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ id: { default: '', parseHTML: (el: HTMLElement) => el.dataset.var, renderHTML: (a) => ({ 'data-var': a.id }) } }),
  parseHTML: () => [{ tag: 'span[data-var]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes],
  renderText: ({ node }) => varToken(node.attrs.id as string),
  addNodeView: () => ReactNodeViewRenderer(VariableView, { as: 'span' }),
})

/** titre : un seul paragraphe, sans mise en forme */
const OneLine = Node.create({ name: 'doc', topNode: true, content: 'paragraph' })
const PLAIN = {
  document: false, heading: false, bold: false, italic: false, underline: false, strike: false, code: false, codeBlock: false, blockquote: false,
  bulletList: false, orderedList: false, listItem: false, listKeymap: false, hardBreak: false, horizontalRule: false, link: false, trailingNode: false,
} as const

const titleDoc = (title: string): JSONContent => {
  const content = title.split(/(\{\{[\w-]+\}\})/).flatMap((p): JSONContent[] => {
    const id = /^\{\{([\w-]+)\}\}$/.exec(p)?.[1]
    return id ? [{ type: 'variable', attrs: { id } }] : p ? [{ type: 'text', text: p }] : []
  })
  return { type: 'doc', content: [{ type: 'paragraph', content }] }
}
const titleText = (e: Editor) => {
  let out = ''
  e.state.doc.descendants((n) => {
    if (n.isText) out += (n.text ?? '').replace(/[{}]/g, '')
    else if (n.type.name === 'variable') out += varToken(n.attrs.id as string)
  })
  return out.replace(/\u00a0/g, ' ')
}

/* ---------------- Zone d'écriture d'un modèle ---------------- */

/** Texte ou titre d'un modèle ; « / » ouvre la liste des variables */
export function TemplateText({
  id,
  value,
  single,
  main,
  rank,
  onRank,
  label,
  placeholder,
  className = '',
  onChange,
  onActive,
}: {
  id: string
  value: string
  /** titre, sur une ligne */
  single?: boolean
  main?: boolean
  /** dans un bloc : la variable « Rang » est proposée */
  rank?: boolean
  /** bloc pas encore répété : le répète, puis insère le rang */
  onRank?: (then: () => void) => void
  label: string
  placeholder?: string
  className?: string
  onChange: (value: string) => void
  onActive?: (id: string, editor: Editor) => void
}) {
  const { vars, film, onCreate } = useTpl()
  const [menu, setMenu] = useState<{ x: number; y: number; up: boolean } | null>(null)
  const [index, setIndex] = useState(0)
  // toujours proposés, même si le modèle ne s'en sert pas encore : ils passent alors après les autres
  const ready = [...(rank && !onRank ? [RANK] : []), ...(film ? [FILM] : []), ...vars.map((v) => v.id)]
  const ids = [...ready, ...(film ? [] : [FILM]), ...(rank && onRank ? [RANK] : [])]
  const extra = (id: string) => (ready.includes(id) ? undefined : id === FILM ? 'Demandé à la création' : 'Répète le bloc : 1, 2, 3…')

  const read = (e: Editor) => (single ? titleText(e) : e.isEmpty ? '' : e.getHTML())
  const box = useRef<HTMLDivElement>(null)

  // les réactions de l'éditeur sont fixées à sa création : elles passent par ici pour voir les valeurs du moment
  const now = useRef({ onChange, onActive, key: (() => false) as (key: string) => boolean })

  const editor = useEditor({
    extensions: [
      ...(single ? [OneLine, StarterKit.configure(PLAIN)] : [StarterKit.configure({ heading: { levels: [2, 3] } }), Highlight]),
      Placeholder.configure({ placeholder: placeholder ?? 'Écris le texte, ou tape / pour une variable' }),
      Variable,
    ],
    content: single ? titleDoc(value) : value,
    editorProps: {
      attributes: { 'aria-label': label, role: 'textbox', ...(single ? { 'aria-multiline': 'false' } : {}) },
      handleKeyDown: (_, e) => now.current.key(e.key) || (!!single && e.key === 'Enter'),
    },
    onUpdate: ({ editor: e }) => {
      now.current.onChange(read(e))
      const { $from, empty } = e.state.selection
      const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 2), $from.parentOffset, undefined, ' ')
      if (!empty || !e.isFocused || !/(^|\s)\/$/.test(before)) return setMenu(null)
      const c = e.view.coordsAtPos($from.pos)
      const up = c.bottom + 300 > window.innerHeight && c.top > 300
      setIndex(0)
      setMenu({ x: Math.max(8, Math.min(c.left - 8, window.innerWidth - 270)), y: up ? window.innerHeight - c.top + 6 : c.bottom + 6, up })
    },
    onFocus: ({ editor: e }) => now.current.onActive?.(id, e),
    onBlur: () => setMenu(null),
  })

  /** remplace le « / » tapé par la variable */
  const insert = (varId: string) => {
    if (!editor || editor.isDestroyed) return
    const pos = editor.state.selection.from
    const slash = editor.state.doc.textBetween(Math.max(0, pos - 1), pos) === '/'
    editor
      .chain()
      .focus()
      .deleteRange({ from: slash ? pos - 1 : pos, to: pos })
      .insertContent([{ type: 'variable', attrs: { id: varId } }, { type: 'text', text: ' ' }])
      .run()
    setMenu(null)
  }
  const choose = (i: number) => {
    if (i < ids.length && !(ids[i] === RANK && onRank)) return insert(ids[i])
    setMenu(null)
    if (i < ids.length) return onRank!(() => insert(RANK))
    onCreate(insert)
  }

  useEffect(() => {
    now.current = {
      onChange,
      onActive,
      key: (key) => {
        if (!menu) return false
        if (key === 'ArrowDown' || key === 'ArrowUp') setIndex((i) => (i + (key === 'ArrowDown' ? 1 : -1) + ids.length + 1) % (ids.length + 1))
        else if (key === 'Enter' || key === 'Tab') choose(index)
        else if (key === 'Escape') setMenu(null)
        else return false
        return true
      },
    }
  })

  // Échap ferme la liste, pas l'éditeur de modèle
  useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setMenu(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [menu])

  // modifié ailleurs (annulation, variable retirée, autre appareil)
  useEffect(() => {
    if (!editor || editor.isDestroyed || editor.isFocused) return
    const cur = single ? titleText(editor) : editor.isEmpty ? '' : editor.getHTML()
    if (cur !== value) editor.commands.setContent(single ? titleDoc(value) : value, { emitUpdate: false })
  }, [editor, value, single])

  useEffect(() => {
    if (main && editor && !editor.isDestroyed) now.current.onActive?.(id, editor)
  }, [main, id, editor])
  useEffect(() => () => stopDictation(id), [id])

  return (
    <div ref={box} className={`${single ? 'tt-line' : 'prose'} ${className}`}>
      <EditorContent editor={editor} />
      {menu &&
        createPortal(
          <div className="menu tv-menu" role="menu" aria-label="Insérer une variable" style={{ left: menu.x, ...(menu.up ? { bottom: menu.y } : { top: menu.y }) }} onMouseDown={(e) => e.preventDefault()}>
            <p>Insérer une variable</p>
            {ids.map((v, i) => {
              const face = varFace(v, vars)!
              return (
                <button key={v} ref={i === index ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} role="menuitem" className={i === index ? 'on' : ''} style={{ ['--k' as string]: face.color }} onMouseEnter={() => setIndex(i)} onClick={() => choose(i)}>
                  <span className="tv-ico">
                    <face.Icon size={15} />
                  </span>
                  <span>
                    {face.name}
                    {extra(v) && <small>{extra(v)}</small>}
                  </span>
                </button>
              )
            })}
            <button role="menuitem" className={index === ids.length ? 'on' : ''} onMouseEnter={() => setIndex(ids.length)} onClick={() => choose(ids.length)}>
              <span className="tv-ico">
                <Plus size={15} />
              </span>
              Nouvelle variable
            </button>
          </div>,
          document.body,
        )}
    </div>
  )
}
