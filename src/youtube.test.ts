import { describe, expect, it } from 'vitest'
import { timecode, youtubeDescription } from './youtube'
import type { Card } from './types'

const words = (n: number) => Array.from({ length: n }, () => 'mot').join(' ')
const card = (...lens: number[]): Card => ({
  id: 'x',
  title: 'Test',
  categoryId: 'free',
  status: 'idea',
  sections: lens.map((n, i) => ({ id: String(i), title: `Partie ${i + 1}`, content: n ? `<p>${words(n)}</p>` : '' })),
  checklist: [],
  tags: ['série tv', 'netflix'],
  createdAt: 0,
  updatedAt: 0,
})

describe('description YouTube', () => {
  it('horodatages cumulés à partir de 0:00, sections vides ignorées', () => {
    // 160 mots/min : 160 mots = 1:00, 80 mots = 0:30
    const d = youtubeDescription(card(160, 0, 80, 160), 160)
    expect(d.chapters.map((c) => timecode(c.at))).toEqual(['0:00', '1:00', '1:30'])
    expect(d.text).toContain('0:00 Partie 1\n1:00 Partie 3\n1:30 Partie 4')
    expect(d.text).toContain('#sérietv #netflix')
    expect(d.warnings).toEqual([])
  })
  it('prévient quand YouTube n’affichera pas les chapitres', () => {
    const d = youtubeDescription(card(160, 10), 160)
    expect(d.warnings).toHaveLength(2)
  })
  it('format heures', () => {
    expect(timecode(3725)).toBe('1:02:05')
  })
})
