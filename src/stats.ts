import type { Card } from './types'

/**
 * Statistiques de vidéaste : vidéos publiées par mois, délai idée → publication,
 * série de jours d'écriture. Les jours d'écriture restent dans ce navigateur.
 */

const KEY = 'nextscenar-activity'
const DAY = 86_400_000

/** « 2026-12-16 » à l'heure locale */
export const dayKey = (t: number | Date = Date.now()) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function loadActivity(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

let lastMarked = ''
/** à appeler quand l'utilisateur écrit : note le jour (une fois par jour) */
export function markActivity(now = Date.now()) {
  const today = dayKey(now)
  if (today === lastMarked) return
  lastMarked = today
  const days = loadActivity()
  if (days.includes(today)) return
  try {
    // un peu plus d'un an d'historique suffit
    localStorage.setItem(KEY, JSON.stringify([...days, today].sort().slice(-400)))
  } catch {
    /* stockage indisponible ou plein : la série n'est simplement pas comptée */
  }
}

/** jours d'écriture consécutifs, jusqu'à aujourd'hui (ou hier : la série n'est pas encore perdue) */
export function writingStreak(days: string[], now = Date.now()) {
  const set = new Set(days)
  let t = now
  if (!set.has(dayKey(t))) t -= DAY
  let n = 0
  while (set.has(dayKey(t))) {
    n++
    // midi, pour ne pas sauter un jour au changement d'heure
    const d = new Date(t)
    t = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 12).getTime()
  }
  return n
}

/** nombre de vidéos publiées chacun des `months` derniers mois (le plus ancien d'abord) */
export function publishedPerMonth(cards: Card[], months = 6, now = Date.now()) {
  const end = new Date(now)
  const out: { key: string; label: string; count: number }[] = []
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(end.getFullYear(), end.getMonth() - i, 1)
    out.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      label: d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
      count: 0,
    })
  }
  const index = new Map(out.map((m, i) => [m.key, i]))
  for (const c of cards) {
    if (c.status !== 'published' || !c.publishedAt) continue
    const d = new Date(c.publishedAt)
    const i = index.get(`${d.getFullYear()}-${d.getMonth()}`)
    if (i !== undefined) out[i].count++
  }
  return out
}

/** délai médian entre la création de la fiche et sa publication, en jours (null sans donnée) */
export function medianIdeaToPublish(cards: Card[]) {
  const days = cards
    .filter((c) => c.status === 'published' && c.publishedAt && c.publishedAt >= c.createdAt)
    .map((c) => (c.publishedAt! - c.createdAt) / DAY)
    .sort((a, b) => a - b)
  if (!days.length) return null
  const mid = days.length >> 1
  return days.length % 2 ? days[mid] : (days[mid - 1] + days[mid]) / 2
}

/** jauge de durée : écart entre la durée estimée et la durée visée */
export function durationGauge(seconds: number, targetMinutes?: number) {
  if (!targetMinutes || targetMinutes <= 0) return null
  const target = targetMinutes * 60
  const ratio = seconds / target
  // ± 10 % : dans la cible ; au-delà de + 15 % : trop long
  const state = ratio > 1.15 ? 'over' : ratio >= 0.9 ? 'ok' : 'under'
  return { ratio, target, delta: Math.round(seconds - target), state } as const
}
