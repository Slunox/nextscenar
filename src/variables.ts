/**
 * Variables d'un modèle : remplacement dans les titres et les textes, blocs répétés ou optionnels,
 * et passage d'une fiche existante à d'autres réponses (un top 5 qui devient un top 10).
 *
 * Dans un titre, une variable s'écrit {{id}} ; dans un texte (HTML de TipTap), <span data-var="id"></span>.
 */
import type { Card, MediaInfo, Section, Template, TemplateBlock, TemplateVar, VarValue, Values } from './types'
import { uid } from './uid'

export const MAX_VARS = 20
export const MAX_OPTIONS = 20
export const MAX_REPEAT = 50

/** toujours disponibles : la place dans un bloc répété, et le film ou la série de la fiche */
export const RANK = 'rang'
export const FILM = 'film'

const TITLE_TOKEN = /\{\{([\w-]+)\}\}/g
const HTML_TOKEN = /<span data-var="([\w-]+)"[^>]*>[^<]*<\/span>/g

export const varToken = (id: string) => `{{${id}}}`
export const varSpan = (id: string) => `<span data-var="${id}"></span>`

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const isEmpty = (v: VarValue) => v === undefined || v === null || v === ''

/** Date du jour au format AAAA-MM-JJ, à l'heure locale */
const todayIso = () => new Date().toLocaleDateString('sv')

export const defaultValue = (v: TemplateVar): VarValue => (v.type === 'date' && v.today ? todayIso() : v.type === 'bool' ? !!v.def : v.def)
export const defaultValues = (t: Template): Values => Object.fromEntries(t.vars.map((v) => [v.id, defaultValue(v)]))

/** Réponse telle qu'elle s'écrit dans la fiche ; undefined : pas encore de réponse */
export function valueText(v: TemplateVar, value: VarValue): string | undefined {
  if (v.type === 'bool') return value ? 'oui' : 'non'
  if (isEmpty(value)) return undefined
  if (v.type === 'media') return (value as MediaInfo).title
  if (v.type === 'date') {
    const d = new Date(`${value}T12:00`)
    return Number.isNaN(d.getTime()) ? undefined : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  }
  return String(value).trim() || undefined
}

export interface Fill {
  vars: TemplateVar[]
  values: Values
  film?: string
  rank?: number
}

/** Morceau de titre : texte fixe, ou valeur d'une variable (`missing` : à compléter) */
export interface Piece {
  text: string
  id?: string
  missing?: boolean
}

function resolve(id: string, f: Fill): Piece {
  if (id === RANK) return { id, text: f.rank === undefined ? '' : String(f.rank) }
  if (id === FILM) return f.film ? { id, text: f.film } : { id, text: 'film à choisir', missing: true }
  const v = f.vars.find((x) => x.id === id)
  if (!v) return { text: '' }
  const text = valueText(v, f.values[id])
  return text === undefined ? { id, text: `${v.name} à compléter`, missing: true } : { id, text }
}

export function titlePieces(title: string, f: Fill): Piece[] {
  const out: Piece[] = []
  let at = 0
  for (const m of title.matchAll(TITLE_TOKEN)) {
    if (m.index > at) out.push({ text: title.slice(at, m.index) })
    out.push(resolve(m[1], f))
    at = m.index + m[0].length
  }
  if (at < title.length) out.push({ text: title.slice(at) })
  return out
}

export const fillTitle = (title: string, f: Fill) =>
  titlePieces(title, f)
    .map((p) => (p.missing ? `[${p.text}]` : p.text))
    .join('')
    .trim()

/** Texte d'un bloc : `mark` entoure les valeurs pour l'aperçu */
export const fillHtml = (html: string, f: Fill, mark = false) =>
  html.replace(HTML_TOKEN, (_, id: string) => {
    const p = resolve(id, f)
    if (p.missing) return `<mark>[${esc(p.text)}]</mark>`
    return mark && p.text ? `<span class="tv-val">${esc(p.text)}</span>` : esc(p.text)
  })

const usesToken = (s: string, id: string) => s.includes(varToken(id)) || s.includes(`data-var="${id}"`)

/* ---------------- Du modèle aux blocs de la fiche ---------------- */

export interface Expanded {
  block: TemplateBlock
  rank?: number
}

