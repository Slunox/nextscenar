import { expect, it } from 'vitest'
import { toneBalance } from './tone'
import type { Section, Tone } from './types'

const s = (tone?: Tone, content = ''): Section => ({ id: 'x', title: '', content, tone })

it('balance : +1 / −1 par section, quelle que soit la longueur du texte', () => {
  expect(toneBalance([s('positive'), s('positive'), s('negative', '<p>un très long texte</p>'), s()])).toEqual({ positive: 2, negative: 1, neutral: 1, score: 1 })
})
