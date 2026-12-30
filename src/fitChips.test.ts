import { describe, expect, it } from 'vitest'
import { fitChips } from './fitChips'

describe('filtres sur la ligne', () => {
  const w = [100, 100, 100, 100] // 106 chacun avec l'espace
  it('tous, s’ils tiennent', () => expect(fitChips(w, 424, 50)).toEqual([0, 1, 2, 3]))
  it('sinon les premiers, avec la place de « Plus »', () => expect(fitChips(w, 423, 50)).toEqual([0, 1, 2]))
  it('le filtre actif reste visible', () => {
    expect(fitChips(w, 300, 50, 1)).toEqual([0, 1])
    expect(fitChips(w, 300, 50, 3)).toEqual([0, 3])
    expect(fitChips(w, 60, 50, 2)).toEqual([2])
  })
})
