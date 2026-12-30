import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Check, FilePlus, Film, PanelRightClose, PanelRightOpen, Plus, Repeat, Split, Undo2, X } from 'lucide-react'
import type { Template, TemplateBlock, TemplateVar, Values, VarType } from '../../types'
import { useStore } from '../../store'
import { uid } from '../../uid'
import { toast, useToasts } from '../../notify'
import { useLibrary, type Draft } from '../../library'
import { Modal } from '../../ui'
import { findTemplate, VAR_COLORS } from '../../templates'
import { FILM, MAX_VARS, RANK, blockName, defaultValues, ensureFilm, expand, removeVar, saveVar, setFilm, varToken, varUses } from '../../variables'
import { useIsMobile } from '../../useMobile'
import { BlockEditor } from './BlockEditor'
import { CardPreview } from './CardPreview'
import { FilmPanel } from './FilmPanel'
import { TemplateSettings } from './TemplateSettings'
import { TemplateText } from './TemplateText'
import { VarChip } from './VarChip'
import { VarInput } from './VarInput'
import { VarPanel } from './VarPanel'
import { TplContext, type TemplateContext } from './context'

type Tab = 'model' | 'result' | 'settings'
interface Panel {
  initial: TemplateVar
  isNew: boolean
  lockType?: boolean
  inserting?: boolean
  then?: (id: string) => void
}
type NewBlock = 'empty' | 'media' | 'repeat' | 'optional'

const NEW_BLOCKS: { id: NewBlock; label: string; Icon: typeof FilePlus }[] = [
  { id: 'empty', label: 'Bloc vide', Icon: FilePlus },
  { id: 'media', label: 'Bloc avec film ou série', Icon: Film },
  { id: 'repeat', label: 'Bloc répété', Icon: Repeat },
  { id: 'optional', label: 'Bloc optionnel', Icon: Split },
]

/** Éditeur de modèle : la page est la fiche elle-même, avec ses variables en pastilles */
export default function TemplateEditor({ id, onClose }: { id: string; onClose: () => void }) {
  // on travaille sur une copie : la bibliothèque ne change qu'en enregistrant
  const [start] = useState(() => {
    const draft = useLibrary.getState().draft
    return { draft, t: draft?.template ?? findTemplate(id, useStore.getState().templates) }
  })
  useEffect(() => {
    if (!start.t) onClose()
  }, [start, onClose])
  return start.t ? <Editor start={start.t} draft={start.draft} onClose={onClose} /> : null
}

