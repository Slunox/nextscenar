import { useState } from 'react'
import { ArrowDown, ArrowUp, Calendar, Film, Plus, Trash2, X } from 'lucide-react'
import type { Template, TemplateVar, VarType, VarValue } from '../../types'
import { MAX_OPTIONS, checkVar, defaultValue, drivesBlock, varUses, type VarError } from '../../variables'
import { Modal, Switch } from '../../ui'
import { VarInput } from './VarInput'
import { VAR_TYPES } from './context'

const FRESH: Record<VarType, Partial<TemplateVar>> = {
  number: { quick: [3, 5, 10], min: 1, max: 30, free: true, def: 5 },
  text: {},
  choice: { options: ['', ''] },
  bool: { def: true },
  date: {},
  media: {},
}

/** Création et réglage d'une variable : le brouillon n'est appliqué au modèle qu'à l'enregistrement */
export function VarPanel({
  template,
  initial,
  isNew,
  lockType,
  inserting,
  onFilm,
  onSave,
  onRemove,
  onClose,
}: {
  template: Template
  initial: TemplateVar
  isNew: boolean
  /** créée pour piloter un bloc : son type est imposé */
  lockType?: boolean
  inserting?: boolean
  /** absent si la fiche porte déjà sur un film */
  onFilm?: () => void
  onSave: (v: TemplateVar) => void
  onRemove: () => void
  onClose: () => void
}) {
  const [v, setV] = useState<TemplateVar>(() => (isNew && initial.type !== 'text' ? { ...initial, ...FRESH[initial.type] } : initial))
  const [autoQuestion, setAutoQuestion] = useState(isNew && !initial.question)
  const [error, setError] = useState<VarError | null>(null)
  // « Film de la fiche » se choisit comme un type, mais l'appli s'occupe de tout le reste
  const [film, setFilm] = useState(false)
  const [removing, setRemoving] = useState(false)
  const set = (patch: Partial<TemplateVar>) => {
    setV({ ...v, ...patch })
    setError(null)
  }
  const drives = drivesBlock(template, v.id)
  const locked = lockType || (!isNew && drives)
  const type = VAR_TYPES.find((t) => t.id === v.type)!
  const uses = varUses(template, v.id)
  const quick = v.quick ?? []
  const options = v.options ?? []

  const setType = (t: VarType) => {
    setFilm(false)
    if (t === v.type) return
    const { id, name, color, question, required } = v
    set({ id, name, color, question, required, quick: undefined, min: undefined, max: undefined, options: undefined, free: undefined, today: undefined, mediaType: undefined, example: undefined, def: undefined, type: t, ...FRESH[t] })
  }

  const save = () => {
    const err = checkVar(v, template)
    if (err) {
      setError(err)
      document.querySelector<HTMLElement>(`.vp [data-field="${err.field}"] input`)?.focus()
      return
    }
    const name = v.name.trim()
    const out: TemplateVar = { ...v, name, question: v.question.trim() || `${name} ?`, options: v.type === 'choice' ? options.map((o) => o.trim()) : undefined }
    // la réponse par défaut suit la liste ; un nombre qui répète un bloc en a toujours une
    if (out.type === 'choice' && out.def !== undefined && !out.free && !out.options!.includes(out.def as string)) out.def = undefined
    if (out.type === 'number' && out.def === undefined && (drives || lockType)) out.def = quick[0] ?? out.min ?? 1
    onSave(JSON.parse(JSON.stringify(out)) as TemplateVar)
  }

  if (removing)
    return (
      <Modal side onClose={onClose}>
        <div className="vp" style={{ ['--k' as string]: v.color }}>
          <div className="modal-head">
            <h2>Supprimer « {initial.name} » ?</h2>
          </div>
          <div className="vp-body">
            <p>Cette variable sert à {uses.length > 1 ? `ces ${uses.length} endroits` : 'cet endroit'}. Elle en sera retirée, le reste du texte ne bouge pas.</p>
            <ul className="vp-uses">
              {uses.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
            {drives && <p>Les blocs qu’elle pilote restent, mais ne seront plus répétés ni optionnels.</p>}
            <p className="hint">Les fiches déjà créées ne changent pas.</p>
          </div>
          <div className="vp-foot">
            <button className="btn ghost" onClick={() => setRemoving(false)}>
              Retour
            </button>
            <span className="grow" />
            <button className="btn vp-del" onClick={onRemove}>
              <Trash2 size={15} /> Supprimer
            </button>
          </div>
        </div>
      </Modal>
    )

  return (
    <Modal side onClose={onClose}>
      <form
        className="vp"
        style={{ ['--k' as string]: film ? '#ff8a3d' : v.color }}
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (film) onFilm!()
          else save()
        }}
      >
        <div className="modal-head">
          <span className="tv-ico">
            {film ? <Film size={16} /> : <type.Icon size={16} />}
          </span>
          <h2>{isNew ? 'Nouvelle variable' : 'Régler la variable'}</h2>
          <button type="button" className="btn ghost icon" aria-label="Fermer" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="vp-body">
          <label className="field" data-field="name">
            <span className="label">Nom</span>
            <input
              className="input"
              autoFocus={isNew}
              maxLength={30}
              placeholder="Ex. Invité"
              value={film ? 'Film de la fiche' : v.name}
              disabled={film}
              onChange={(e) => set({ name: e.target.value, ...(autoQuestion && { question: e.target.value ? `${e.target.value} ?` : '' }) })}
            />
          </label>

          <div className="field">
            <span className="label">Type de réponse</span>
            <div className="vp-types" role="radiogroup" aria-label="Type de réponse">
              {VAR_TYPES.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={!film && v.type === t.id} disabled={locked && v.type !== t.id} onClick={() => setType(t.id)}>
                  <span className="tv-ico">
                    <t.Icon size={16} />
                  </span>
                  {t.label}
                </button>
              ))}
              {isNew && !lockType && onFilm && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={film}
                  className="wide"
                  style={{ ['--k' as string]: '#ff8a3d' }}
                  onClick={() => {
                    setFilm(true)
                    setError(null)
                  }}
                >
                  <span className="tv-ico">
                    <Film size={16} />
                  </span>
                  <span>
                    Film de la fiche
                    <small>Le film ou la série dont parle la vidéo</small>
                  </span>
                </button>
              )}
            </div>
            <span className="hint">{film ? 'Demandé à la création : la fiche prend son affiche et ses infos, et son nom s’écrit là où tu mets la variable.' : locked ? 'Le type est bloqué, car cette variable pilote un bloc du modèle.' : type.hint}</span>
          </div>

          {!film && (
            <>
              <label className="field">
                <span className="label">Question posée à la création</span>
                <input
                  className="input"
                  placeholder="Ex. Qui est l’invité ?"
                  value={v.question}
                  onChange={(e) => {
                    setAutoQuestion(false)
                    set({ question: e.target.value })
                  }}
                />
              </label>

              {v.type === 'number' && (
                <>
                  <div className="field" data-field="options">
                    <span className="label">Boutons rapides</span>
                    <div className="vp-quick">
                      {quick.map((n, i) => (
                        <span key={i}>
                          <input type="number" aria-label={`Bouton ${i + 1}`} value={Number.isNaN(n) ? '' : n} onChange={(e) => set({ quick: quick.map((x, k) => (k === i ? (e.target.value === '' ? NaN : Number(e.target.value)) : x)) })} />
                          <button type="button" aria-label={`Retirer le bouton ${n}`} onClick={() => set({ quick: quick.filter((_, k) => k !== i) })}>
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                      {quick.length < 6 && (
                        <button type="button" className="btn icon" aria-label="Ajouter un bouton" onClick={() => set({ quick: [...quick, Math.min(v.max ?? 30, Math.max(0, ...quick) + 1)] })}>
                          <Plus size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="vp-duo" data-field="min">
                    <label className="field">
                      <span className="label">Minimum</span>
                      <input className="input" type="number" value={v.min ?? ''} onChange={(e) => set({ min: e.target.value === '' ? undefined : Number(e.target.value) })} />
                    </label>
                    <label className="field">
                      <span className="label">Maximum</span>
                      <input className="input" type="number" value={v.max ?? ''} onChange={(e) => set({ max: e.target.value === '' ? undefined : Number(e.target.value) })} />
                    </label>
                  </div>
                  <Option label="Autoriser un autre nombre" hint="Pour un top 7, par exemple" on={!!v.free} onChange={(free) => set({ free })} />
                </>
              )}

              {v.type === 'text' && (
                <label className="field">
                  <span className="label">Exemple affiché dans le champ</span>
                  <input className="input" placeholder="films de SF" value={v.example ?? ''} onChange={(e) => set({ example: e.target.value || undefined })} />
                </label>
              )}

              {v.type === 'choice' && (
                <>
                  <div className="field" data-field="options">
                    <span className="label">
                      Réponses possibles, {options.length} sur {MAX_OPTIONS}
                    </span>
                    {options.map((o, i) => (
                      <div key={i} className="vp-option">
                        <input
                          className="input"
                          placeholder={`Réponse ${i + 1}`}
                          aria-label={`Réponse ${i + 1}`}
                          value={o}
                          onChange={(e) => set({ options: options.with(i, e.target.value), ...(v.def === o && o && { def: e.target.value }) })}
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter') return
                            e.preventDefault()
                            const next = e.currentTarget.closest('.vp-option')?.nextElementSibling?.querySelector('input')
                            if (next) next.focus()
                            else if (options.length < MAX_OPTIONS) set({ options: [...options, ''] })
                          }}
                          // une réponse ajoutée est tout de suite prête à écrire
                          autoFocus={i > 1 && o === ''}
                        />
                        <button type="button" className="btn ghost sm icon" title="Monter" disabled={!i} onClick={() => set({ options: options.toSpliced(i - 1, 2, o, options[i - 1]) })}>
                          <ArrowUp size={14} />
                        </button>
                        <button type="button" className="btn ghost sm icon" title="Descendre" disabled={i === options.length - 1} onClick={() => set({ options: options.toSpliced(i, 2, options[i + 1], o) })}>
                          <ArrowDown size={14} />
                        </button>
                        <button type="button" className="btn ghost sm icon danger" title="Retirer" disabled={options.length < 3} onClick={() => set({ options: options.toSpliced(i, 1) })}>
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                    {options.length < MAX_OPTIONS && (
                      <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => set({ options: [...options, ''] })}>
                        <Plus size={14} /> Ajouter une réponse
                      </button>
                    )}
                  </div>
                  <Option label="Autoriser une autre réponse" hint="Ajoute un champ « Autre »" on={!!v.free} onChange={(free) => set({ free })} />
                </>
              )}

              {v.type === 'date' && <Option label="Aujourd’hui par défaut" hint="La date du jour où tu crées la fiche" on={!!v.today} onChange={(today) => set({ today, def: undefined })} icon />}

              {v.type === 'media' && (
                <div className="field">
                  <span className="label">Chercher parmi</span>
                  <div className="segmented" style={{ alignSelf: 'flex-start' }}>
                    {([['movie', 'Films'], ['tv', 'Séries'], [undefined, 'Les deux']] as const).map(([id, label]) => (
                      <button key={label} type="button" className={v.mediaType === id ? 'on' : ''} aria-pressed={v.mediaType === id} onClick={() => set({ mediaType: id, def: undefined })}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {v.type !== 'bool' && <Option label="Réponse obligatoire" hint="Sinon, la fiche affiche « à compléter »" on={!!v.required} onChange={(required) => set({ required })} />}

              <div className="vp-preview" data-field="def">
                <span className="hint">Ce que tu verras en créant une fiche</span>
                <Question v={{ ...v, question: v.question || 'Ta question' }} />
                <VarInput v={v} value={v.today ? defaultValue(v) : v.def} onChange={(def: VarValue) => set({ def, today: undefined })} />
                <span className="hint">La réponse laissée ici sera celle par défaut.</span>
              </div>
            </>
          )}
        </div>
        <div className="vp-foot">
          {error && (
            <p className="vp-error" role="alert">
              {error.message}
            </p>
          )}
          {isNew ? (
            <button type="button" className="btn ghost" onClick={onClose}>
              Annuler
            </button>
          ) : (
            <button type="button" className="btn ghost danger" onClick={() => (uses.length ? setRemoving(true) : onRemove())}>
              <Trash2 size={15} /> Supprimer
            </button>
          )}
          <span className="grow" />
          <button className="btn primary">{film ? (inserting ? 'Ajouter et insérer' : 'Ajouter la variable') : isNew ? (inserting ? 'Créer et insérer' : 'Créer la variable') : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}

export function Question({ v }: { v: TemplateVar }) {
  return (
    <h3 className="q-title">
      {v.question || v.name}
      {v.type !== 'bool' && !v.required && <small>facultatif</small>}
    </h3>
  )
}

function Option({ label, hint, on, onChange, icon }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void; icon?: boolean }) {
  return (
    <div className="vp-switch">
      {icon && <Calendar size={16} className="muted" />}
      <div className="grow">
        <b>{label}</b>
        <span className="hint">{hint}</span>
      </div>
      <Switch on={on} onChange={onChange} label={label} />
    </div>
  )
}
