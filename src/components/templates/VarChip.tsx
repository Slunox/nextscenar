import type { TemplateVar } from '../../types'
import { varFace } from './context'

/** Pastille d'une variable ; cliquable avec `onClick` */
export function VarChip({ id, vars, onClick }: { id: string; vars: TemplateVar[]; onClick?: () => void }) {
  const face = varFace(id, vars)
  const style = { ['--k' as string]: face?.color ?? '#ff5f6d' }
  const body = (
    <>
      {face && <face.Icon />}
      {face?.name ?? 'Variable supprimée'}
    </>
  )
  return onClick ? (
    <button type="button" className="tv-chip" style={style} title="Régler cette variable" onClick={onClick}>
      {body}
    </button>
  ) : (
    <span className="tv-chip" style={style}>
      {body}
    </span>
  )
}
