import { describe, expect, it } from 'vitest'
import { fold, matches, snippet, terms } from './search'
import type { Card } from './types'

const card = (title: string, ...texts: string[]): Card => ({
  id: title,
  title,
  categoryId: 'free',
  status: 'idea',
  sections: texts.map((t, i) => ({ id: String(i), title: `S${i + 1}`, content: `<p>${t}</p>` })),
  checklist: [],
  tags: ['netflix'],
  createdAt: 0,
  updatedAt: 0,
})

describe('recherche', () => {
  it('ignore accents et majuscules', () => {
    expect(fold('Écriture À Côté').text).toBe('ecriture a cote')
    expect(matches(card('Arcane', 'Une ÉNORME série'), terms('enorme serie'))).toBe(true)
  })
  it('tous les mots doivent être présents, dans n’importe quel ordre', () => {
    const c = card('Arcane', 'la photographie est superbe', 'verdict 8/10')
    expect(matches(c, terms('verdict photographie'))).toBe(true)
    expect(matches(c, terms('verdict musique'))).toBe(false)
    expect(matches(c, terms('netflix'))).toBe(true)
  })
  it('extrait surligné dans le texte d’origine (avec ses accents)', () => {
    const c = card('Arcane', 'intro', 'La bande-son est vraiment remarquable, Hans Zimmer s’est surpassé.')
    const s = snippet(c, terms('REMARQUABLE'))!
    expect(s.section).toBe('S2')
    expect(s.hit).toBe('remarquable')
    expect(s.before + s.hit + s.after).toContain('vraiment remarquable, Hans')
    const accent = snippet(card('X', 'Un été très chaud'), terms('ete'))!
    expect(accent.hit).toBe('été')
  })
  it('pas d’extrait quand le mot est dans le titre', () => {
    expect(snippet(card('Arcane saison 2', 'arcane encore'), terms('arcane'))).toBeNull()
  })
  it('coupe les longs textes avec des points de suspension', () => {
    const long = 'mot '.repeat(60) + 'cible ' + 'fin '.repeat(60)
    const s = snippet(card('X', long), terms('cible'))!
    expect(s.before.startsWith('… ')).toBe(true)
    expect(s.after.endsWith(' …')).toBe(true)
  })
})
