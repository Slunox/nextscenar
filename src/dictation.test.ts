import { describe, expect, it } from 'vitest'
import { spokenEntries, spokenToPieces } from './dictation'

describe('spokenToPieces', () => {
  it('met une majuscule en début de texte et de phrase', () => {
    expect(spokenToPieces('une série dont tout le monde parle', '')).toEqual(['Une série dont tout le monde parle'])
    expect(spokenToPieces('la suite', 'Fin de phrase.')).toEqual([' La suite'])
  })
  it('ajoute un espace avec le texte qui précède, sans majuscule au milieu d’une phrase', () => {
    expect(spokenToPieces('et la suite', 'Le début')).toEqual([' et la suite'])
    expect(spokenToPieces('et la suite', 'Le début ')).toEqual(['et la suite'])
  })
  it('remplace la ponctuation dictée', () => {
    expect(spokenToPieces('bonjour virgule ça va point d’interrogation', '')).toEqual(['Bonjour, ça va ?'])
    expect(spokenToPieces('voilà deux points le verdict point', '')).toEqual(['Voilà : le verdict.'])
    expect(spokenToPieces('virgule non', 'Oui')).toEqual([', non'])
  })
  it('garde « point » au milieu d’une phrase', () => {
    expect(spokenToPieces('mon point de vue', '')).toEqual(['Mon point de vue'])
  })
  it('passe à la ligne sur commande', () => {
    expect(spokenToPieces('fin du paragraphe point à la ligne nouveau départ', '')).toEqual(['Fin du paragraphe.', { newline: true }, 'Nouveau départ'])
  })
})

describe('spokenEntries', () => {
  it('découpe en entrées courtes, sans point final', () => {
    expect(spokenEntries('charger le micro point à la ligne vérifier la lumière')).toEqual(['Charger le micro', 'Vérifier la lumière'])
  })
})
