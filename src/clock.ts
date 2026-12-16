import { useSyncExternalStore } from 'react'
import { dayKey } from './stats'

/**
 * Heure courante pour l'affichage : lue une fois par minute, partagée par tous les composants.
 * Le rendu reste pur (pas de Date.now() pendant le rendu) et « aujourd'hui » change bien à minuit,
 * même si l'appli reste ouverte. Les dates sont à l'heure locale, pas en UTC.
 */
let now = Date.now()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | null = null

function subscribe(fn: () => void) {
  listeners.add(fn)
  timer ??= setInterval(() => {
    now = Date.now()
    listeners.forEach((l) => l())
  }, 60_000)
  return () => {
    listeners.delete(fn)
    if (!listeners.size && timer) {
      clearInterval(timer)
      timer = null
    }
  }
}

/** instant courant, à la minute près */
export const useNow = () => useSyncExternalStore(subscribe, () => now)

/** « 2026-12-16 », jour local */
export const useToday = () => dayKey(useNow())
