import type { TemplateVar, Values } from '../../types'
import { VarInput } from './VarInput'
import { Question } from './VarPanel'

/** Questions d'un modèle ; `missing` : celles auxquelles il faut encore répondre */
export function Questions({ vars, values, missing, onChange }: { vars: TemplateVar[]; values: Values; missing: string[]; onChange: (values: Values) => void }) {
  return vars.map((v) => (
    <div key={v.id} className={`q${missing.includes(v.id) ? ' missing' : ''}`} data-q={v.id}>
      <Question v={v} />
      <VarInput v={v} value={values[v.id]} onChange={(x) => onChange({ ...values, [v.id]: x })} />
      {missing.includes(v.id) && (
        <span className="q-error" role="alert">
          Il manque cette réponse.
        </span>
      )}
    </div>
  ))
}
