import { describe, expect, it } from 'vitest'
import { toneBalance } from './tone'
import type { Section, Tone } from './types'

const s = (tone: Tone | undefined, words: number): Section => ({ id: `${tone}${words}`, title: '', content: words ? `<p>${'mot '.repeat(words)}</p>` : '', tone })

describe('toneBalance', () => {
  it('rien de marqué : pas de balance', () => expect(toneBalance([s(undefined, 10)]).share).toBeNull())
  it('pèse selon le texte, sans compter le neutre', () => {
    const b = toneBalance([s('positive', 30), s('negative', 10), s(undefined, 500)])
    expect(b).toMatchObject({ share: 0.75, positive: 1, negative: 1, neutral: 1, label: 'Plutôt positif' })
  })
  it('sections encore vides : une chacune', () => expect(toneBalance([s('positive', 0), s('negative', 0)])).toMatchObject({ share: 0.5, label: 'Équilibré' }))
})
