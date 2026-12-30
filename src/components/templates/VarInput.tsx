import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence } from 'motion/react'
import { Film, X } from 'lucide-react'
import type { MediaInfo, TemplateVar, VarValue } from '../../types'
import { Modal, Switch } from '../../ui'
import { MediaPicker } from '../MediaPicker'

/** Réponse à la question d'une variable, selon son type */
export function VarInput({ v, value, onChange }: { v: TemplateVar; value: VarValue; onChange: (value: VarValue) => void }) {
  const name = v.name || 'Réponse'
  if (v.type === 'number') {
    const quick = v.quick ?? []
    return (
      <div className="vi">
        {quick.length > 0 && <Choices name={name} list={quick} value={value} onChange={onChange} />}
        {(v.free || !quick.length) && <NumberField v={v} value={quick.includes(value as number) ? undefined : (value as number | undefined)} quick={quick.length > 0} onChange={onChange} />}
      </div>
    )
  }
  if (v.type === 'choice') {
    const options = v.options ?? []
    return (
      <div className="vi">
        <Choices name={name} list={options} value={value} onChange={onChange} />
        {v.free && (
          <input className="input vi-other" placeholder="Autre…" aria-label={`${name}, autre réponse`} value={options.includes(value as string) ? '' : ((value as string) ?? '')} onChange={(e) => onChange(e.target.value || undefined)} />
        )}
      </div>
    )
  }
  if (v.type === 'bool') return <Switch on={!!value} onChange={onChange} label={name} />
  if (v.type === 'media') return <MediaField v={v} value={value as MediaInfo | undefined} onChange={onChange} />
  return (
    <input
      className="input vi-text"
      type={v.type === 'date' ? 'date' : 'text'}
      placeholder={v.type === 'date' ? undefined : v.example ? `Ex. ${v.example}` : 'Ta réponse'}
      aria-label={name}
      value={(value as string) ?? ''}
      onChange={(e) => onChange(e.target.value || undefined)}
    />
  )
}

function Choices<T extends string | number>({ name, list, value, onChange }: { name: string; list: T[]; value: VarValue; onChange: (v: T) => void }) {
  return (
    <div className="segmented vi-seg" role="group" aria-label={name}>
      {list.map((o, i) => (
        <button key={i} type="button" className={value === o && o !== '' ? 'on' : ''} aria-pressed={value === o && o !== ''} onClick={() => onChange(o)}>
          {o === '' ? '…' : o}
        </button>
      ))}
    </div>
  )
}

/** Saisie libre d'un nombre : appliquée dès qu'elle est dans les bornes, ramenée dedans en quittant le champ */
function NumberField({ v, value, quick, onChange }: { v: TemplateVar; value?: number; quick: boolean; onChange: (n: number | undefined) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const min = v.min ?? 0
  const max = v.max ?? 999
  return (
    <input
      className="input vi-num"
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      placeholder={quick ? 'Autre' : '—'}
      aria-label={quick ? `${v.name || 'Réponse'}, autre nombre` : v.name || 'Réponse'}
      value={draft ?? value ?? ''}
      onChange={(e) => {
        setDraft(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value && Number.isInteger(n) && n >= min && n <= max) onChange(n)
      }}
      onBlur={() => {
        if (draft) onChange(Math.min(max, Math.max(min, Math.round(Number(draft)))))
        setDraft(null)
      }}
    />
  )
}

function MediaField({ v, value, onChange }: { v: TemplateVar; value?: MediaInfo; onChange: (m: MediaInfo | undefined) => void }) {
  const [open, setOpen] = useState(false)
  const what = v.mediaType === 'movie' ? 'un film' : v.mediaType === 'tv' ? 'une série' : 'un film ou une série'
  return (
    <div className="vi">
      <button type="button" className="btn vi-media" onClick={() => setOpen(true)}>
        {value?.poster ? <img src={value.poster} alt="" /> : <Film size={15} />}
        <span>{value ? value.title : `Choisir ${what}`}</span>
      </button>
      {value && (
        <button type="button" className="btn ghost sm icon" title="Retirer" onClick={() => onChange(undefined)}>
          <X size={14} />
        </button>
      )}
      {createPortal(
        <AnimatePresence>
          {open && (
            <Modal onClose={() => setOpen(false)} width={820} top>
              <div className="modal-head">
                <h2>{v.question || v.name}</h2>
                <button className="btn ghost icon" aria-label="Fermer" onClick={() => setOpen(false)}>
                  <X size={18} />
                </button>
              </div>
              <div className="modal-body">
                <MediaPicker
                  only={v.mediaType}
                  onPick={(m) => {
                    onChange(m)
                    setOpen(false)
                  }}
                />
              </div>
            </Modal>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}
