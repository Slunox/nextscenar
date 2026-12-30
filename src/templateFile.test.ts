import { describe, expect, it } from 'vitest'
import { parseBackup } from './backupFile'
import { templateFromCard } from './cardTemplate'
import { cleanHtml, parseTemplate, readTemplateFile, templateToFile } from './templateFile'
import { BUILTINS } from './templates'
import type { Card } from './types'
import { buildSections } from './variables'

describe('fichier de modèle', () => {
  it('aller-retour : rien n’est perdu', () => {
    for (const b of BUILTINS) {
      const { id: _i, updatedAt: _u, ...t } = b
      void _i
      void _u
      expect(JSON.parse(JSON.stringify(readTemplateFile(templateToFile(b))))).toEqual(JSON.parse(JSON.stringify(t)))
    }
  })
  it('nettoie les textes : ni script, ni attribut, ni balise inconnue', () => {
    expect(cleanHtml('<p onclick="x()">a <strong>b</strong></p>')).toBe('<p>a <strong>b</strong></p>')
    expect(cleanHtml('<img src=x onerror=alert(1)>ok')).toBe('ok')
    expect(cleanHtml('<script>alert(1)</script>')).toBe('alert(1)')
    expect(cleanHtml('<img alt=">" onerror=alert(1)>')).toBe('" onerror=alert(1)&gt;')
    expect(cleanHtml('<svg/onload=alert(1)>')).not.toMatch(/<svg/)
    expect(cleanHtml('<<b>script>')).toBe('&lt;<b>script&gt;')
    expect(cleanHtml('<p><span data-var="nombre" onclick="x()"></span> &lt;</p>')).toBe('<p><span data-var="nombre"></span> &lt;</p>')
    expect(cleanHtml('<span data-var="a&quot;b">x</span>')).toBe('x')
  })
  it('refuse un fichier qui n’est pas un modèle', () => {
    expect(() => readTemplateFile('{"app":"nextscenar","cards":[]}')).toThrow()
    expect(() => readTemplateFile('pas du json')).toThrow()
    expect(parseTemplate({ label: 'x', blocks: [] })).toBeNull()
  })
  it('écarte ce qui est incohérent sans refuser le reste', () => {
    const t = parseTemplate({
      label: 'X',
      color: 'red;background:url(//x)',
      vars: [{ id: 'n', name: 'N', type: 'number', min: 9, max: 2 }, { id: 'rang', name: 'R', type: 'text' }, { id: 'm', name: 'M', type: 'media', def: { title: 'a', poster: 'http://x' } }],
      blocks: [{ id: 'a', title: 'A', repeat: { varId: 'n' }, tone: 'zzz' }, { id: 'a', title: 'B', mediaVar: 'm' }, 'nul'],
    })!
    expect(t.vars).toEqual([expect.not.objectContaining({ def: expect.anything() })])
    expect(t.color).toMatch(/^#/)
    expect(t.blocks).toHaveLength(2)
    expect(t.blocks[0].repeat).toBeUndefined()
    expect(t.blocks[0].id).not.toBe(t.blocks[1].id)
  })
})

describe('sauvegarde', () => {
  it('reprend les modèles et le lien des fiches', () => {
    const top = BUILTINS.find((t) => t.id === 'top5')!
    const card = { id: 'c', title: 'T', categoryId: 'moi', look: { label: 'Moi', emoji: '✨', color: '#123456' }, template: { source: top, values: { nombre: 3 } }, sections: buildSections(top, { nombre: 3 }) }
    const r = parseBackup(JSON.stringify({ cards: [card, { ...card, id: 'd', template: { source: 'abîmé' } }], templates: { moi: { ...top, id: 'moi' }, x: { id: 'x', gone: true } } }))
    expect(r.templates.map((t) => t.id)).toEqual(['moi'])
    expect(r.cards[0].template?.source.vars).toHaveLength(3)
    expect(r.cards[0].sections[1].origin).toEqual({ block: expect.any(String), rank: 3 })
    expect(r.cards[1].template).toBeUndefined()
  })
  it('une ancienne sauvegarde sans modèle se lit toujours', () => {
    expect(parseBackup('[{"id":"a","title":"A"}]')).toMatchObject({ templates: [], skipped: 0 })
  })
})

describe('fiche → modèle', () => {
  const card = {
    id: 'c', title: 'Avis : Dune', media: { title: 'Dune', type: 'movie' }, checklist: [{ id: '1', text: 'Miniature', done: true }], tags: ['sf'],
    sections: [{ id: 's', title: '#1 — Alien', media: { title: 'Alien', type: 'movie' }, content: '<p>Texte</p>', items: [{ id: 'i', content: '<p>Sous</p>' }], tone: 'positive' }],
  } as unknown as Card
  const look = { label: 'Top', emoji: '🏆', color: '#f5b83d' }
  it('sans les textes', () => {
    const t = templateFromCard(card, ' Duel ', look, false)
    expect(t).toMatchObject({ label: 'Duel', title: 'Avis : {{film}}', needsMedia: true, checklist: ['Miniature'], tags: ['sf'] })
    expect(t.blocks[0]).toMatchObject({ title: '#1', content: '', withMedia: true, tone: 'positive', items: [{ content: '' }] })
  })
  it('avec les textes', () => {
    expect(templateFromCard(card, 'Duel', look, true).blocks[0]).toMatchObject({ content: '<p>Texte</p>', items: [{ content: '<p>Sous</p>' }] })
  })
})
