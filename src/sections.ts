import { countWords } from './store'
import type { Section, SubSection } from './types'

/** Section ou sous-bloc prêt à être lu, dans l'ordre du script */
export interface Part extends Section {
  /** sous-bloc : titre de la section qui le contient */
  group?: string
  groupId?: string
  /** place du sous-bloc dans sa section (« 2/3 ») */
  rank?: string
  /** premier sous-bloc d'une section sans texte à elle : c'est lui qui annonce son titre */
  lead?: boolean
}

/** Script à plat pour lire (lecture, prompteur) : chaque section puis ses sous-blocs, sans ce qui est vide */
export function readableParts(sections: Section[], withSpoilers = true): Part[] {
  const out: Part[] = []
  for (const s of sections) {
    if (s.spoiler && !withSpoilers) continue
    const own = countWords(s.content) > 0 || !!s.media
    if (own) out.push(s)
    // un sous-bloc réduit à son titre se lit quand même : c'est un point à évoquer
    const items = (s.items ?? []).filter((i) => i.title.trim() || countWords(i.content) > 0)
    items.forEach((i, k) => out.push({ ...i, spoiler: s.spoiler, group: s.title || 'Sans titre', groupId: s.id, rank: `${k + 1}/${items.length}`, lead: !own && k === 0 }))
  }
  return out
}

/** Titres et textes d'une section et de ses sous-blocs */
export const textParts = (sections: Section[]): SubSection[] => sections.flatMap((s) => [s, ...(s.items ?? [])])
