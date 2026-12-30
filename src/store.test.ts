import { beforeEach, describe, expect, it } from 'vitest'
import { migrateState, useStore } from './store'
import { parseBackup } from './backupFile'
import { BUILTINS } from './templates'

const st = () => useStore.getState()

beforeEach(() => useStore.setState({ cards: [], templates: {}, openCardId: null, prompterCardId: null }))

describe('store', () => {
  it('crée une fiche à partir du modèle de la catégorie', () => {
    const id = st().createCard('series-review')
    const card = st().cards.find((c) => c.id === id)!
    expect(card.status).toBe('idea')
    expect(card.sections.map((s) => s.title)).toEqual(BUILTINS.find((t) => t.id === 'series-review')!.blocks.map((s) => s.title))
    expect(new Set(card.sections.map((s) => s.id)).size).toBe(card.sections.length)
  })

  it('date la publication, et l’efface si la fiche ressort de « Publié »', () => {
    const id = st().createCard('free')
    st().moveCard(id, 'published')
    const at = st().cards[0].publishedAt
    expect(at).toBeTypeOf('number')
    st().updateCard(id, { title: 'renommée' })
    expect(st().cards[0].publishedAt).toBe(at)
    st().moveCard(id, 'editing')
    expect(st().cards[0].publishedAt).toBeUndefined()
  })

  it('déplace une fiche en fin de colonne', () => {
    const a = st().createCard('free')
    const b = st().createCard('free')
    const c = st().createCard('free')
    st().moveCard(a, 'writing')
    st().moveCard(c, 'writing')
    const writing = st().cards.filter((x) => x.status === 'writing').map((x) => x.id)
    expect(writing).toEqual([a, c])
    expect(st().cards.find((x) => x.id === b)!.status).toBe('idea')
  })

  it('modifie une section sans toucher aux autres', () => {
    const id = st().createCard('series-review')
    const [s1, s2] = st().cards[0].sections
    st().updateSection(id, s1.id, { content: '<p>Bonjour</p>' })
    const card = st().cards[0]
    expect(card.sections[0].content).toBe('<p>Bonjour</p>')
    expect(card.sections[1]).toBe(s2)
  })

  it('n’importe pas deux fois la même fiche', () => {
    const id = st().createCard('free')
    const copy = structuredClone(st().cards[0])
    st().importCards([copy, { ...copy, id: 'autre' }], false)
    expect(st().cards.map((c) => c.id)).toEqual([id, 'autre'])
  })
})

describe('migration des données enregistrées', () => {
  it('v1 → v2 : retire les fiches d’exemple, garde les autres', () => {
    const old = { cards: [{ title: 'FAQ : vos questions' }, { title: 'Ma vidéo' }] }
    expect((migrateState(old, 1) as { cards: { title: string }[] }).cards.map((c) => c.title)).toEqual(['Ma vidéo'])
  })
  it('v2 : rien ne change', () => {
    const cur = { cards: [{ title: 'FAQ : vos questions' }] }
    expect(migrateState(cur, 2)).toEqual(cur)
  })
})

describe('fichier de sauvegarde', () => {
  it('accepte { cards } ou un tableau', () => {
    const c = { id: 'x', title: 'X', sections: [], checklist: [], tags: [], status: 'idea', categoryId: 'free', createdAt: 1, updatedAt: 2 }
    expect(parseBackup(JSON.stringify({ cards: [c] })).cards).toHaveLength(1)
    expect(parseBackup(JSON.stringify([c])).cards[0].updatedAt).toBe(2)
  })
  it('écarte les fiches illisibles et complète les champs manquants', () => {
    const r = parseBackup(JSON.stringify([{ id: 'ok', title: 'Sans le reste', status: 'nimporte', sections: [{ title: 'A' }, 'cassé'] }, { title: 'sans id' }, 42]), 99)
    expect(r.skipped).toBe(2)
    const c = r.cards[0]
    expect(c.status).toBe('idea')
    expect(c.tags).toEqual([])
    expect(c.checklist).toEqual([])
    expect(c.sections).toHaveLength(1)
    expect(c.sections[0].content).toBe('')
    expect(c.sections[0].id).toBeTruthy()
    expect(c.createdAt).toBe(99)
  })
  it('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(() => parseBackup('{"foo": 1}')).toThrow()
    expect(() => parseBackup('pas du json')).toThrow()
  })
})
