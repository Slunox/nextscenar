import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { Template } from '../../types'
import { TEMPLATE_COLORS } from '../../templates'
import { normalizeTag, tagHue } from '../../tagUtils'
import { Switch } from '../../ui'

const EMOJIS = ['🎬', '📺', '🏆', '🍿', '🗓️', '📰', '✨', '⚔️', '🎭', '🎮', '🎧', '📚', '💡', '🔥', '❤️', '😱', '🤔', '🚀', '👑', '🧪', '🎤', '📷', '🌍', '⭐']

/** Identité du modèle, et ce qu'il pose d'office dans chaque fiche */
export function TemplateSettings({ t, onFilm, onChange }: { t: Template; onFilm: (on: boolean) => void; onChange: (patch: Partial<Template>, step?: boolean) => void }) {
  const [tag, setTag] = useState('')
  const addTag = () => {
    const v = normalizeTag(tag)
    if (v && !t.tags.includes(v)) onChange({ tags: [...t.tags, v] }, true)
    setTag('')
  }
  return (
    <div className="tpl-settings">
      <div className="field">
        <span className="label">Emoji</span>
        <div className="ts-emojis">
          {EMOJIS.map((e) => (
            <button key={e} className={t.emoji === e ? 'on' : ''} aria-label={`Emoji ${e}`} aria-pressed={t.emoji === e} onClick={() => onChange({ emoji: e }, true)}>
              {e}
            </button>
          ))}
          <input className="input" aria-label="Autre emoji" maxLength={8} value={t.emoji} onFocus={(e) => e.target.select()} onChange={(e) => onChange({ emoji: e.target.value })} />
        </div>
      </div>
      <div className="field">
        <span className="label">Couleur</span>
        <div className="ts-colors">
          {TEMPLATE_COLORS.map((c, i) => (
            <button key={c} style={{ background: c }} className={t.color === c ? 'on' : ''} aria-label={`Couleur ${i + 1}`} aria-pressed={t.color === c} onClick={() => onChange({ color: c }, true)} />
          ))}
          <input type="color" aria-label="Autre couleur" title="Autre couleur" value={t.color} onChange={(e) => onChange({ color: e.target.value })} />
        </div>
      </div>
      <label className="field">
        <span className="label">Description</span>
        <input className="input" placeholder="À quoi sert ce modèle ?" value={t.description} onChange={(e) => onChange({ description: e.target.value })} />
      </label>
      <div className="vp-switch">
        <div className="grow">
          <b>La fiche porte sur un film ou une série</b>
          <span className="hint">Il est demandé à la création, avec son affiche et ses infos ; la variable « Film de la fiche » écrit son nom</span>
        </div>
        <Switch label="La fiche porte sur un film ou une série" on={t.needsMedia} onChange={onFilm} />
      </div>
      <h3>Rempli d’office dans chaque fiche</h3>
      <div className="field">
        <span className="label">Tags</span>
        <div className="tags">
          {t.tags.map((x) => (
            <span key={x} className="tag" style={{ ['--h' as string]: tagHue(x) }}>
              #{x}
              <button title="Retirer" onClick={() => onChange({ tags: t.tags.filter((y) => y !== x) }, true)}>
                <X size={12} />
              </button>
            </span>
          ))}
          <input
            className="tag-input"
            placeholder="+ tag"
            aria-label="Ajouter un tag"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            onBlur={addTag}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ',') return
              e.preventDefault()
              addTag()
            }}
          />
        </div>
      </div>
      <label className="field">
        <span className="label">Durée visée, en minutes</span>
        <input
          className="input"
          style={{ width: 120 }}
          type="number"
          min={0}
          max={240}
          step={0.5}
          placeholder="—"
          value={t.targetMinutes ?? ''}
          onChange={(e) => {
            const v = parseFloat(e.target.value)
            onChange({ targetMinutes: v > 0 ? Math.min(240, v) : undefined })
          }}
        />
      </label>
      <div className="field">
        <span className="label">Checklist de tournage</span>
        {t.checklist.map((c, i) => (
          <div key={i} className="vp-option">
            <input
              className="input"
              aria-label={`Élément ${i + 1} de la checklist`}
              value={c}
              autoFocus={c === ''}
              onChange={(e) => onChange({ checklist: t.checklist.with(i, e.target.value) })}
              onKeyDown={(e) => e.key === 'Enter' && onChange({ checklist: t.checklist.toSpliced(i + 1, 0, '') }, true)}
            />
            <button className="btn ghost sm icon danger" title="Retirer" onClick={() => onChange({ checklist: t.checklist.toSpliced(i, 1) }, true)}>
              <X size={14} />
            </button>
          </div>
        ))}
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => onChange({ checklist: [...t.checklist, ''] }, true)}>
          <Plus size={14} /> Ajouter un élément
        </button>
      </div>
    </div>
  )
}
