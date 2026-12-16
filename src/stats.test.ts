import { describe, expect, it } from 'vitest'
import { dayKey, durationGauge, medianIdeaToPublish, publishedPerMonth, writingStreak } from './stats'
import type { Card } from './types'

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()
const card = (over: Partial<Card>): Card => ({
  id: Math.random().toString(36),
  title: 'x',
  categoryId: 'free',
  status: 'idea',
  sections: [],
  checklist: [],
  tags: [],
  createdAt: at(2026, 1, 1),
  updatedAt: at(2026, 1, 1),
  ...over,
})

describe('writingStreak', () => {
  const now = at(2026, 12, 16)
  it('compte les jours consécutifs jusqu’à aujourd’hui', () => {
    expect(writingStreak(['2026-12-14', '2026-12-15', '2026-12-16'], now)).toBe(3)
  })
  it('garde la série si on n’a pas encore écrit aujourd’hui', () => {
    expect(writingStreak(['2026-12-14', '2026-12-15'], now)).toBe(2)
  })
  it('la série est perdue après un jour sans écrire', () => {
    expect(writingStreak(['2026-12-13', '2026-12-14'], now)).toBe(0)
  })
  it('traverse les changements de mois', () => {
    expect(writingStreak(['2026-11-30', '2026-12-01'], at(2026, 12, 1))).toBe(2)
  })
  it('dayKey suit l’heure locale', () => {
    expect(dayKey(at(2026, 3, 9))).toBe('2026-03-09')
  })
})

describe('publishedPerMonth', () => {
  it('range les vidéos publiées par mois, sur la période demandée', () => {
    const cards = [
      card({ status: 'published', publishedAt: at(2026, 12, 2) }),
      card({ status: 'published', publishedAt: at(2026, 12, 10) }),
      card({ status: 'published', publishedAt: at(2026, 10, 1) }),
      card({ status: 'published', publishedAt: at(2025, 12, 1) }), // trop ancienne
      card({ status: 'editing', publishedAt: at(2026, 12, 1) }), // ressortie de « Publié »
    ]
    const months = publishedPerMonth(cards, 3, at(2026, 12, 16))
    expect(months.map((m) => m.count)).toEqual([1, 0, 2])
    expect(months).toHaveLength(3)
  })
})

describe('medianIdeaToPublish', () => {
  it('prend la médiane en jours', () => {
    const c = (days: number) => card({ status: 'published', createdAt: at(2026, 1, 1), publishedAt: at(2026, 1, 1) + days * 86_400_000 })
    expect(medianIdeaToPublish([c(2), c(10), c(4)])).toBe(4)
    expect(medianIdeaToPublish([c(2), c(4)])).toBe(3)
  })
  it('sans vidéo publiée : rien', () => {
    expect(medianIdeaToPublish([card({})])).toBeNull()
  })
})

describe('durationGauge', () => {
  it('sans durée visée : pas de jauge', () => {
    expect(durationGauge(300)).toBeNull()
  })
  it('classe sous, dans et au-delà de la cible', () => {
    expect(durationGauge(4 * 60, 8)?.state).toBe('under')
    expect(durationGauge(7.5 * 60, 8)?.state).toBe('ok')
    expect(durationGauge(9 * 60, 8)?.state).toBe('ok')
    expect(durationGauge(10 * 60, 8)?.state).toBe('over')
    expect(durationGauge(10 * 60, 8)?.delta).toBe(120)
  })
})
