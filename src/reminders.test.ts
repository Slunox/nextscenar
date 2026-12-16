import { describe, expect, it } from 'vitest'
import { dueShoots } from './reminders'
import type { Card } from './types'

const card = (over: Partial<Card>): Card => ({ id: Math.random().toString(36), title: 'x', categoryId: 'free', status: 'ready', sections: [], checklist: [], tags: [], createdAt: 0, updatedAt: 0, ...over })

describe('dueShoots', () => {
  const now = new Date(2026, 11, 31, 9).getTime()
  it('trouve les tournages d’aujourd’hui et de demain, même au changement d’année', () => {
    const a = card({ shootDate: '2026-12-31' })
    const b = card({ shootDate: '2027-01-01' })
    const c = card({ shootDate: '2027-01-02' })
    const r = dueShoots([a, b, c], now)
    expect(r.today).toEqual([a])
    expect(r.tomorrow).toEqual([b])
  })
  it('ignore les fiches déjà tournées', () => {
    expect(dueShoots([card({ shootDate: '2026-12-31', status: 'shot' })], now).today).toEqual([])
  })
})
