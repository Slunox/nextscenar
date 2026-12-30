import { beforeEach, describe, expect, it } from 'vitest'
import { mergeCards } from './merge'
import { lookOf } from './library'
import { useStore } from './store'
import { BUILTINS, NO_PREFS, findTemplate, listTemplates, mergeTemplates, removedTemplates } from './templates'
import type { Template, TemplateVar } from './types'
import { adjustCard, buildSections, buildTitle, checkVar, defaultValues, ensureFilm, expand, fillHtml, fillTitle, missingAnswers, removeVar, saveVar, setFilm, varUses } from './variables'

const top = BUILTINS.find((t) => t.id === 'top5')!
const values = (n: number, theme = 'films de SF', mentions = true) => ({ nombre: n, theme, mentions })
const titles = (n: number, m = true) => buildSections(top, values(n, 'x', m)).map((s) => s.title)
const v = (p: Partial<TemplateVar>): TemplateVar => ({ id: 'v', name: 'V', type: 'text', color: '#fff', question: '?', ...p })
const st = () => useStore.getState()

beforeEach(() => useStore.setState({ cards: [], templates: {}, templatePrefs: NO_PREFS }))

describe('remplissage', () => {
  it('répète, compte à rebours et retire les blocs optionnels', () => {
    expect(titles(3)).toEqual(['Intro', '#3', '#2', '#1', 'Mentions honorables', 'Outro'])
    expect(titles(2, false)).toEqual(['Intro', '#2', '#1', 'Outro'])
    expect(expand(BUILTINS.find((t) => t.id === 'upcoming')!, { nombre: 2 }).map((e) => e.rank)).toEqual([undefined, 1, 2, undefined, undefined])
  })
  it('ne dépasse jamais 50 répétitions', () => {
    expect(titles(9999, false)).toHaveLength(52)
  })
  it('écrit les réponses, et signale celles qui manquent', () => {
    expect(buildTitle(top, values(5))).toBe('Top 5 : films de SF')
    expect(buildTitle(top, { nombre: 5 })).toBe('Top 5 : [Thème à compléter]')
    expect(fillTitle('{{d}}', { vars: [v({ id: 'd', type: 'date' })], values: { d: '2026-12-30' } })).toBe('30 décembre 2026')
  })
  it('une réponse ne peut pas injecter de HTML', () => {
    const out = fillHtml('<p><span data-var="t"></span></p>', { vars: [v({ id: 't' })], values: { t: '<img src=x onerror=alert(1)>' } })
    expect(out).toBe('<p>&lt;img src=x onerror=alert(1)&gt;</p>')
  })
  it('« Avis : film » seulement si un film est choisi', () => {
    const serie = BUILTINS[0]
    expect(buildTitle(serie, {}, 'Arcane')).toBe('Avis : Arcane')
    expect(buildTitle(serie, {})).toBe('')
  })
  it('questions obligatoires sans réponse', () => {
    expect(missingAnswers(top, defaultValues(top)).map((x) => x.id)).toEqual(['theme'])
  })
})

describe('changer le nombre sur une fiche', () => {
  const make = (n: number) => {
    const id = st().createCard('top5', undefined, undefined, values(n))
    return st().cards.find((c) => c.id === id)!
  }
  it('5 → 10 : ajoute les places au bon endroit et suit les textes non modifiés', () => {
    const card = make(5)
    st().updateSection(card.id, card.sections[1].id, { content: '<p>Dune</p>' })
    st().setAnswers(card.id, values(10))
    const now = st().cards[0]
    expect(now.title).toBe('Top 10 : films de SF')
    expect(now.sections.map((s) => s.title)).toEqual(titles(10))
    expect(now.sections[6].content).toBe('<p>Dune</p>')
    expect(now.sections.at(-1)!.content).toContain('top 10')
  })
  it('5 → 3 : une place écrite reste, sauf accord', () => {
    const card = make(5)
    st().updateSection(card.id, card.sections[2].id, { content: '<p>Dune</p>' })
    const now = st().cards[0]
    const a = adjustCard(now, values(3))
    expect(a.removed.map((s) => s.title)).toEqual(['#5'])
    expect(a.written.map((s) => s.title)).toEqual(['#4'])
    expect(a.sections.map((s) => s.title)).toEqual(['Intro', '#4', '#3', '#2', '#1', 'Mentions honorables', 'Outro'])
    expect(adjustCard(now, values(3), true).sections.map((s) => s.title)).toEqual(titles(3))
  })
  it('garde les blocs ajoutés à la main, ne ramène pas ceux supprimés, ni un titre retouché', () => {
    const card = make(3)
    st().addSection(card.id, card.sections[0].id)
    st().removeSection(card.id, card.sections[2].id)
    st().updateCard(card.id, { title: 'Mon titre' })
    st().setAnswers(card.id, values(5))
    const now = st().cards[0]
    expect(now.title).toBe('Mon titre')
    expect(now.sections.map((s) => s.title)).toEqual(['Intro', '#5', '#4', 'Nouvelle section', '#3', '#1', 'Mentions honorables', 'Outro'])
  })
  it('texte réécrit par l’éditeur sans changement : toujours considéré comme vierge', () => {
    const card = make(5)
    const outro = card.sections.at(-1)!
    st().updateSection(card.id, outro.id, { content: outro.content.replace(' top', '&nbsp;top') })
    st().setAnswers(card.id, values(3))
    expect(st().cards[0].sections.at(-1)!.content).toContain('top 3')
  })
  it('modifier ou supprimer le modèle ne change pas la fiche', () => {
    const card = make(5)
    st().saveTemplate({ ...top, blocks: [] })
    st().setAnswers(card.id, values(6))
    expect(st().cards[0].sections).toHaveLength(9)
  })
  it('la fusion de deux appareils garde l’origine des blocs et les réponses', () => {
    const base = make(3)
    const remote = { ...base, title: 'Autre', updatedAt: base.updatedAt + 1 }
    const local = { ...base, sections: base.sections.map((s, i) => (i ? s : { ...s, content: '<p>a</p>' })) }
    const m = mergeCards(base, local, remote)
    expect(m.sections[1].origin).toEqual(base.sections[1].origin)
    expect(m.template?.values).toEqual(values(3))
  })
})

