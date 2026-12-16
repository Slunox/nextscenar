import { Target } from 'lucide-react'
import type { Card } from '../types'
import { useStore } from '../store'
import { durationGauge } from '../stats'

const clock = (s: number) => {
  s = Math.abs(Math.round(s))
  const m = Math.floor(s / 60)
  return m ? `${m} min${s % 60 ? ` ${String(s % 60).padStart(2, '0')}` : ''}` : `${s} s`
}

const LABEL = { under: 'à étoffer', ok: 'dans la cible', over: 'trop long' } as const

/** Durée visée de la vidéo et jauge : où en est le script par rapport à elle */
export function TargetDuration({ card, words }: { card: Card; words: number }) {
  const wpm = useStore((s) => s.settings.wpm)
  const update = useStore((s) => s.updateCard)
  const seconds = (words / wpm) * 60
  const g = durationGauge(seconds, card.targetMinutes)

  return (
    <div className="target">
      <label className="target-row">
        <Target size={14} className="muted" />
        <span className="hint">Durée visée</span>
        <input
          type="number"
          min={0}
          max={240}
          step={0.5}
          inputMode="decimal"
          placeholder="—"
          value={card.targetMinutes ?? ''}
          onChange={(e) => {
            const v = parseFloat(e.target.value)
            update(card.id, { targetMinutes: v > 0 ? Math.min(240, v) : undefined })
          }}
          aria-label="Durée visée en minutes"
        />
        <span className="hint">min</span>
      </label>
      {g && (
        <>
          <div className={`target-bar ${g.state}`} role="meter" aria-valuemin={0} aria-valuemax={g.target} aria-valuenow={Math.round(seconds)} aria-label="Durée estimée par rapport à la durée visée">
            {/* la barre va jusqu'à 130 % de la cible ; le repère marque 100 % */}
            <i style={{ width: `${Math.min(100, (g.ratio / 1.3) * 100)}%` }} />
            <b style={{ left: `${100 / 1.3}%` }} />
          </div>
          <div className={`target-note ${g.state}`}>
            {g.state === 'ok' ? '✓ ' : ''}
            {LABEL[g.state]}
            {g.state !== 'ok' && ` · ${g.delta > 0 ? '+' : '−'}${clock(g.delta)}`}
            {g.state === 'under' && <> · ≈ {Math.round(((g.target - seconds) / 60) * wpm)} mots</>}
          </div>
        </>
      )}
    </div>
  )
}
