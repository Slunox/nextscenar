/**
 * Prompteur qui suit la voix : on retrouve, dans le script, l'endroit que la personne
 * est en train de dire, d'après les derniers mots reconnus.
 */

/** mot ramené à sa forme simple : minuscules, sans accents ni ponctuation */
export const foldWord = (w: string) =>
  w
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')

/** mots d'un texte, sous forme simple (les apostrophes séparent : « l'été » → l, ete) */
export const splitWords = (text: string) =>
  text
    .split(/[\s'’\-–—]+/)
    .map(foldWord)
    .filter(Boolean)

/** deux mots se valent : identiques, ou même début (accords, terminaisons mal reconnues) */
export const sameWord = (a: string, b: string) => {
  if (a === b) return true
  if (a.length < 4 || b.length < 4) return false
  const n = Math.min(a.length, b.length)
  return Math.abs(a.length - b.length) <= 3 && a.slice(0, Math.max(4, n - 2)) === b.slice(0, Math.max(4, n - 2))
}

// petits mots trop fréquents pour situer la lecture à eux seuls
const COMMON = new Set('le la les l un une des de du d et a au aux en ce c ca se s que qu qui ne n pas il elle on je j tu y est sur pour par avec dans mais ou'.split(' '))

/** nombre de mots dits qui correspondent au script en finissant à l'indice `end` (alignés en remontant) */
function score(script: string[], spoken: string[], end: number) {
  let s = 0
  let strong = 0
  for (let k = 0; k < spoken.length && end - k >= 0; k++) {
    const w = script[end - k]
    if (sameWord(w, spoken[spoken.length - 1 - k])) {
      s++
      if (!COMMON.has(w)) strong++
    }
  }
  return { s, strong }
}

/**
 * Indice du mot du script que la personne vient de dire, ou null si on ne sait pas.
 * On cherche d'abord un peu avant et après la position actuelle `from` ; si rien ne
 * correspond (la personne a sauté un passage), on cherche dans tout le script, plus
 * exigeant pour ne pas sauter au hasard.
 */
export function locate(script: string[], heard: string[], from: number): number | null {
  const spoken = heard.slice(-6)
  if (!spoken.length || !script.length) return null
  const best = (lo: number, hi: number, minS: number, minStrong: number) => {
    let at: number | null = null
    let top = 0
    for (let j = Math.max(0, lo); j <= Math.min(script.length - 1, hi); j++) {
      const { s, strong } = score(script, spoken, j)
      if (s < minS || strong < minStrong) continue
      // à score égal, le plus proche de la position actuelle (en avançant de préférence)
      const better = s > top || (s === top && at !== null && Math.abs(j - from - 1) < Math.abs(at - from - 1))
      if (better) {
        top = s
        at = j
      }
    }
    return at
  }
  const near = spoken.length === 1 ? best(from, from + 3, 1, 1) : best(from - 4, from + 40, 2, 1)
  if (near !== null) return near
  return spoken.length >= 4 ? best(0, script.length - 1, Math.min(4, spoken.length), 2) : null
}

/** mots du prompteur avec leur place dans la page (texte des sections, pas les titres) */
export interface WordSpot {
  word: string
  node: Text
  start: number
  end: number
  section: number
}

export function indexWords(root: HTMLElement): WordSpot[] {
  const out: WordSpot[] = []
  root.querySelectorAll<HTMLElement>('[data-p]').forEach((sec) => {
    const section = Number(sec.dataset.p)
    const body = sec.querySelector<HTMLElement>('.p-body')
    if (!body) return
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      const re = /[^\s'’\-–—]+/g
      for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
        const word = foldWord(m[0])
        if (word) out.push({ word, node: n, start: m.index, end: m.index + m[0].length, section })
      }
    }
  })
  return out
}

/** position verticale d'un mot dans la zone qui défile */
export function wordTop(spot: WordSpot, scroller: HTMLElement) {
  const r = document.createRange()
  r.setStart(spot.node, spot.start)
  r.setEnd(spot.node, spot.end)
  return r.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
}