describe('variables du modèle', () => {
  it('dit où une variable sert, et la retire partout', () => {
    expect(varUses(top, 'nombre')).toEqual(['Titre de la fiche', 'Bloc 2, #Rang : nombre de répétitions', 'Bloc 4, Outro'])
    const t = removeVar(top, 'nombre')
    expect(t.title).toBe('Top : {{theme}}')
    expect(t.blocks[1].repeat).toBeUndefined()
    expect(varUses(t, 'nombre')).toEqual([])
  })
  it('renommer une réponse met à jour les blocs qui en dépendent', () => {
    const choice = v({ type: 'choice', options: ['drôle', 'sérieux'] })
    const t: Template = { ...top, vars: [choice], blocks: [{ id: 'b', title: '', content: '', showIf: { varId: 'v', is: 'drôle' } }] }
    expect(saveVar(t, { ...choice, options: ['comique', 'sérieux'] }).blocks[0].showIf?.is).toBe('comique')
  })
  it('refuse les réglages impossibles', () => {
    const err = (p: Partial<TemplateVar>) => checkVar(v(p), top)?.field
    expect(err({ name: ' ' })).toBe('name')
    expect(err({ name: 'thème' })).toBe('name')
    expect(err({ name: 'Rang' })).toBe('name')
    expect(err({ type: 'number', min: 5, max: 2 })).toBe('min')
    expect(err({ type: 'number', min: 1, max: 4, quick: [5] })).toBe('options')
    expect(err({ type: 'choice', options: ['a', 'a'] })).toBe('options')
    expect(err({ type: 'choice', options: ['a', 'b'] })).toBeUndefined()
    expect(checkVar({ ...top.vars[0], max: 80 }, top)?.field).toBe('min')
  })
})

describe('bibliothèque', () => {
  it('modèle d’origine modifié puis rétabli', () => {
    st().saveTemplate({ ...top, label: 'Classement' })
    expect(findTemplate('top5', st().templates)!.label).toBe('Classement')
    st().dropTemplate('top5')
    expect(findTemplate('top5', st().templates)).toBe(top)
  })
  it('ordre choisi, nouveaux à la fin', () => {
    const saved = { moi: { ...top, id: 'moi', updatedAt: 1 } }
    expect(listTemplates(saved, NO_PREFS).at(-1)!.id).toBe('moi')
    expect(listTemplates(saved, { ...NO_PREFS, order: ['free', 'moi'] }).slice(0, 2).map((t) => t.id)).toEqual(['free', 'moi'])
  })
  it('modèle d’origine supprimé : absent de la liste, mais gardé dans sa dernière version', () => {
    st().saveTemplate({ ...top, label: 'Classement' })
    st().createCard('top5')
    st().setTemplatePrefs({ removed: ['top5'] })
    expect(listTemplates(st().templates, st().templatePrefs)).toHaveLength(BUILTINS.length - 1)
    expect(removedTemplates(st().templates, st().templatePrefs).map((t) => t.label)).toEqual(['Classement'])
    expect(lookOf(st().cards[0], st().templates).label).toBe('Classement')
  })
  it('un modèle supprimé laisse son nom et sa couleur à ses fiches', () => {
    st().saveTemplate({ ...top, id: 'moi', label: 'Le duel', color: '#123456' })
    st().createCard('moi')
    st().dropTemplate('moi')
    expect(lookOf(st().cards[0], st().templates)).toMatchObject({ label: 'Le duel', color: '#123456' })
  })
  it('synchro : le plus récent gagne, une suppression aussi', () => {
    const a = { ...top, updatedAt: 5 }
    const r = mergeTemplates({ a, b: a, c: { ...a, updatedAt: 9 } }, { a: { id: 'a', gone: true, updatedAt: 6 }, c: a, d: a })
    expect(r.merged.a).toMatchObject({ gone: true })
    expect(r.merged.d).toBe(a)
    expect(r.newer.sort()).toEqual(['b', 'c'])
  })
})

describe('film de la fiche', () => {
  const free = BUILTINS.find((t) => t.id === 'free')!
  it('écrit dans un texte, il est demandé à la création', () => {
    expect(ensureFilm(free)).toBe(free)
    expect(ensureFilm({ ...free, title: 'Avis : {{film}}' }).needsMedia).toBe(true)
    expect(ensureFilm({ ...free, blocks: [{ id: 'b', title: '', content: '<p><span data-var="film"></span></p>' }] }).needsMedia).toBe(true)
  })
  it('retiré du modèle, il quitte les textes', () => {
    const off = setFilm(BUILTINS.find((t) => t.id === 'movie-review')!, false)
    expect(off).toMatchObject({ needsMedia: false, title: 'Avis :' })
    expect(varUses(off, 'film')).toEqual([])
    expect(setFilm(off, true)).toMatchObject({ needsMedia: true, title: 'Avis :' })
  })
})