export const repeatCount = (t: Template, block: TemplateBlock, values: Values) => {
  if (!block.repeat) return 1
  const v = t.vars.find((x) => x.id === block.repeat!.varId)
  const n = Number(values[block.repeat.varId] ?? (v && defaultValue(v)) ?? v?.min ?? 1)
  return Number.isFinite(n) ? Math.max(0, Math.min(MAX_REPEAT, Math.round(n))) : 1
}

export function isShown(t: Template, block: TemplateBlock, values: Values) {
  if (!block.showIf) return true
  const v = t.vars.find((x) => x.id === block.showIf!.varId)
  if (!v) return true
  return v.type === 'bool' ? !!values[v.id] === (block.showIf.is !== false) : values[v.id] === block.showIf.is
}

/** Blocs de la fiche, dans l'ordre : les répétés dépliés, les optionnels absents retirés */
export function expand(t: Template, values: Values): Expanded[] {
  return t.blocks.flatMap((block): Expanded[] => {
    if (!isShown(t, block, values)) return []
    if (!block.repeat) return [{ block }]
    const n = repeatCount(t, block, values)
    return Array.from({ length: n }, (_, i) => ({ block, rank: block.repeat!.asc ? i + 1 : n - i }))
  })
}

const originKey = (o: NonNullable<Section['origin']>) => `${o.block}#${o.rank ?? ''}`

export function buildSections(t: Template, values: Values, film?: string): Section[] {
  return expand(t, values).map(({ block, rank }) => {
    const f: Fill = { vars: t.vars, values, film, rank }
    const linked = block.mediaVar ? (values[block.mediaVar] as MediaInfo | undefined) : undefined
    const section: Section = {
      id: uid(),
      title: fillTitle(block.title, f),
      hint: block.hint || undefined,
      spoiler: block.spoiler || undefined,
      tone: block.tone,
      content: fillHtml(block.content, f),
      mediaSlot: block.withMedia || !!block.mediaVar || undefined,
      media: linked && typeof linked === 'object' ? linked : undefined,
      items: block.items?.length ? block.items.map((i) => ({ id: uid(), content: fillHtml(i.content, f) })) : undefined,
      origin: rank === undefined ? { block: block.id } : { block: block.id, rank },
    }
    return Object.fromEntries(Object.entries(section).filter(([, v]) => v !== undefined)) as unknown as Section
  })
}

/** Titre de la fiche ; sans film choisi, un titre qui en dépend n'a pas de sens : vide */
export const buildTitle = (t: Template, values: Values, film?: string) => (!t.title || (!film && usesToken(t.title, FILM)) ? '' : fillTitle(t.title, { vars: t.vars, values, film }))

/* ---------------- Changer les réponses d'une fiche existante ---------------- */

export interface Adjustment {
  sections: Section[]
  title: string
  added: Section[]
  /** retirés sans risque : rien n'y a été écrit */
  removed: Section[]
  /** devraient partir, mais contiennent quelque chose */
  written: Section[]
}

/** Texte comparable : l'éditeur peut réécrire le HTML (espaces, <p> autour) sans que rien n'ait changé */
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Un bloc encore tel que le modèle l'a créé (aucun texte, film ou sous-bloc ajouté) */
function untouched(s: Section, was: Section | undefined) {
  if (s.conflict || plain(s.content) !== plain(was?.content ?? '')) return false
  if (s.media && s.media.title !== was?.media?.title) return false
  const text = (x?: Section) => (x?.items ?? []).map((i) => plain(i.content)).filter(Boolean)
  return JSON.stringify(text(s)) === JSON.stringify(text(was)) && (!was || s.title === was.title || !s.title.trim())
}

/**
 * Applique d'autres réponses à une fiche : ajoute les blocs manquants à leur place, retire ceux en trop.
 * Un bloc où l'on a écrit n'est retiré que si `dropWritten` ; un texte retouché à la main n'est jamais réécrit.
 */
