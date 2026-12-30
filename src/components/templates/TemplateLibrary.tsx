import { useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, CopyPlus, Eye, EyeOff, FilePlus, GripVertical, RotateCcw, Trash2, X } from 'lucide-react'
import type { Template } from '../../types'
import { useStore } from '../../store'
import { uid } from '../../uid'
import { toast } from '../../notify'
import { TEMPLATE_COLORS, isBuiltin } from '../../templates'
import { addTemplate, type NewTemplate } from '../../addTemplate'
import { editTemplate, useTemplates } from '../../library'
import { Modal } from '../../ui'

const blank = (n: number): NewTemplate => ({
  label: 'Nouveau modèle',
  emoji: '✨',
  color: TEMPLATE_COLORS[n % TEMPLATE_COLORS.length],
  description: '',
  needsMedia: false,
  title: '',
  vars: [],
  blocks: [{ id: uid(), title: 'Intro', content: '' }],
  checklist: [],
  tags: [],
})
const copyOf = ({ id: _id, updatedAt: _at, ...t }: Template) => (void _id, void _at, { ...t, label: `${t.label} (copie)` })

/** Bibliothèque de modèles : ouvrir, créer, ranger, masquer */
export default function TemplateLibrary({ onClose }: { onClose: () => void }) {
  const templates = useTemplates()
  const saved = useStore((s) => s.templates)
  const hidden = useStore((s) => s.templatePrefs.hidden)
  const setPrefs = useStore((s) => s.setTemplatePrefs)
  const [pick, setPick] = useState(false)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = templates.map((t) => t.id)
    const from = ids.indexOf(active.id as string)
    setPrefs({ order: ids.toSpliced(from, 1).toSpliced(ids.indexOf(over.id as string), 0, ids[from]) })
  }

  const drop = (t: Template) => {
    const st = useStore.getState()
    const prefs = st.templatePrefs
    st.dropTemplate(t.id)
    toast(isBuiltin(t.id) ? <>« {t.label} » est revenu à l’original</> : <>Modèle « {t.label} » supprimé</>, {
      label: 'Annuler',
      run: () => {
        useStore.getState().saveTemplate(t)
        if (prefs.hidden.includes(t.id)) useStore.getState().setTemplatePrefs({ hidden: prefs.hidden })
      },
    }, 6000)
  }

  return (
    <Modal onClose={onClose} width={1040}>
      <div className="modal-head">
        {pick && (
          <button className="btn ghost sm icon" style={{ marginLeft: 0 }} aria-label="Retour" onClick={() => setPick(false)}>
            <ArrowLeft size={16} />
          </button>
        )}
        <h2>{pick ? 'Partir de quel modèle ?' : 'Mes modèles'}</h2>
        <button className="btn ghost icon" aria-label="Fermer" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <p className="modal-sub">{pick ? 'Il est copié : l’original ne change pas.' : 'Modifier un modèle ne change jamais les fiches déjà créées.'}</p>
      <div className="modal-body">
        {pick ? (
          <div className="tpl-pick">
            {templates.map((t) => (
              <button key={t.id} onClick={() => (setPick(false), addTemplate(copyOf(t)))}>
                <span>{t.emoji}</span>
                <b>{t.label}</b>
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="tpl-starts">
              <Start Icon={FilePlus} label="Partir de zéro" hint="Une page blanche" onClick={() => addTemplate(blank(templates.length))} />
              <Start Icon={CopyPlus} label="Depuis un modèle" hint="Copier puis adapter" onClick={() => setPick(true)} />
            </div>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={templates.map((t) => t.id)} strategy={rectSortingStrategy}>
                <div className="tpl-tiles">
                  {templates.map((t) => (
                    <Tile
                      key={t.id}
                      t={t}
                      hidden={hidden.includes(t.id)}
                      state={!isBuiltin(t.id) ? 'mine' : saved[t.id] && !('gone' in saved[t.id]) ? 'edited' : 'original'}
                      onHide={() => setPrefs({ hidden: hidden.includes(t.id) ? hidden.filter((x) => x !== t.id) : [...hidden, t.id] })}
                      onCopy={() => addTemplate(copyOf(t))}
                      onDrop={() => drop(t)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </>
        )}
      </div>
    </Modal>
  )
}

function Start({ Icon, label, hint, onClick }: { Icon: typeof FilePlus; label: string; hint: string; onClick: () => void }) {
  return (
    <button onClick={onClick}>
      <span className="tv-ico">
        <Icon size={16} />
      </span>
      <span>
        <b>{label}</b>
        <small>{hint}</small>
      </span>
    </button>
  )
}

const STATE = { mine: 'Créé par toi', edited: 'Modifié', original: 'D’origine' } as const

function Tile({ t, hidden, state, onHide, onCopy, onDrop }: { t: Template; hidden: boolean; state: keyof typeof STATE; onHide: () => void; onCopy: () => void; onDrop: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: t.id })
  return (
    <article ref={setNodeRef} className={`tpl-tile${hidden ? ' off' : ''}${isDragging ? ' dragging' : ''}`} style={{ ['--c' as string]: t.color, transform: CSS.Translate.toString(transform), transition }}>
      <button className="tpl-open" aria-label={`Modifier ${t.label}`} onClick={() => editTemplate(t.id)} />
      <div className="tpl-tile-top">
        <span className="tpl-emo">{t.emoji}</span>
        <button ref={setActivatorNodeRef} className="btn ghost sm icon tb-grip" title="Glisser pour ranger" {...attributes} {...listeners} aria-label={`Déplacer ${t.label}`}>
          <GripVertical size={15} />
        </button>
      </div>
      <h3>{t.label || 'Sans nom'}</h3>
      <p>{t.description}</p>
      <div className="tpl-strip" aria-hidden="true">
        {t.blocks.map((b) => (
          <i key={b.id} className={b.repeat ? 'rep' : b.showIf ? 'opt' : ''} />
        ))}
      </div>
      <div className="tpl-tile-foot">
        <span className="tpl-tag">
          {t.vars.length ? `${t.vars.length} variable${t.vars.length > 1 ? 's' : ''}` : `${t.blocks.length} bloc${t.blocks.length > 1 ? 's' : ''}`}
        </span>
        <span className="tpl-tag">{hidden ? 'Masqué' : STATE[state]}</span>
        <span className="grow" />
        <button className="btn ghost sm icon" title={hidden ? 'Afficher à la création' : 'Masquer à la création'} onClick={onHide}>
          {hidden ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
        <button className="btn ghost sm icon" title="Dupliquer" onClick={onCopy}>
          <CopyPlus size={14} />
        </button>
        {state === 'edited' && (
          <button className="btn ghost sm icon" title="Revenir à l’original" onClick={onDrop}>
            <RotateCcw size={14} />
          </button>
        )}
        {state === 'mine' && (
          <button className="btn ghost sm icon danger" title="Supprimer le modèle" onClick={onDrop}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </article>
  )
}