function Editor({ start, draft, onClose }: { start: Template; draft: Draft | null; onClose: () => void }) {
  const [t, setT] = useState(start)
  const live = useRef(start)
  const [asking, setAsking] = useState(false)
  const mobile = useIsMobile()
  const [tab, setTab] = useState<Tab>('model')
  const [side, setSide] = useState(() => localStorage.getItem('nextscenar-tpl-side') !== 'shut')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [filmPanel, setFilmPanel] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)
  // réponses d'essai : elles ne changent pas celles par défaut
  const [tries, setTries] = useState<Values>({})
  const values = useMemo(() => ({ ...defaultValues(t), ...tries }), [t, tries])

  /* ---------- modifications et annulation ---------- */
  const past = useRef<Template[]>([])
  const last = useRef(0)
  const [canUndo, setCanUndo] = useState(false)
  const change = (fn: (t: Template) => Template, step = false) => {
    const cur = live.current
    const edited = fn(cur)
    if (edited === cur) return
    const next = ensureFilm(edited)
    // une rafale de frappe compte pour une seule étape
    if (step || Date.now() - last.current > 900) {
      past.current = [...past.current.slice(-49), cur]
      setCanUndo(true)
    }
    last.current = step ? 0 : Date.now()
    live.current = next
    setT(next)
  }
  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (!prev) return
    ;(document.activeElement as HTMLElement | null)?.blur()
    last.current = 0
    setCanUndo(past.current.length > 0)
    live.current = prev
    setT(prev)
  }, [])

  /* ---------- enregistrer ou abandonner ---------- */
  const changed = useMemo(() => JSON.stringify(t) !== JSON.stringify(start), [t, start])
  const unsaved = changed || (!!draft && !draft.blank)
  const leave = useCallback(() => {
    // un « Annuler » encore affiché n'aurait plus rien à annuler
    useToasts.setState((s) => ({ list: s.list.filter((x) => x.action?.run !== undo) }))
    onClose()
  }, [undo, onClose])
  const save = () => {
    if (draft || changed) useStore.getState().saveTemplate({ ...t, label: t.label.trim() || 'Nouveau modèle' })
    leave()
    if (draft) toast(<>Modèle « {t.label.trim() || 'Nouveau modèle'} » enregistré</>)
  }
  const tryLeave = useCallback(() => (unsaved ? setAsking(true) : leave()), [unsaved, leave])
  // onglet fermé ou rechargé : le navigateur demande confirmation
  useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  const patchBlock = (blockId: string, patch: Partial<TemplateBlock>) =>
    // seul un réglage est une étape à part ; le texte se regroupe
    change((c) => ({ ...c, blocks: c.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)) }), !('title' in patch || 'content' in patch || 'hint' in patch || 'items' in patch) || 'repeat' in patch)

  /* ---------- variables ---------- */
  const newVar = (type: VarType = 'text', extra: Partial<Panel> = {}) => {
    if (t.vars.length >= MAX_VARS) return void toast(`Un modèle va jusqu’à ${MAX_VARS} variables`)
    const used = t.vars.map((v) => v.color)
    const color = VAR_COLORS.find((c) => !used.includes(c)) ?? VAR_COLORS[t.vars.length % VAR_COLORS.length]
    setPanel({ isNew: true, initial: { id: `v${uid()}`, name: '', type, color, question: '', required: type !== 'bool' }, ...extra })
  }
  const editVar = (varId: string) => {
    const v = t.vars.find((x) => x.id === varId)
    if (v) setPanel({ initial: v, isNew: false })
    else if (varId === FILM) setFilmPanel(true)
    else if (varId === RANK) toast('Le rang se remplit tout seul : 1, 2, 3…')
  }
  const switchFilm = (on: boolean) => {
    const used = varUses(t, FILM).length > 0
    change((c) => setFilm(c, on), true)
    setFilmPanel(false)
    if (on) toast('Le film sera demandé à la création : tape / dans un texte pour écrire son nom')
    else if (used) toast('« Film de la fiche » retiré des textes du modèle', { label: 'Annuler', run: undo }, 6000)
  }
  const onSaveVar = (v: TemplateVar) => {
    change((c) => saveVar(c, v), true)
    // l'essai repart de la nouvelle réponse par défaut
    setTries(({ [v.id]: _old, ...rest }) => (void _old, rest))
    const then = panel?.then
    setPanel(null)
    // une fois le panneau fermé : l'éditeur de texte peut reprendre la main
    if (then) requestAnimationFrame(() => then(v.id))
    else if (panel?.isNew) toast('Variable créée : tape / dans un texte pour l’insérer')
  }
  /** choisi dans la liste des variables */
  const addFilm = () => {
    const then = panel?.then
    setPanel(null)
    if (then) requestAnimationFrame(() => then(FILM))
    else switchFilm(true)
  }
  const onRemoveVar = () => {
    const v = panel!.initial
    change((c) => removeVar(c, v.id), true)
    setPanel(null)
    toast(<>Variable « {v.name} » supprimée</>, { label: 'Annuler', run: undo }, 6000)
  }
  const ctx: TemplateContext = { vars: t.vars, film: t.needsMedia, onEdit: editVar, onCreate: (then) => newVar('text', { inserting: true, then }) }
  const needVar = (type: 'number' | 'bool' | 'media', then: (id: string) => void) => newVar(type, { lockType: true, then })

  /* ---------- blocs ---------- */
  const reveal = (blockId: string) =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-block="${blockId}"]`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      let tries = 0
      // l'éditeur de titre s'installe juste après l'affichage du bloc
      const focus = () => {
        const title = el?.querySelector<HTMLElement>('.tb-title .ProseMirror')
        if (!title) return void (tries++ < 20 && requestAnimationFrame(focus))
        title.focus({ preventScroll: true })
        getSelection()?.selectAllChildren(title)
      }
      focus()
    })
  const addBlock = (kind: NewBlock, after: string) => {
    setAdding(null)
    const put = (extra: Partial<TemplateBlock>) => {
      const block: TemplateBlock = { id: uid(), title: 'Nouveau bloc', content: '', ...extra }
      change((c) => ({ ...c, blocks: c.blocks.toSpliced(after === 'start' ? 0 : after === 'end' ? c.blocks.length : c.blocks.findIndex((b) => b.id === after) + 1, 0, block) }), true)
      reveal(block.id)
    }
    if (kind === 'repeat') {
      const withVar = (varId: string) => put({ title: `Partie ${varToken(RANK)}`, repeat: { varId, asc: true } })
      const n = t.vars.find((v) => v.type === 'number')
      return n ? withVar(n.id) : needVar('number', withVar)
    }
    if (kind === 'optional') {
      const v = t.vars.find((x) => x.type === 'bool')
      const withVar = (varId: string) => put({ showIf: { varId, is: true } })
      return v ? withVar(v.id) : needVar('bool', withVar)
    }
    put(kind === 'media' ? { withMedia: true } : {})
  }
  const duplicate = (b: TemplateBlock) => {
    const copy = { ...structuredClone(b), id: uid(), items: b.items?.map((i) => ({ ...i, id: uid() })) }
    change((c) => ({ ...c, blocks: c.blocks.toSpliced(c.blocks.findIndex((x) => x.id === b.id) + 1, 0, copy) }), true)
    reveal(copy.id)
  }
  const removeBlock = (b: TemplateBlock) => {
    change((c) => ({ ...c, blocks: c.blocks.filter((x) => x.id !== b.id) }), true)
    toast(<>Bloc « {blockName(b.title, t.vars) || 'Sans titre'} » supprimé</>, { label: 'Annuler', run: undo }, 6000)
  }
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    change((c) => {
      const from = c.blocks.findIndex((b) => b.id === active.id)
      const to = c.blocks.findIndex((b) => b.id === over.id)
      return { ...c, blocks: c.blocks.toSpliced(from, 1).toSpliced(to, 0, c.blocks[from]) }
    }, true)
  }

  // Échap : ferme d'abord ce qui est ouvert par-dessus
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (panel || filmPanel || asking || document.querySelector('.scrim.top, .tv-menu')) return
      e.preventDefault()
      e.stopPropagation()
      if (adding) setAdding(null)
      else tryLeave()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [adding, panel, filmPanel, asking, tryLeave])

  const n = expand(t, values).length
  const count = `${n} bloc${n > 1 ? 's' : ''}`
  const showSide = side && !mobile && tab === 'model'
  const preview = <CardPreview template={t} values={values} film={t.needsMedia ? 'Le film choisi' : undefined} />

  return (
    <div className="editor-wrap tpl-editor">
      <motion.div className="editor-scrim" onClick={tryLeave} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div
        className="editor"
        role="dialog"
        aria-label={`Modèle ${t.label}`}
        style={{ ['--cat' as string]: t.color }}
        initial={{ opacity: 0, y: 60, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 300, damping: 32 }}
      >
        <header className="hero tpl-hero">
          <div className="hero-bg none" />
          <div className="tpl-bar">
            <button className="tpl-emo" title="Emoji, couleur et description" onClick={() => setTab('settings')}>
              {t.emoji}
            </button>
            <div className="grow">
              <input className="title-input" aria-label="Nom du modèle" placeholder="Nom du modèle" value={t.label} onChange={(e) => change((c) => ({ ...c, label: e.target.value }))} />
              <span className="hint">{draft ? 'Nouveau modèle, pas encore enregistré' : changed ? 'Modifications pas encore enregistrées' : 'Modèle de fiche'}</span>
            </div>
            <button className="btn ghost icon" title="Annuler la dernière modification" aria-label="Annuler la dernière modification" disabled={!canUndo} onClick={undo}>
              <Undo2 size={17} />
            </button>
            <button className={`btn${mobile ? ' ghost icon' : ''}`} title="Fermer sans enregistrer" aria-label="Annuler" onClick={tryLeave}>
              {mobile ? <X size={18} /> : 'Annuler'}
            </button>
            <button className="btn primary" onClick={save}>
              {!mobile && <Check size={16} />} Enregistrer
            </button>
          </div>
          <div className="tpl-tabs">
            <div className="segmented" role="tablist">
              {([['model', 'Modèle'], ['result', 'Fiche obtenue'], ['settings', 'Réglages']] as const).map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                  {label}
                </button>
              ))}
            </div>
            <span className="grow" />
            {!mobile && tab === 'model' && (
              <button
                className="btn ghost sm"
                aria-expanded={side}
                onClick={() => {
                  localStorage.setItem('nextscenar-tpl-side', side ? 'shut' : 'open')
                  setSide(!side)
                }}
              >
                {side ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />} Aperçu
              </button>
            )}
          </div>
        </header>

        <div className={`tpl-grid${showSide ? ' with-side' : ''}`}>
          <div className="tpl-scroll">
            <div className="tpl-page">
              {/* gardé en place d'un onglet à l'autre : les textes ne sont pas rechargés */}
              <div hidden={tab !== 'model'}>
                <TplContext value={ctx}>
                  <TemplateText single id={`${t.id}-name`} value={t.title} label="Titre des fiches créées" placeholder="Titre des fiches (facultatif)" className="tpl-title" onChange={(title) => change((c) => ({ ...c, title }))} />
                  <div className="tpl-vars">
                    <b>Variables</b>
                    {t.needsMedia && <VarChip id={FILM} vars={t.vars} onClick={() => editVar(FILM)} />}
                    {t.vars.map((v) => (
                      <VarChip key={v.id} id={v.id} vars={t.vars} onClick={() => editVar(v.id)} />
                    ))}
                    <button className="btn sm" onClick={() => newVar()}>
                      <Plus size={14} /> Nouvelle variable
                    </button>
                    <span className="hint">
                      {t.vars.length} sur {MAX_VARS}
                    </span>
                  </div>

                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                    <SortableContext items={t.blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                      {t.blocks.map((b, i) => (
                        <div key={b.id}>
                          <BlockEditor
                            block={b}
                            index={i}
                            onChange={(patch) => patchBlock(b.id, patch)}
                            onDuplicate={() => duplicate(b)}
                            onRemove={t.blocks.length > 1 ? () => removeBlock(b) : undefined}
                            onNeedVar={needVar}
                          />
                          {i < t.blocks.length - 1 && <Add open={adding === b.id} onOpen={() => setAdding(adding === b.id ? null : b.id)} onPick={(k) => addBlock(k, b.id)} />}
                        </div>
                      ))}
                    </SortableContext>
                  </DndContext>
                  <Add big open={adding === 'end'} onOpen={() => setAdding(adding === 'end' ? null : 'end')} onPick={(k) => addBlock(k, 'end')} />
                </TplContext>
              </div>
              {tab === 'result' && (
                <>
                  <p className="hint tpl-count">{count}</p>
                  {preview}
                </>
              )}
              {tab === 'settings' && <TemplateSettings t={t} onFilm={switchFilm} onChange={(patch, step) => change((c) => ({ ...c, ...patch }), step)} />}
            </div>
          </div>
          {showSide && (
            <aside className="tpl-side">
              <h4>
                Fiche obtenue <span>{count}</span>
              </h4>
              {preview}
            </aside>
          )}
        </div>

        {tab !== 'settings' && t.vars.length > 0 && (
          <div className="tpl-try">
            <b>Essayer avec</b>
            <div className="tpl-try-list">
              {t.vars.map((v) => (
                <div key={v.id}>
                  <VarChip id={v.id} vars={t.vars} onClick={() => editVar(v.id)} />
                  <VarInput v={v} value={values[v.id]} onChange={(x) => setTries((all) => ({ ...all, [v.id]: x }))} />
                </div>
              ))}
            </div>
          </div>
        )}
      </motion.div>
      <AnimatePresence>
        {panel && <VarPanel key={panel.initial.id} template={t} {...panel} onFilm={t.needsMedia ? undefined : addFilm} onSave={onSaveVar} onRemove={onRemoveVar} onClose={() => setPanel(null)} />}
        {asking && (
          <Modal key="ask" width={440} onClose={() => setAsking(false)}>
            <div className="modal-head">
              <h2>{draft ? 'Garder ce nouveau modèle ?' : 'Garder tes modifications ?'}</h2>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0 }}>{draft ? 'Il n’est pas encore enregistré : sans ça, il sera perdu.' : 'Sans enregistrer, le modèle reste comme avant.'}</p>
              <div className="nc-foot tpl-ask">
                <button className="btn ghost danger" onClick={leave}>
                  Ne pas garder
                </button>
                <button className="btn" onClick={() => setAsking(false)}>
                  Continuer
                </button>
                <button className="btn primary" autoFocus onClick={save}>
                  Enregistrer
                </button>
              </div>
            </div>
          </Modal>
        )}
        {filmPanel && <FilmPanel key="film" template={t} onRemove={() => switchFilm(false)} onClose={() => setFilmPanel(false)} />}
      </AnimatePresence>
    </div>
  )
}

/** « Insérer ici » entre deux blocs, ou grand bouton en bas : propose les quatre sortes de blocs */
function Add({ open, big, onOpen, onPick }: { open: boolean; big?: boolean; onOpen: () => void; onPick: (k: NewBlock) => void }) {
  return (
    <div className={`tb-add${big ? ' big' : ''}`}>
      <button className={big ? 'add-section' : 'tb-insert'} aria-expanded={open} onClick={onOpen}>
        <Plus size={big ? 16 : 14} /> {big ? 'Ajouter un bloc' : 'Insérer ici'}
      </button>
      {open && (
        <div className="tb-kinds" role="group" aria-label="Quel bloc ajouter ?">
          {NEW_BLOCKS.map((k) => (
            <button key={k.id} onClick={() => onPick(k.id)}>
              <k.Icon size={16} /> {k.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