export function adjustCard(card: Card, values: Values, dropWritten = false): Adjustment {
  const from = card.template
  if (!from) return { sections: card.sections, title: card.title, added: [], removed: [], written: [] }
  const film = card.media?.title
  const before = new Map(buildSections(from.source, from.values, film).map((s) => [originKey(s.origin!), s]))
  const target = buildSections(from.source, values, film)
  const after = new Map(target.map((s) => [originKey(s.origin!), s]))

  const removed: Section[] = []
  const written: Section[] = []
  const kept: Section[] = []
  for (const s of card.sections) {
    const key = s.origin && originKey(s.origin)
    const was = key ? before.get(key) : undefined
    const next = key ? after.get(key) : undefined
    if (key && !next && was) {
      if (untouched(s, was)) {
        removed.push(s)
        continue
      }
      written.push(s)
      if (dropWritten) continue
    }
    if (!was || !next) {
      kept.push(s)
      continue
    }
    const patch: Partial<Section> = {}
    if (s.title === was.title && next.title !== was.title) patch.title = next.title
    if (next.content !== was.content && plain(s.content) === plain(was.content)) patch.content = next.content
    if (next.media?.title !== was.media?.title && s.media?.title === was.media?.title) patch.media = next.media
    if (s.items?.length && was.items && next.items && s.items.length === was.items.length)
      patch.items = s.items.map((i, k) => (plain(i.content) === plain(was.items![k].content) && next.items![k].content !== was.items![k].content ? { ...i, content: next.items![k].content } : i))
    kept.push(Object.keys(patch).length ? { ...s, ...patch } : s)
  }

  // blocs nouveaux : juste après celui qui les précède dans le modèle ; un bloc supprimé à la main ne revient pas
  const present = new Set(kept.map((s) => s.origin && originKey(s.origin)))
  const added: Section[] = []
  target.forEach((s, i) => {
    const key = originKey(s.origin!)
    if (present.has(key) || before.has(key)) return
    let at = 0
    for (let k = i - 1; k >= 0; k--) {
      const prev = originKey(target[k].origin!)
      const found = kept.findLastIndex((x) => x.origin && originKey(x.origin) === prev)
      if (found >= 0) {
        at = found + 1
        break
      }
    }
    kept.splice(at, 0, s)
    present.add(key)
    added.push(s)
  })

  const oldTitle = buildTitle(from.source, from.values, film)
  const title = oldTitle && card.title === oldTitle ? buildTitle(from.source, values, film) || card.title : card.title
  return { sections: kept, title, added, removed, written }
}

/* ---------------- Édition du modèle ---------------- */

/** Endroits du modèle où une variable sert, en clair */
export function varUses(t: Template, id: string): string[] {
  const names: Fill = { vars: [], values: {} }
  const out = usesToken(t.title, id) ? ['Titre de la fiche'] : []
  t.blocks.forEach((b, i) => {
    const label = `Bloc ${i + 1}, ${blockName(b.title, t.vars) || fillTitle(b.title, names) || 'sans titre'}`
    if ([b.title, b.content, ...(b.items ?? []).map((x) => x.content)].some((s) => usesToken(s, id))) out.push(label)
    if (b.repeat?.varId === id) out.push(`${label} : nombre de répétitions`)
    if (b.showIf?.varId === id) out.push(`${label} : affiché ou non`)
    if (b.mediaVar === id) out.push(`${label} : film ou série lié`)
  })
  return out
}

export const reservedName = (id: string) => (id === RANK ? 'Rang' : id === FILM ? 'Film de la fiche' : undefined)

/** Titre d'un bloc avec le nom des variables à la place des valeurs */
export const blockName = (title: string, vars: TemplateVar[]) => title.replace(TITLE_TOKEN, (_, id: string) => reservedName(id) ?? vars.find((v) => v.id === id)?.name ?? '').trim()

/** Une variable qui pilote un bloc garde son type */
export const drivesBlock = (t: Template, id: string) => t.blocks.some((b) => b.repeat?.varId === id || b.showIf?.varId === id || b.mediaVar === id)

const tidy = (s: string) => s.replace(/ {2,}/g, ' ').trim()

/** Retire une variable du modèle et de tous les endroits où elle sert */
export function removeVar(t: Template, id: string): Template {
  const title = (s: string) => (usesToken(s, id) ? tidy(s.replaceAll(varToken(id), '')) : s)
  const html = (s: string) => (usesToken(s, id) ? s.replace(HTML_TOKEN, (m, x: string) => (x === id ? '' : m)).replace(/ {2,}/g, ' ') : s)
  return {
    ...t,
    title: title(t.title),
    vars: t.vars.filter((v) => v.id !== id),
    blocks: t.blocks.map((b) => {
      const out: TemplateBlock = { ...b, title: title(b.title), content: html(b.content) }
      if (b.items) out.items = b.items.map((i) => ({ ...i, content: html(i.content) }))
      if (b.repeat?.varId === id) delete out.repeat
      if (b.showIf?.varId === id) delete out.showIf
      if (b.mediaVar === id) delete out.mediaVar
      return out
    }),
  }
}

