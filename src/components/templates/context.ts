import { createContext, useContext } from 'react'
import { Calendar, Clapperboard, Film, Hash, List, ToggleRight, Trophy, Type, type LucideIcon } from 'lucide-react'
import type { TemplateVar, VarType } from '../../types'
import { FILM, RANK, reservedName } from '../../variables'

export const VAR_TYPES: { id: VarType; label: string; hint: string; Icon: LucideIcon }[] = [
  { id: 'number', label: 'Nombre', hint: 'Combien de places, de films…', Icon: Hash },
  { id: 'text', label: 'Texte', hint: 'Un thème, un nom…', Icon: Type },
  { id: 'choice', label: 'Choix', hint: 'Une réponse dans ta liste', Icon: List },
  { id: 'bool', label: 'Oui / non', hint: 'Pour afficher un bloc ou non', Icon: ToggleRight },
  { id: 'date', label: 'Date', hint: 'Une sortie, un tournage…', Icon: Calendar },
  { id: 'media', label: 'Film / série', hint: 'Avec son affiche', Icon: Clapperboard },
]

/** Ce qu'il faut pour dessiner une variable : une vraie, ou une que l'appli remplit seule (rang, film) */
export function varFace(id: string, vars: TemplateVar[]): { name: string; color: string; Icon: LucideIcon } | null {
  const reserved = reservedName(id)
  if (reserved) return { name: reserved, color: id === RANK ? '#a996ff' : '#ff8a3d', Icon: id === FILM ? Film : Trophy }
  const v = vars.find((x) => x.id === id)
  return v ? { name: v.name, color: v.color, Icon: VAR_TYPES.find((t) => t.id === v.type)!.Icon } : null
}

export interface TemplateContext {
  vars: TemplateVar[]
  /** la fiche porte sur un film : la variable « Film de la fiche » existe */
  film: boolean
  /** ouvre le réglage d'une variable */
  onEdit: (id: string) => void
  /** crée une variable, puis l'insère */
  onCreate: (then: (id: string) => void) => void
}
export const TplContext = createContext<TemplateContext>({ vars: [], film: false, onEdit: () => {}, onCreate: () => {} })
export const useTpl = () => useContext(TplContext)
