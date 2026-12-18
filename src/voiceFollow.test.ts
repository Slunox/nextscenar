import { describe, expect, it } from 'vitest'
import { locate, sameWord, splitWords } from './voiceFollow'

const script = splitWords(
  "Une série dont tout le monde parle, à raison ? Après trois ans d'attente, Arcane revient avec une saison finale qui divise. " +
    "L'animation reste à couper le souffle, et l'Été de Piltover est une séquence que je n'oublierai pas. " +
    'Le dernier acte se précipite, mais la fin reste à la hauteur.',
)
const at = (w: string, nth = 0) => script.reduce<number[]>((a, x, i) => (x === w ? [...a, i] : a), [])[nth]

describe('splitWords / sameWord', () => {
  it('simplifie les mots', () => {
    expect(splitWords("L'Été de Piltover !")).toEqual(['l', 'ete', 'de', 'piltover'])
  })
  it('tolère les terminaisons', () => {
    expect(sameWord('precipite', 'precipitent')).toBe(true)
    expect(sameWord('divise', 'divisee')).toBe(true)
    expect(sameWord('acte', 'arcane')).toBe(false)
  })
})

describe('locate', () => {
  it('suit la lecture pas à pas', () => {
    expect(locate(script, splitWords('une série dont tout'), 0)).toBe(at('tout'))
    expect(locate(script, splitWords('après trois ans'), at('raison'))).toBe(at('ans'))
  })
  it('reconnaît malgré une erreur de reconnaissance', () => {
    expect(locate(script, splitWords('arcane revient avec une saison finale qui devise'), at('ans'))).toBe(at('divise'))
  })
  it('ne bouge pas sur des petits mots seuls', () => {
    expect(locate(script, splitWords('le'), at('raison'))).toBeNull()
  })
  it('retrouve un passage sauté plus loin', () => {
    expect(locate(script, splitWords('le dernier acte se précipite'), 0)).toBe(at('precipite'))
  })
  it('ignore ce qui n’est pas dans le script', () => {
    expect(locate(script, splitWords('attends je recommence la prise'), at('raison'))).toBeNull()
  })
  it('préfère la répétition la plus proche', () => {
    // « une » revient plusieurs fois : « avec une saison » désigne la bonne
    expect(locate(script, splitWords('avec une saison'), at('revient'))).toBe(at('saison'))
  })
})
