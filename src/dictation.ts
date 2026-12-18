import { create } from 'zustand'
import { toast } from './notify'

/**
 * Dictée vocale d'une section, avec la reconnaissance vocale du navigateur
 * (Chrome, Edge, Safari ; pas Firefox). Une seule section dicte à la fois.
 */

type Rec = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecCtor = new () => Rec

const Ctor = (): RecCtor | undefined => {
  const w = globalThis as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const dictationSupported = () => !!Ctor()

/** morceau de texte à insérer, ou passage à un nouveau paragraphe */
export type Piece = string | { newline: true }

// ponctuation dite à voix haute ; « point » seul n'est reconnu qu'en fin de phrase (« point de vue » reste du texte)
const SPOKEN: [RegExp, string][] = [
  [/\s*\bpoints? de suspension\b/gi, '…'],
  [/\s*\bpoint d['’ ]interrogation\b/gi, ' ?'],
  [/\s*\bpoint d['’ ]exclamation\b/gi, ' !'],
  [/\s*\bdeux[- ]points\b/gi, ' :'],
  [/\s*\bpoint[- ]virgule\b/gi, ' ;'],
  [/\s*\bvirgule\b/gi, ','],
  [/\s*\bpoint final\b/gi, '.'],
  [/\s*\bpoint\s*$/gi, '.'],
  [/\s*\bpoint(?=\s+(?:à la ligne|nouveau paragraphe)\b)/gi, '.'],
  [/\bouvrez? les guillemets\s*/gi, '« '],
  [/\s*\bfermez? les guillemets\b/gi, ' »'],
]

/**
 * Transforme une phrase reconnue en texte prêt à insérer : ponctuation dictée,
 * majuscule en début de phrase, espace avec le texte qui précède.
 * `before` est le texte juste avant le curseur.
 */
export function spokenToPieces(raw: string, before: string): Piece[] {
  let text = ` ${raw.trim()} `
  for (const [re, rep] of SPOKEN) text = text.replace(re, rep)
  // (pas de \b : il ignore les lettres accentuées comme « à »)
  const parts = text.split(/\s*(?<!\p{L})(?:à la ligne|nouveau paragraphe)(?!\p{L})\s*/iu)
  const out: Piece[] = []
  let prev = before
  parts.forEach((part, i) => {
    if (i > 0) {
      out.push({ newline: true })
      prev = ''
    }
    let t = part.replace(/\s+/g, ' ').trim()
    if (!t) return
    // majuscule après une fin de phrase ou en début de paragraphe
    const sentenceStart = /(^|[.!?…»]\s*)$/.test(prev.trimEnd()) || !prev.trim()
    if (sentenceStart) t = t[0].toLocaleUpperCase('fr') + t.slice(1)
    // ponctuation collée au mot précédent : pas d'espace devant « , » ou « . »
    const glue = /^[,.…]/.test(t) || !prev || /[\s«(]$/.test(prev)
    if (!glue) t = ' ' + t
    out.push(t)
    prev += t
  })
  return out
}

/**
 * Phrases dictées découpées en entrées courtes (une idée, un élément de checklist) :
 * « à la ligne » sépare deux entrées, le point final est retiré.
 */
export const spokenEntries = (raw: string) =>
  spokenToPieces(raw, '')
    .filter((p): p is string => typeof p === 'string')
    .map((s) => s.trim().replace(/[.,;:]+$/, '').trim())
    .filter(Boolean)

type State = {
  /** section qui dicte en ce moment */
  active: string | null
  /** texte en cours de reconnaissance, pas encore définitif */
  interim: string
}
export const useDictation = create<State>(() => ({ active: null, interim: '' }))

let rec: Rec | null = null
let wanted: string | null = null

/**
 * Démarre la dictée pour `id` ; chaque phrase reconnue est passée à `onText`.
 * `onHeard` reçoit à chaque instant les derniers mots entendus, même pas encore définitifs
 * (le prompteur qui suit la voix s'en sert).
 */
export function startDictation(id: string, onText: (phrase: string) => void, onHeard?: (recent: string) => void) {
  const C = Ctor()
  if (!C) return
  stopDictation()
  const r = new C()
  r.lang = 'fr-FR'
  r.continuous = true
  r.interimResults = true
  r.onresult = (e) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]
      if (res.isFinal) onText(res[0].transcript)
      else interim += res[0].transcript
    }
    useDictation.setState({ interim })
    if (onHeard) {
      const n = e.results.length
      onHeard([n - 2, n - 1].filter((i) => i >= 0).map((i) => e.results[i][0].transcript).join(' '))
    }
  }
  r.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return
    wanted = null
    toast(
      e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? '🎙️ Micro refusé : autorise-le dans les réglages du navigateur'
        : e.error === 'network'
          ? '🎙️ La dictée a besoin d’une connexion internet'
          : '🎙️ La dictée s’est arrêtée',
    )
  }
  // le navigateur coupe la reconnaissance après un silence : on relance tant qu'elle est voulue
  r.onend = () => {
    if (wanted === id && rec === r) {
      try {
        r.start()
        return
      } catch {
        /* relance impossible : on s'arrête */
      }
    }
    if (rec === r) {
      rec = null
      wanted = null
      useDictation.setState({ active: null, interim: '' })
    }
  }
  rec = r
  wanted = id
  useDictation.setState({ active: id, interim: '' })
  try {
    r.start()
  } catch {
    stopDictation()
  }
}

export function stopDictation(id?: string) {
  if (id && wanted !== id) return
  const r = rec
  rec = null
  wanted = null
  useDictation.setState({ active: null, interim: '' })
  try {
    r?.stop()
  } catch {
    /* déjà arrêtée */
  }
}
