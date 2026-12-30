import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, LayoutTemplate, X } from 'lucide-react'
import type { MediaInfo, StatusId, Template, TemplateVar, Values } from '../types'
import { openLibrary, useVisibleTemplates } from '../library'
import { useStore } from '../store'
import { FILM, blockName, buildTitle, defaultValues, expand, missingAnswers } from '../variables'
import { Modal } from '../ui'
import { MediaPicker } from './MediaPicker'
import { CardPreview } from './templates/CardPreview'
import { Questions } from './templates/Questions'
import { showMissing } from './templates/showMissing'

export function NewCardDialog({
  status,
  onClose,
  onOpenSettings,
}: {
  status: StatusId
  onClose: () => void
  onOpenSettings: () => void
}) {
  const [cat, setCat] = useState<Template | null>(null)
  const templates = useVisibleTemplates()

  const create = (title: string, media?: MediaInfo, values?: Values) => {
    if (!cat) return
    const st = useStore.getState()
    const id = st.createCard(cat.id, media, title.trim() || undefined, values)
    if (status !== 'idea') st.updateCard(id, { status })
    onClose()
    setTimeout(() => useStore.getState().setOpenCard(id), 120)
  }

  return (
    <Modal onClose={onClose} width={cat?.vars.length ? 980 : cat ? 820 : 780}>
      <div className="modal-head">
        {cat && (
          <button className="btn ghost sm icon" style={{ marginLeft: 0 }} aria-label="Retour" onClick={() => setCat(null)}>
            <ArrowLeft size={16} />
          </button>
        )}
        <h2>{cat ? `${cat.emoji} ${cat.label}` : 'Nouvelle fiche'}</h2>
        <button className="btn ghost icon" aria-label="Fermer" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <p className="modal-sub">{cat ? cat.description : 'Choisis un modèle : la fiche est préremplie avec ses blocs.'}</p>
      <div className="modal-body">
        <AnimatePresence mode="wait" initial={false}>
          {!cat ? (
            <motion.div key="cats" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="cat-grid">
                {templates.map((c, i) => (
                  <motion.button
                    key={c.id}
                    className="cat-tile"
                    style={{ ['--c' as string]: c.color }}
                    onClick={() => setCat(c)}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.035 }}
                  >
                    <span className="emo">{c.emoji}</span>
                    <b>{c.label}</b>
                    <small>{c.description}</small>
                    <div className="secs">
                      {c.blocks.slice(0, 5).map((s) => (
                        <span key={s.id}>{blockName(s.title, c.vars) || 'Sans titre'}</span>
                      ))}
                      {c.blocks.length > 5 && <span>+{c.blocks.length - 5}</span>}
                    </div>
                  </motion.button>
                ))}
              </div>
              {!templates.length && <p className="hint">Aucun modèle à proposer : ils sont tous masqués ou supprimés. Tu peux en créer un ou les remettre dans « Gérer mes modèles ».</p>}
              <div className="nc-foot">
                <button
                  className="btn"
                  onClick={() => {
                    onClose()
                    openLibrary()
                  }}
                >
                  <LayoutTemplate size={15} /> Gérer mes modèles
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="details" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              {cat.vars.length ? <WithQuestions t={cat} onCreate={create} /> : <Simple t={cat} onCreate={create} onOpenSettings={onOpenSettings} />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  )
}

type Create = (title: string, media?: MediaInfo, values?: Values) => void

/** Modèle sans question : un titre, et le film s'il en faut un */
function Simple({ t, onCreate, onOpenSettings }: { t: Template; onCreate: Create; onOpenSettings: () => void }) {
  const [title, setTitle] = useState('')
  const slots = t.blocks.filter((s) => s.withMedia).length
  return (
    <>
      <div className="field">
        <label>Titre de la vidéo</label>
        <div className="row">
          <input
            className="input grow"
            autoFocus={!t.needsMedia}
            placeholder={t.needsMedia ? 'Optionnel : repris du film / de la série choisi(e)' : t.title || `Ex. ${t.label} de la semaine`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !t.needsMedia && onCreate(title)}
          />
          <button className={`btn ${t.needsMedia ? '' : 'primary'}`} onClick={() => onCreate(title)}>
            {t.needsMedia ? 'Créer sans TMDB' : 'Créer la fiche'} <ArrowRight size={15} />
          </button>
        </div>
      </div>
      {t.needsMedia ? (
        <>
          <div className="label" style={{ marginBottom: 8 }}>
            Film ou série
          </div>
          <MediaPicker onPick={(m) => onCreate(title, m)} onOpenSettings={onOpenSettings} />
        </>
      ) : (
        slots > 0 && <p className="hint">Astuce : {slots > 1 ? `${slots} blocs pourront être liés` : 'un bloc pourra être lié'} à un film ou une série depuis l’éditeur.</p>
      )}
    </>
  )
}

/** Modèle à variables : ses questions, et la fiche qui se dessine à côté */
function WithQuestions({ t, onCreate }: { t: Template; onCreate: Create }) {
  const [title, setTitle] = useState('')
  const [values, setValues] = useState<Values>(() => defaultValues(t))
  const [tried, setTried] = useState(false)
  // le film de la fiche se demande comme les autres questions
  const vars = useMemo<TemplateVar[]>(() => (t.needsMedia ? [{ id: FILM, name: 'Film de la fiche', type: 'media', color: '#ff8a3d', question: 'De quel film ou série parles-tu ?' }, ...t.vars] : t.vars), [t])
  const media = values[FILM] as MediaInfo | undefined
  const missing = missingAnswers(t, values).map((v) => v.id)
  const auto = buildTitle(t, values, media?.title)
  const n = expand(t, values).length

  const submit = () => {
    if (missing.length) {
      setTried(true)
      return showMissing(missing[0])
    }
    const { [FILM]: _film, ...answers } = values
    void _film
    onCreate(title, media, answers)
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="nc">
        <div className="nc-form">
          <Questions vars={vars} values={values} missing={tried ? missing : []} onChange={setValues} />
          <label className="field">
            <span className="label">Titre de la vidéo</span>
            <input className="input" placeholder={auto || `Ex. ${t.label} de la semaine`} value={title} onChange={(e) => setTitle(e.target.value)} />
            {auto && <span className="hint">Laisse vide pour garder le titre proposé.</span>}
          </label>
        </div>
        <div className="nc-side">
          <h4>
            Ta fiche{' '}
            <span>
              {n} bloc{n > 1 ? 's' : ''}
            </span>
          </h4>
          <CardPreview template={t} values={values} film={media?.title} title={title} />
        </div>
      </div>
      <div className="nc-foot">
        <button className="btn primary">
          Créer la fiche <ArrowRight size={15} />
        </button>
      </div>
    </form>
  )
}
