/**
 * Lecture d'un modèle venu d'un fichier. Il peut avoir été écrit par quelqu'un d'autre :
 * chaque champ est vérifié et les textes sont réduits à la mise en forme simple.
 */
import type { NewTemplate } from './addTemplate'
import type { Template, TemplateBlock, TemplateVar, Tone, VarType } from './types'
import { TEMPLATE_COLORS, VAR_COLORS } from './templates'
import { FILM, MAX_OPTIONS, MAX_VARS, RANK, checkVar, varSpan } from './variables'
import { uid } from './uid'

const MAX_BLOCKS = 100
const TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'mark', 'code', 'pre', 'hr'])
const TYPES: VarType[] = ['number', 'text', 'choice', 'bool', 'date', 'media']
const TONES: string[] = ['positive', 'negative'] satisfies Tone[]
const ID = /^[\w-]{1,40}$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const list = (v: unknown) => (Array.isArray(v) ? v : [])
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && Math.abs(v) < 1e6 ? v : undefined)
const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)

/** Ne garde que les balises simples, sans attribut, et les pastilles de variables ; le reste devient du texte */
export function cleanHtml(html: string): string {
  const text = (s: string) => s.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  let out = ''
  let at = 0
  for (const m of html.matchAll(/<(\/?)([a-z][a-z0-9]*)((?:\s[^>]*)?)\/?>/gi)) {
    out += text(html.slice(at, m.index))
    at = m.index + m[0].length
    const tag = m[2].toLowerCase()
    if (TAGS.has(tag)) out += `<${m[1]}${tag}>`
    else if (tag === 'span' && !m[1]) {
      const id = /\sdata-var="([\w-]{1,40})"/.exec(m[3])?.[1]
      if (id) out += varSpan(id)
    }
  }
  return out + text(html.slice(at))
}

function parseVar(raw: Obj, i: number): TemplateVar | null {
  const id = raw.id
  const type = raw.type as VarType
  if (typeof id !== 'string' || !ID.test(id) || id === RANK || id === FILM || !TYPES.includes(type)) return null
  const v: TemplateVar = { id, type, name: str(raw.name, 30), color: color(raw.color, VAR_COLORS[i % VAR_COLORS.length]), question: str(raw.question, 200) }
  if (raw.required === true) v.required = true
  if (raw.free === true) v.free = true
  if (type === 'number') {
    v.quick = list(raw.quick).map(int).filter((n) => n !== undefined).slice(0, 6)
    if (int(raw.min) !== undefined) v.min = int(raw.min)
    if (int(raw.max) !== undefined) v.max = int(raw.max)
    if (int(raw.def) !== undefined) v.def = int(raw.def)
  }
  if (type === 'choice') v.options = list(raw.options).map((o) => str(o, 100)).slice(0, MAX_OPTIONS)
  if ((type === 'choice' || type === 'text') && raw.def) v.def = str(raw.def, 300) || undefined
  if (type === 'text' && raw.example) v.example = str(raw.example, 100)
  if (type === 'bool') v.def = raw.def === true
  if (type === 'date' && raw.today === true) v.today = true
  if (type === 'date' && /^\d{4}-\d\d-\d\d$/.test(str(raw.def, 20))) v.def = str(raw.def, 20)
  // le film par défaut n'est pas repris : son affiche serait chargée depuis une adresse choisie par l'auteur du fichier
  if (type === 'media' && (raw.mediaType === 'tv' || raw.mediaType === 'movie')) v.mediaType = raw.mediaType
  return v
}

function parseBlock(raw: Obj, vars: TemplateVar[], seen: Set<string>): TemplateBlock {
  const typeOf = (id: unknown) => vars.find((v) => v.id === id)?.type
  const known = typeof raw.id === 'string' && ID.test(raw.id) && !seen.has(raw.id)
  const b: TemplateBlock = { id: known ? (raw.id as string) : uid(), title: str(raw.title, 200), content: cleanHtml(str(raw.content, 50_000)) }
  seen.add(b.id)
  if (raw.hint) b.hint = str(raw.hint, 300)
  if (raw.spoiler === true) b.spoiler = true
  if (TONES.includes(raw.tone as string)) b.tone = raw.tone as Tone
  if (raw.withMedia === true) b.withMedia = true
  if (typeOf(raw.mediaVar) === 'media') b.mediaVar = raw.mediaVar as string
  const items = list(raw.items).filter(isObj).slice(0, 50).map((i) => ({ id: uid(), content: cleanHtml(str(i.content, 50_000)) }))
  if (items.length) b.items = items
  if (isObj(raw.repeat) && typeOf(raw.repeat.varId) === 'number') b.repeat = { varId: raw.repeat.varId as string, ...(raw.repeat.asc === true && { asc: true }) }
  if (isObj(raw.showIf)) {
    const { varId, is } = raw.showIf
    const v = vars.find((x) => x.id === varId)
    if (v?.type === 'bool') b.showIf = { varId: v.id, is: is !== false }
    if (v?.type === 'choice') b.showIf = { varId: v.id, is: typeof is === 'string' ? is : v.options![0] }
  }
  return b
}

/** Modèle vérifié, ou null si l'essentiel manque */
export function parseTemplate(raw: unknown): NewTemplate | null {
  if (!isObj(raw) || !str(raw.label, 60).trim() || !Array.isArray(raw.blocks)) return null
  const base: NewTemplate = {
    label: str(raw.label, 60),
    emoji: str(raw.emoji, 8) || '✨',
    color: color(raw.color, TEMPLATE_COLORS[0]),
    description: str(raw.description, 200),
    needsMedia: raw.needsMedia === true,
    title: str(raw.title, 200),
    vars: [],
    blocks: [],
    checklist: list(raw.checklist).map((c) => str(c, 200)).filter(Boolean).slice(0, 50),
    tags: list(raw.tags).map((t) => str(t, 40)).filter(Boolean).slice(0, 20),
  }
  if (typeof raw.targetMinutes === 'number' && raw.targetMinutes > 0) base.targetMinutes = Math.min(240, raw.targetMinutes)
  list(raw.vars).filter(isObj).slice(0, MAX_VARS).forEach((r, i) => {
    const v = parseVar(r, i)
    // une variable incohérente (bornes inversées, nom en double…) est écartée
    if (v && !base.vars.some((x) => x.id === v.id) && !checkVar(v, { ...base, id: '', updatedAt: 0 })) base.vars.push(v)
  })
  const seen = new Set<string>()
  base.blocks = raw.blocks.filter(isObj).slice(0, MAX_BLOCKS).map((b) => parseBlock(b, base.vars, seen))
  if (!base.blocks.length) return null
  return base
}

export const templateToFile = ({ id: _id, updatedAt: _at, ...template }: Template) => (void _id, void _at, JSON.stringify({ app: 'nextscenar', kind: 'template', version: 1, template }, null, 2))

export function readTemplateFile(text: string): NewTemplate {
  const data: unknown = JSON.parse(text)
  const t = isObj(data) && data.kind === 'template' ? parseTemplate(data.template) : null
  if (!t) throw new Error('format inconnu')
  return t
}

export function downloadTemplate(t: Template) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([templateToFile(t)], { type: 'application/json' }))
  a.download = `modele-${t.label.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase().replace(/^-|-$/g, '') || 'fiche'}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
