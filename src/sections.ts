import { countWords } from './store'
import type { Section } from './types'

/** Section ou sous-bloc prêt à être lu, dans l'ordre du script */
export interface Part extends Section {
  /** sous-bloc : section qui le contient */
  group?: string
  groupId?: string
  /** premier sous-bloc d'une section sans texte à elle : c'est lui qui annonce son titre */
  lead?: boolean
  /** place du sous-bloc dans sa section, à partir de 1 */
  rank?: number
}

/**
 * Script à plat pour lire (lecture, prompteur) : chaque section puis ses sous-blocs, sans ce qui est vide.
 * Un sous-bloc n'a pas de titre à lui : il porte celui de la section et sa place (« Points forts 2/3 »).
 */
export function readableParts(sections: Section[], withSpoilers = true): Part[] {
  const out: Part[] = []
  for (const s of sections) {
    if (s.spoiler && !withSpoilers) continue
    const own = countWords(s.content) > 0 || !!s.media
    if (own) out.push(s)
    const items = (s.items ?? []).filter((i) => countWords(i.content) > 0)
    const group = s.title || 'Sans titre'
    items.forEach((i, k) =>
      out.push({ id: i.id, content: i.content, title: `${group} ${k + 1}/${items.length}`, spoiler: s.spoiler, tone: s.tone, group, groupId: s.id, lead: !own && k === 0, rank: k + 1 }),
    )
  }
  return out
}

/** Textes d'une section et de ses sous-blocs, avec le titre de la section */
export const textParts = (sections: Section[]) => sections.flatMap((s) => [s, ...(s.items ?? [])].map((x) => ({ title: s.title, content: x.content, conflict: x.conflict })))
