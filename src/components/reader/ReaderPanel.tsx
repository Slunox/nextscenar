import { motion } from 'motion/react'
import type { ReaderPrefs } from '../../reader'
import { Switch } from '../../ui'

/** Options d'affichage de la lecture */
export function ReaderPanel({ prefs, set }: { prefs: ReaderPrefs; set: (patch: Partial<ReaderPrefs>) => void }) {
  return (
    <motion.div
      className="reader-panel"
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
    >
      <Choice
        label="Lecture"
        value={prefs.single}
        options={[
          [false, 'Tout à la suite'],
          [true, 'Une par une'],
        ]}
        onChange={(single) => set({ single })}
      />
      <Choice
        label="Interligne"
        value={prefs.spacing}
        options={[
          ['tight', 'Serré'],
          ['normal', 'Normal'],
          ['wide', 'Aéré'],
        ]}
        onChange={(spacing) => set({ spacing })}
      />
      <Choice
        label="Fond"
        value={prefs.paper}
        options={[
          ['black', 'Noir'],
          ['grey', 'Gris'],
          ['paper', 'Papier'],
        ]}
        onChange={(paper) => set({ paper })}
      />
      <Toggle label="Titres des sections" on={prefs.titles} onChange={(titles) => set({ titles })} />
      <Toggle label="Repères seulement" hint="Surligné, gras, sous-titres et listes" on={prefs.points} onChange={(points) => set({ points })} />
      <Toggle label="Sections spoiler" on={prefs.spoilers} onChange={(spoilers) => set({ spoilers })} />
      <Toggle label="Avis positif / négatif" on={prefs.tones} onChange={(tones) => set({ tones })} />
      <p className="reader-keys">← → section · Entrée : c’est dit · + − taille · T titres · R repères</p>
    </motion.div>
  )
}

function Choice<T extends string | boolean>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="reader-row">
      <span>{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={text} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="reader-row">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <Switch on={on} onChange={onChange} />
    </label>
  )
}
