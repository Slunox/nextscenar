import { useMemo } from 'react'
import { create } from 'zustand'
import { useStore } from './store'
import { FREE, findTemplate, listTemplates, removedTemplates, type SavedTemplates } from './templates'
import type { Card, Template, TemplateLook } from './types'

/** Fenêtres de la bibliothèque : ouvertes depuis la création, la fiche, les réglages ou la palette */
export const useLibrary = create<{ open: boolean; editing: string | null; draft: Draft | null }>(() => ({ open: false, editing: null, draft: null }))
/** nouveau modèle, pas encore dans la bibliothèque ; `blank` : rien à perdre tant qu'on n'y touche pas */
export interface Draft {
  template: Template
  blank: boolean
}
export const openLibrary = () => useLibrary.setState({ open: true })
export const editTemplate = (id: string) => useLibrary.setState({ editing: id, draft: null })
export const editDraft = (draft: Draft) => useLibrary.setState({ editing: draft.template.id, draft })

/** Tous les modèles, dans l'ordre de la bibliothèque */
export function useTemplates(): Template[] {
  const saved = useStore((s) => s.templates)
  const prefs = useStore((s) => s.templatePrefs)
  return useMemo(() => listTemplates(saved, prefs), [saved, prefs])
}
export function useRemovedTemplates(): Template[] {
  const saved = useStore((s) => s.templates)
  const prefs = useStore((s) => s.templatePrefs)
  return useMemo(() => removedTemplates(saved, prefs), [saved, prefs])
}
export function useVisibleTemplates(): Template[] {
  const all = useTemplates()
  const hidden = useStore((s) => s.templatePrefs.hidden)
  return useMemo(() => all.filter((t) => !hidden.includes(t.id)), [all, hidden])
}

type Look = TemplateLook & { description: string; needsMedia: boolean }

/** Nom, emoji et couleur d'une fiche ; si son modèle a été supprimé, ceux gardés dans la fiche */
export function lookOf(card: Pick<Card, 'categoryId' | 'look'>, saved: SavedTemplates): Look {
  const t = findTemplate(card.categoryId, saved)
  if (t) return t
  return card.look ? { ...card.look, description: '', needsMedia: false } : FREE
}
export const cardLook = (card: Pick<Card, 'categoryId' | 'look'>) => lookOf(card, useStore.getState().templates)
export function useLook(card: Pick<Card, 'categoryId' | 'look'>): Look {
  // on ne redessine la carte que si SON modèle change
  const own = useStore((s) => s.templates[card.categoryId])
  return lookOf(card, own ? { [card.categoryId]: own } : {})
}