/** La fiche porte sur un film, ou non ; sans lui, sa variable est retirée des textes */
export const setFilm = (t: Template, on: boolean): Template => ({ ...(on ? t : removeVar(t, FILM)), needsMedia: on })

/** « Film de la fiche » écrit quelque part : le film doit être demandé à la création */
export const ensureFilm = (t: Template): Template => (!t.needsMedia && varUses(t, FILM).length ? { ...t, needsMedia: true } : t)

/** Enregistre une variable ; les conditions qui visaient une réponse renommée la suivent */
export function saveVar(t: Template, v: TemplateVar): Template {
  const old = t.vars.find((x) => x.id === v.id)
  if (!old) return { ...t, vars: [...t.vars, v] }
  const options = v.options ?? []
  const follow = (is: string | boolean | undefined) => {
    if (v.type !== 'choice' || options.includes(is as string)) return is
    const same = (old.options ?? []).length === options.length ? options[(old.options ?? []).indexOf(is as string)] : undefined
    return same ?? options[0]
  }
  return {
    ...t,
    vars: t.vars.map((x) => (x.id === v.id ? v : x)),
    blocks: t.blocks.map((b) => (b.showIf?.varId === v.id ? { ...b, showIf: { ...b.showIf, is: follow(b.showIf.is) } } : b)),
  }
}

export interface VarError {
  field: 'name' | 'min' | 'options' | 'def'
  message: string
}

/** Vérifie une variable avant de l'enregistrer */
export function checkVar(v: TemplateVar, t: Template): VarError | undefined {
  const name = v.name.trim()
  if (!name) return { field: 'name', message: 'Donne un nom à la variable.' }
  const key = name.toLocaleLowerCase('fr')
  if (key === 'rang' || key === 'film de la fiche') return { field: 'name', message: `« ${name} » est un nom réservé : l’appli le remplit toute seule.` }
  if (t.vars.some((x) => x.id !== v.id && x.name.toLocaleLowerCase('fr') === key)) return { field: 'name', message: 'Une variable porte déjà ce nom.' }
  if (v.type === 'number') {
    const min = v.min ?? 0
    const max = v.max ?? MAX_REPEAT
    if (min > max) return { field: 'min', message: 'Le minimum doit être plus petit que le maximum.' }
    if (max > MAX_REPEAT && t.blocks.some((b) => b.repeat?.varId === v.id)) return { field: 'min', message: `Un bloc se répète ${MAX_REPEAT} fois au maximum.` }
    const quick = v.quick ?? []
    if (quick.some((n) => !(n >= min && n <= max))) return { field: 'options', message: `Les boutons vont de ${min} à ${max}.` }
    if (new Set(quick).size < quick.length) return { field: 'options', message: 'Deux boutons sont identiques.' }
    if (!quick.length && !v.free) return { field: 'options', message: 'Ajoute un bouton, ou autorise un autre nombre.' }
    if (!isEmpty(v.def) && !(Number(v.def) >= min && Number(v.def) <= max)) return { field: 'def', message: `La réponse par défaut va de ${min} à ${max}.` }
    if (!isEmpty(v.def) && !v.free && !quick.includes(Number(v.def))) return { field: 'def', message: 'La réponse par défaut doit être un des boutons.' }
  }
  if (v.type === 'choice') {
    const options = (v.options ?? []).map((o) => o.trim())
    if (options.length < 2) return { field: 'options', message: 'Il faut au moins deux réponses.' }
    if (options.some((o) => !o)) return { field: 'options', message: 'Une réponse est vide.' }
    if (new Set(options).size < options.length) return { field: 'options', message: 'Deux réponses sont identiques.' }
  }
}

/** Questions obligatoires restées sans réponse */
export const missingAnswers = (t: Template, values: Values) => t.vars.filter((v) => v.required && v.type !== 'bool' && valueText(v, values[v.id]) === undefined)
