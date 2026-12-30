import type { Template } from './types'
import { editDraft } from './library'
import { uid } from './uid'

export type NewTemplate = Omit<Template, 'id' | 'updatedAt'>

/** Ouvre un nouveau modèle dans l'éditeur ; il n'entre dans la bibliothèque qu'une fois enregistré */
export const addTemplate = (t: NewTemplate, blank = false) => editDraft({ template: { ...structuredClone(t), id: `t${uid()}`, updatedAt: 0 }, blank })
