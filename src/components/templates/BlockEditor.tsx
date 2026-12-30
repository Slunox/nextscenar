import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Editor } from '@tiptap/react'
import { Braces, CopyPlus, Film, GripVertical, ListPlus, Repeat, Split, Trash2, X } from 'lucide-react'
import type { TemplateBlock, TemplateVar } from '../../types'
import { RANK, varToken } from '../../variables'
import { uid } from '../../uid'
import { SectionRail } from '../editor/SectionRail'
import { EditorToolbar } from '../editor/EditorToolbar'
import { TemplateText } from './TemplateText'
import { useTpl } from './context'

/** Ajoute le rang au titre d'un bloc qu'on répète : sans lui, tous porteraient le même */
const withRank = (title: string) => (title.includes(varToken(RANK)) ? title : `${title.trim()} ${varToken(RANK)}`.trim())

/** Bloc d'un modèle : comme une section de fiche, avec ses variables, sa répétition et sa condition */
export function BlockEditor({
  block,
  index,
  onChange,
  onDuplicate,
  onRemove,
  onNeedVar,
}: {
  block: TemplateBlock
  index: number
  onChange: (patch: Partial<TemplateBlock>) => void
  onDuplicate: () => void
  /** absent sur le dernier bloc : un modèle en garde au moins un */
  onRemove?: () => void
  /** aucune variable du bon type : on en crée une, puis on l'utilise */
  onNeedVar: (type: 'number' | 'bool' | 'media', then: (id: string) => void) => void
}) {
  const { vars } = useTpl()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: block.id })
  const items = block.items ?? []
  const [target, setTarget] = useState<{ id: string; editor: Editor } | null>(null)
  const active = target && !target.editor.isDestroyed ? target : null
  const onActive = (id: string, editor: Editor) => setTarget({ id, editor })

  const numbers = vars.filter((v) => v.type === 'number')
  const conditions = vars.filter((v) => v.type === 'bool' || v.type === 'choice')
  const medias = vars.filter((v) => v.type === 'media')
  const cond = block.showIf && vars.find((v) => v.id === block.showIf!.varId)

  const repeat = (varId: string) => onChange({ repeat: { varId, asc: block.repeat?.asc }, title: withRank(block.title) })
  /** le rang n'existe que dans un bloc répété : l'insérer ailleurs répète le bloc */
  const onRank = block.repeat
    ? undefined
    : (then: () => void) => {
        const start = (varId: string) => {
          onChange({ repeat: { varId, asc: true } })
          then()
        }
        if (numbers.length) start(numbers[0].id)
        else onNeedVar('number', start)
      }
  const condition = (v: Pick<TemplateVar, 'id' | 'type' | 'options'>) => onChange({ showIf: { varId: v.id, is: v.type === 'choice' ? v.options?.[0] : true } })
  const setItem = (id: string, content: string) => onChange({ items: items.map((i) => (i.id === id ? { ...i, content } : i)) })
  const setItems = (list: typeof items) => onChange({ items: list.length ? list : undefined })

  const insertVar = () => {
    const e = active?.editor
    if (!e) return
    // un « / » tapé ouvre la liste au curseur
    e.chain().focus().run()
    const { $from } = e.state.selection
    const before = $from.parent.textBetween(Math.max(0, $from.parentOffset - 1), $from.parentOffset, undefined, 'x')
    e.commands.insertContent(before && before !== ' ' ? ' /' : '/')
  }

  return (
    <div ref={setNodeRef} data-block={block.id} className={`tb${isDragging ? ' dragging' : ''}${block.repeat ? ' repeated' : ''}${block.showIf ? ' optional' : ''}`} style={{ transform: CSS.Translate.toString(transform), transition }}>
      {block.repeat && (
        <div className="tb-cap rep">
          <Repeat size={14} /> Répété
          <select className="select" aria-label="Nombre de répétitions" value={block.repeat.varId} onChange={(e) => repeat(e.target.value)}>
            {numbers.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          fois,
          <select className="select" aria-label="Ordre des répétitions" value={block.repeat.asc ? 'asc' : 'desc'} onChange={(e) => onChange({ repeat: { ...block.repeat!, asc: e.target.value === 'asc' } })}>
            <option value="desc">du dernier au premier</option>
            <option value="asc">du premier au dernier</option>
          </select>
        </div>
      )}
      {block.showIf && (
        <div className="tb-cap opt">
          <Split size={14} /> Seulement si
          <select className="select" aria-label="Variable de la condition" value={block.showIf.varId} onChange={(e) => condition(conditions.find((v) => v.id === e.target.value)!)}>
            {conditions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          est
          {cond?.type === 'choice' ? (
            <select className="select" aria-label="Réponse attendue" value={String(block.showIf.is)} onChange={(e) => onChange({ showIf: { ...block.showIf!, is: e.target.value } })}>
              {cond.options?.map((o) => <option key={o}>{o}</option>)}
            </select>
          ) : (
            <select className="select" aria-label="Réponse attendue" value={block.showIf.is === false ? 'non' : 'oui'} onChange={(e) => onChange({ showIf: { ...block.showIf!, is: e.target.value === 'oui' } })}>
              <option>oui</option>
              <option>non</option>
            </select>
          )}
        </div>
      )}
      <article className={`section${block.spoiler ? ' spoiler' : ''}${block.tone ? ` tone-${block.tone}` : ''}`}>
        <SectionRail section={block} index={index} onChange={onChange} />
        <div className="section-head">
          <TemplateText single id={`${block.id}-title`} value={block.title} rank onRank={onRank} label="Titre du bloc" placeholder="Titre du bloc" className="tb-title" onChange={(title) => onChange({ title })} />
          {block.spoiler && <span className="spoiler-tag">Spoiler</span>}
          <div className="section-tools">
            <button ref={setActivatorNodeRef} className="btn ghost sm icon tb-grip" title="Glisser pour déplacer (au clavier : Espace puis les flèches)" {...attributes} {...listeners} aria-label="Déplacer le bloc">
              <GripVertical size={15} />
            </button>
            <button className="btn ghost sm icon" title="Dupliquer le bloc" onClick={onDuplicate}>
              <CopyPlus size={14} />
            </button>
            <button className="btn ghost sm icon danger" title={onRemove ? 'Supprimer le bloc' : 'Un modèle garde au moins un bloc'} aria-label="Supprimer le bloc" disabled={!onRemove} onClick={onRemove}>
              <Trash2 size={14} />
            </button>
          </div>
        </div>
        <input className="tb-hint" aria-label="Consigne du bloc" placeholder="Consigne : ce qu’il faut écrire ici (facultatif)" value={block.hint ?? ''} onChange={(e) => onChange({ hint: e.target.value || undefined })} />

        {(block.withMedia || block.mediaVar) && (
          <div className="tb-media">
            <Film size={15} />
            <select
              className="select"
              aria-label="Film ou série du bloc"
              value={block.mediaVar ?? ''}
              onChange={(e) => {
                const id = e.target.value
                if (id === '+') onNeedVar('media', (varId) => onChange({ mediaVar: varId, withMedia: true }))
                else onChange({ mediaVar: id || undefined, withMedia: true })
              }}
            >
              <option value="">Film ou série à lier dans la fiche</option>
              {medias.map((v) => (
                <option key={v.id} value={v.id}>
                  Repris de la variable « {v.name} »
                </option>
              ))}
              <option value="+">Demander le film à la création…</option>
            </select>
            <button className="btn ghost sm icon" title="Retirer le film du bloc" onClick={() => onChange({ withMedia: undefined, mediaVar: undefined })}>
              <X size={14} />
            </button>
          </div>
        )}

        {active && <EditorToolbar key={active.id} id={active.id} editor={active.editor} ids={[block.id, ...items.map((i) => i.id)]} />}
        <TemplateText main id={block.id} value={block.content} rank onRank={onRank} label="Texte du bloc" onChange={(content) => onChange({ content })} onActive={onActive} />
        {items.length > 0 && (
          <div className="subs">
            {items.map((i) => (
              <div key={i.id} className="sub">
                <div className="sub-row">
                  <TemplateText id={i.id} value={i.content} rank onRank={onRank} label="Texte du sous-bloc" placeholder="Texte du sous-bloc (peut rester vide)" onChange={(content) => setItem(i.id, content)} onActive={onActive} />
                  <div className="section-tools">
                    <button className="btn ghost sm icon danger" title="Supprimer le sous-bloc" onClick={() => setItems(items.filter((x) => x.id !== i.id))}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="tb-opts">
          <button aria-pressed={!!block.repeat} onClick={() => (block.repeat ? onChange({ repeat: undefined }) : numbers.length ? repeat(numbers[0].id) : onNeedVar('number', repeat))}>
            <Repeat size={14} /> Répéter
          </button>
          <button aria-pressed={!!block.showIf} onClick={() => (block.showIf ? onChange({ showIf: undefined }) : conditions.length ? condition(conditions[0]) : onNeedVar('bool', (id) => condition({ id, type: 'bool' })))}>
            <Split size={14} /> Optionnel
          </button>
          {!block.withMedia && !block.mediaVar && (
            <button onClick={() => onChange({ withMedia: true })}>
              <Film size={14} /> Film / série
            </button>
          )}
          <button onClick={() => setItems([...items, { id: uid(), content: '' }])}>
            <ListPlus size={14} /> Sous-bloc
          </button>
          <button onMouseDown={(e) => e.preventDefault()} onClick={insertVar}>
            <Braces size={14} /> Variable
          </button>
        </div>
      </article>
    </div>
  )
}
