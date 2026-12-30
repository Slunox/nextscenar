import { describe, expect, it } from 'vitest'
import { mergeCards, same } from './merge'
import type { Card, Section } from './types'

const sec = (id: string, content: string, extra: Partial<Section> = {}): Section => ({ id, title: id.toUpperCase(), content, ...extra })
const card = (patch: Partial<Card> = {}): Card => ({
  id: 'c1',
  title: 'Ma vidéo',
  categoryId: 'free',
  status: 'writing',
  sections: [sec('a', '<p>A</p>'), sec('b', '<p>B</p>'), sec('c', '<p>C</p>')],
  checklist: [{ id: 'k1', text: 'Micro', done: false }],
  tags: ['netflix'],
  createdAt: 1,
  updatedAt: 10,
  ...patch,
})
const withSection = (c: Card, id: string, patch: Partial<Section>): Card => ({
  ...c,
  sections: c.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
})
const texts = (c: Card) => c.sections.map((s) => `${s.id}:${s.content}`)

describe('mergeCards', () => {
  const base = card()

  it('garde les modifications de chaque appareil sur des sections différentes', () => {
    const phone = withSection({ ...base, updatedAt: 20 }, 'a', { content: '<p>A téléphone</p>' })
    const pc = withSection({ ...base, updatedAt: 30 }, 'b', { content: '<p>B PC</p>' })
    const m = mergeCards(base, phone, pc, 40)
    expect(texts(m)).toEqual(['a:<p>A téléphone</p>', 'b:<p>B PC</p>', 'c:<p>C</p>'])
    expect(m.sections.some((s) => s.conflict)).toBe(false)
  })

  it('garde les prises marquées sur chaque appareil, et respecte celles retirées', () => {
    const take = (id: string, at: number) => ({ id, at, t: 0, section: 'A', good: true })
    const start = card({ takes: [take('t1', 1), take('t2', 2)] })
    const phone = { ...start, updatedAt: 30, takes: [take('t2', 2), take('t4', 4)] }
    const pc = { ...start, updatedAt: 20, takes: [take('t1', 1), take('t2', 2), take('t3', 3)] }
    expect(mergeCards(start, phone, pc).takes?.map((t) => t.id)).toEqual(['t2', 't3', 't4'])
    // fiche renommée ici pendant que l'autre appareil note des prises
    expect(mergeCards(base, { ...base, title: 'X', updatedAt: 50 }, { ...base, takes: [take('t1', 1)] }).takes).toHaveLength(1)
    expect('takes' in mergeCards(base, base, base)).toBe(false)
  })

  it('garde l’avis donné à une section pendant que l’autre appareil écrit', () => {
    const m = mergeCards(base, withSection(base, 'a', { tone: 'negative' }), withSection(base, 'a', { content: '<p>A2</p>' }))
    expect(m.sections[0]).toMatchObject({ tone: 'negative', content: '<p>A2</p>' })
  })

  it('même section modifiée des deux côtés : rien n’est perdu, l’autre version est mise de côté', () => {
    const phone = withSection({ ...base, updatedAt: 20 }, 'b', { content: '<p>B téléphone</p>' })
    const pc = withSection({ ...base, updatedAt: 30 }, 'b', { content: '<p>B PC, plus long</p>' })
    const m = mergeCards(base, phone, pc, 40)
    const b = m.sections.find((s) => s.id === 'b')!
    expect(b.content).toBe('<p>B téléphone</p>')
    expect(b.conflict).toEqual({ content: '<p>B PC, plus long</p>', at: 40 })
  })

  it('même texte des deux côtés : pas de conflit', () => {
    const phone = withSection(base, 'b', { content: '<p>pareil</p>' })
    const pc = withSection(base, 'b', { content: '<p>pareil</p>' })
    expect(mergeCards(base, phone, pc).sections[1].conflict).toBeUndefined()
  })

  it('section ajoutée d’un côté, supprimée de l’autre (non modifiée) : ajout gardé, suppression appliquée', () => {
    const phone = { ...base, sections: [...base.sections, sec('d', '<p>D</p>')] }
    const pc = { ...base, sections: base.sections.filter((s) => s.id !== 'a') }
    const m = mergeCards(base, phone, pc)
    expect(m.sections.map((s) => s.id)).toEqual(['b', 'c', 'd'])
  })

  it('section supprimée d’un côté mais modifiée de l’autre : on la garde', () => {
    const phone = { ...base, sections: base.sections.filter((s) => s.id !== 'c') }
    const pc = withSection(base, 'c', { content: '<p>C retravaillé</p>' })
    const m = mergeCards(base, phone, pc)
    expect(m.sections.map((s) => s.id)).toEqual(['a', 'b', 'c'])
    expect(m.sections[2].content).toBe('<p>C retravaillé</p>')
  })

  it('ordre des sections changé d’un côté seulement : il est gardé', () => {
    const phone = withSection(base, 'a', { content: '<p>A2</p>' })
    const pc = { ...base, sections: [base.sections[2], base.sections[0], base.sections[1]] }
    const m = mergeCards(base, phone, pc)
    expect(m.sections.map((s) => s.id)).toEqual(['c', 'a', 'b'])
    expect(m.sections[1].content).toBe('<p>A2</p>')
  })

  it('champs simples : le côté qui a changé gagne ; si les deux, le plus récent', () => {
    const phone = { ...base, status: 'ready' as const, title: 'Titre téléphone', updatedAt: 20 }
    const pc = { ...base, title: 'Titre PC', shootDate: '2026-12-20', updatedAt: 30 }
    const m = mergeCards(base, phone, pc)
    expect(m.status).toBe('ready')
    expect(m.shootDate).toBe('2026-12-20')
    expect(m.title).toBe('Titre PC')
  })

  it('tags et checklist fusionnés élément par élément', () => {
    const phone = { ...base, tags: ['netflix', 'sf'], checklist: [{ id: 'k1', text: 'Micro', done: true }] }
    const pc = { ...base, tags: ['sf2'], checklist: [...base.checklist, { id: 'k2', text: 'Lumière', done: false }] }
    const m = mergeCards(base, phone, pc)
    expect(m.tags.sort()).toEqual(['sf', 'sf2'])
    expect(m.checklist).toEqual([
      { id: 'k1', text: 'Micro', done: true },
      { id: 'k2', text: 'Lumière', done: false },
    ])
  })

  it('sans base connue (fiche locale déjà sur le serveur) : textes différents gardés tous les deux', () => {
    const local = withSection(base, 'a', { content: '<p>local</p>' })
    const m = mergeCards(null, local, base)
    expect(m.sections[0].content).toBe('<p>local</p>')
    expect(m.sections[0].conflict?.content).toBe('<p>A</p>')
    expect(m.sections[1].conflict).toBeUndefined()
  })

  it('un conflit déjà signalé reste signalé jusqu’à ce qu’on le règle', () => {
    const flagged = withSection(base, 'a', { conflict: { content: '<p>autre</p>', at: 5 } })
    const m = mergeCards(base, flagged, withSection(base, 'b', { content: '<p>B2</p>' }))
    expect(m.sections[0].conflict).toEqual({ content: '<p>autre</p>', at: 5 })
  })
})

describe('same', () => {
  it('ignore l’ordre des clés et les champs undefined', () => {
    expect(same({ a: 1, b: { c: 2, d: undefined } }, { b: { c: 2 }, a: 1 })).toBe(true)
    expect(same({ a: 1 }, { a: 2 })).toBe(false)
  })
})
