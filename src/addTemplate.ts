import type { Template } from './types'
import { editTemplate } from './library'
import { useStore } from './store'
import { uid } from './uid'

export type NewTemplate = Omit<Template, 'id' | 'updatedAt'>

/** Enregistre un nouveau modèle ; l'ouvre, sauf avec `open` à faux */
export function addTemplate(t: NewTemplate, open = true) {
  const id = `t${uid()}`
  useStore.getState().saveTemplate({ ...structuredClone(t), id, updatedAt: 0 })
  if (open) editTemplate(id)
  return id
}
