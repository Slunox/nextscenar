import { resumed } from './smoothReload'
import { useMemo } from 'react'
import { create } from 'zustand'
import { useStore } from './store'

/** Tag normalisé : minuscules, sans # ni espaces superflus (évite « Netflix » et « netflix ») */
export const normalizeTag = (raw: string) =>
  raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()

/** Teinte stable calculée à partir du nom : un tag garde toujours la même couleur */
export function tagHue(tag: string) {
  let h = 0
  for (const ch of tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % 360
}

/** Tous les tags utilisés, du plus fréquent au plus rare */
export function useAllTags() {
  const cards = useStore((s) => s.cards)
  return useMemo(() => {
    const count = new Map<string, number>()
    cards.forEach((c) => c.tags.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1)))
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([tag, n]) => ({ tag, n }))
  }, [cards])
}

/** Filtre par tag actif (partagé entre les cartes, le calendrier et la barre de filtres) */
export const useTagFilter = create<{ tag: string | null; setTag: (t: string | null) => void }>((set) => ({
  tag: resumed?.tag ?? null,
  setTag: (tag) => set({ tag }),
}))
