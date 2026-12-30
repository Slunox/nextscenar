import { describe, expect, it } from 'vitest'
import { parseBackup } from './backupFile'
import { scriptMarkdown } from './markdown'
import { mergeCards } from './merge'
import { matches, snippet, terms } from './search'
import { readableParts } from './sections'
import { cardWords } from './store'
import { toneBalance } from './tone'
import type { Card, SubSection } from './types'
import { youtubeDescription } from './youtube'

const item = (id: string, patch: Partial<SubSection> = {}): SubSection => ({ id, title: id.toUpperCase(), content: `<p>texte ${id}</p>`, tone: 'positive', ...patch })
const card = (items: SubSection[], content = '<p>Trois raisons.</p>'): Card => ({
  id: 'c', title: 'Fiche', categoryId: 'free', status: 'writing', checklist: [], tags: [], createdAt: 1, updatedAt: 1,
  sections: [{ id: 's', title: 'Points forts', content, tone: 'positive', items }],
})
const ids = (c: Card) => c.sections[0].items?.map((i) => i.id)

describe('sous-blocs', () => {
  it('à plat pour la lecture : introduction puis sous-blocs, sans les vides', () => {
    const c = card([item('a'), item('b', { content: '' }), item('vide', { title: ' ', content: '' })])
    expect(readableParts(c.sections).map((p) => p.title)).toEqual(['Points forts', 'A', 'B'])
    const [first] = readableParts(card([item('a')], '').sections)
    expect(first).toMatchObject({ title: 'A', group: 'Points forts', lead: true })
  })
  it('spoiler de la section : ses sous-blocs aussi sont masqués', () => {
    const c = card([item('a')])
    c.sections[0].spoiler = true
    expect(readableParts(c.sections, false)).toEqual([])
  })
  it('comptés dans la durée, l’avis, la recherche et les exports', () => {
    const c = card([item('a'), item('b', { tone: 'negative', content: '<p>Un détail introuvable</p>' }), item('d')])
    expect(cardWords(c)).toBe(2 + 2 + 3 + 2)
    expect(toneBalance(c.sections)).toEqual({ positive: 2, negative: 1, neutral: 0, score: 1 })
    expect(matches(c, terms('introuvable'))).toBe(true)
    expect(snippet(c, terms('introuvable'))?.section).toBe('B')
    expect(scriptMarkdown(c)).toContain('### B\n\nUn détail introuvable')
    expect(youtubeDescription(c, 160).chapters).toHaveLength(1)
  })
  it('sauvegarde : relus, et réparés s’ils sont abîmés', () => {
    const c = card([item('a')])
    expect(parseBackup(JSON.stringify([c])).cards[0].sections[0].items).toEqual([item('a')])
    const broken = { ...c, sections: [{ ...c.sections[0], items: [null, { title: 3 }] }] }
    expect(parseBackup(JSON.stringify([broken])).cards[0].sections[0].items).toMatchObject([{ title: '', content: '' }])
  })
})

describe('sous-blocs modifiés sur deux appareils', () => {
  const base = card([item('a'), item('b')])
  it('ajout d’un côté, écriture de l’autre : tout est gardé', () => {
    const m = mergeCards(base, card([item('a'), item('b'), item('tel')]), card([item('a', { content: '<p>réécrit</p>' }), item('b')]))
    expect(ids(m)).toEqual(['a', 'b', 'tel'])
    expect(m.sections[0].items?.[0].content).toBe('<p>réécrit</p>')
  })
  it('même sous-bloc réécrit des deux côtés : l’autre version est mise de côté', () => {
    const m = mergeCards(base, card([item('a', { content: '<p>ici</p>' }), item('b')]), card([item('a', { content: '<p>là-bas</p>' }), item('b')]))
    expect(m.sections[0].items?.[0]).toMatchObject({ content: '<p>ici</p>', conflict: { content: '<p>là-bas</p>' } })
  })
  it('suppression respectée si l’autre appareil n’y a pas touché', () => {
    expect(ids(mergeCards(base, card([item('b')]), { ...base, title: 'Autre' }))).toEqual(['b'])
    expect('items' in mergeCards(base, card([]), base).sections[0]).toBe(false)
  })
})
