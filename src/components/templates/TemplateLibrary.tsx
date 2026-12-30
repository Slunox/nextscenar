import { useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, CopyPlus, Download, Eye, EyeOff, FilePlus, FileText, GripVertical, RotateCcw, Trash2, Upload, X } from 'lucide-react'
import type { Card, Template } from '../../types'
import { useStore } from '../../store'
import { uid } from '../../uid'
import { toast } from '../../notify'
import { TEMPLATE_COLORS, isBuiltin } from '../../templates'
import { addTemplate, type NewTemplate } from '../../addTemplate'
import { cardLook, editTemplate, useRemovedTemplates, useTemplates } from '../../library'
import { downloadTemplate, readTemplateFile } from '../../templateFile'
import { SaveAsTemplate } from './SaveAsTemplate'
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
  const removed = useRemovedTemplates()
  const saved = useStore((s) => s.templates)
  const hidden = useStore((s) => s.templatePrefs.hidden)
  const setPrefs = useStore((s) => s.setTemplatePrefs)
  const cards = useStore((s) => s.cards)
  const [pick, setPick] = useState<'template' | 'card' | null>(null)
  const [from, setFrom] = useState<Card | null>(null)
  const file = useRef<HTMLInputElement>(null)

  const importFile = async (f: File) => {
    try {
      const t = readTemplateFile(await f.text())
      addTemplate(t)
      toast(<>Modèle « {t.label} » importé : enregistre-le pour le garder</>)
    } catch {
      toast('❌ Ce fichier n’est pas un modèle NextScenar')
    }
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = templates.map((t) => t.id)
    const from = ids.indexOf(active.id as string)
    setPrefs({ order: ids.toSpliced(from, 1).toSpliced(ids.indexOf(over.id as string), 0, ids[from]) })
  }

  /** remet des modèles d'origine, proposés à la création même s'ils étaient masqués */
  const restore = (ids: string[]) => {
    const { removed = [], hidden } = useStore.getState().templatePrefs
    setPrefs({ removed: removed.filter((x) => !ids.includes(x)), hidden: hidden.filter((x) => !ids.includes(x)) })
  }
  const remove = (t: Template) => {
    if (!isBuiltin(t.id)) return drop(t)
    setPrefs({ removed: [...(useStore.getState().templatePrefs.removed ?? []), t.id] })
    toast(<>Modèle « {t.label} » supprimé</>, {
      label: 'Annuler',
      run: () => setPrefs({ removed: useStore.getState().templatePrefs.removed?.filter((x) => x !== t.id) }),
    }, 6000)
  }

  /** efface un modèle créé, ou les changements faits à un modèle d'origine */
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
          <button className="btn ghost sm icon" style={{ marginLeft: 0 }} aria-label="Retour" onClick={() => setPick(null)}>
            <ArrowLeft size={16} />
          </button>
        )}
        <h2>{pick === 'card' ? 'Partir de quelle fiche ?' : pick ? 'Partir de quel modèle ?' : 'Mes modèles'}</h2>
        <button className="btn ghost icon" aria-label="Fermer" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <p className="modal-sub">{pick === 'card' ? 'Ses blocs servent de départ : la fiche ne change pas.' : pick ? 'Il est copié : l’original ne change pas.' : 'Modifier un modèle ne change jamais les fiches déjà créées.'}</p>
      <div className="modal-body">
        {pick === 'card' ? (
          <div className="tpl-pick">
            {cards.map((c) => (
              <button key={c.id} onClick={() => setFrom(c)}>
                <span>{cardLook(c).emoji}</span>
                <b>
                  {c.title}
                  <small>
                    {c.sections.length} bloc{c.sections.length > 1 ? 's' : ''}
                  </small>
                </b>
              </button>
            ))}
          </div>
        ) : pick ? (
          <div className="tpl-pick">
            {templates.map((t) => (
              <button key={t.id} onClick={() => (setPick(null), addTemplate(copyOf(t)))}>
                <span>{t.emoji}</span>
                <b>{t.label}</b>
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="tpl-starts">
              <Start Icon={FilePlus} label="Partir de zéro" hint="Une page blanche" onClick={() => addTemplate(blank(templates.length), true)} />
              {templates.length > 0 && <Start Icon={CopyPlus} label="Depuis un modèle" hint="Copier puis adapter" onClick={() => setPick('template')} />}
              {cards.length > 0 && <Start Icon={FileText} label="Depuis une fiche" hint="Reprendre ses blocs" onClick={() => setPick('card')} />}
              <Start Icon={Upload} label="Importer un fichier" hint="Un modèle reçu" onClick={() => file.current?.click()} />
              <input
                ref={file}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  // le même fichier doit pouvoir être choisi deux fois de suite
                  e.target.value = ''
                  if (f) void importFile(f)
                }}
              />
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
                      onReset={() => drop(t)}
                      onRemove={() => remove(t)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
            {removed.length > 0 && (
              <section className="tpl-removed" aria-label="Modèles d’origine supprimés">
                <span className="hint">Modèles d’origine supprimés. Clique pour les remettre :</span>
                <div>
                  {removed.map((t) => (
                    <button key={t.id} className="btn sm" title="Remettre ce modèle" onClick={() => restore([t.id])}>
                      <RotateCcw size={13} /> {t.emoji} {t.label}
                    </button>
                  ))}
                  {removed.length > 1 && (
                    <button className="btn ghost sm" onClick={() => restore(removed.map((t) => t.id))}>
                      Tout remettre
                    </button>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </div>
      <AnimatePresence>
        {from && (
          <SaveAsTemplate
            card={from}
            onClose={() => {
              setFrom(null)
              setPick(null)
            }}
          />
        )}
      </AnimatePresence>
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

function Tile({ t, hidden, state, onHide, onCopy, onReset, onRemove }: { t: Template; hidden: boolean; state: keyof typeof STATE; onHide: () => void; onCopy: () => void; onReset: () => void; onRemove: () => void }) {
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
        <button className="btn ghost sm icon" title="Exporter en fichier" onClick={() => downloadTemplate(t)}>
          <Download size={14} />
        </button>
        {state === 'edited' && (
          <button className="btn ghost sm icon" title="Revenir à l’original" onClick={onReset}>
            <RotateCcw size={14} />
          </button>
        )}
        <button className="btn ghost sm icon danger" title="Supprimer le modèle" onClick={onRemove}>
          <Trash2 size={14} />
        </button>
      </div>
    </article>
  )
}
