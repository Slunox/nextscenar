import { useSyncExternalStore } from 'react'
import { MouseSensor, TouchSensor, useSensor, useSensors, KeyboardSensor, type KeyboardSensorOptions } from '@dnd-kit/core'

/** Même seuil que les règles CSS « téléphone » (max-width: 760px). */
const PHONE = '(max-width: 760px)'

const subscribe = (cb: () => void) => {
  const mq = matchMedia(PHONE)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

/** Vrai sur un écran de téléphone ; suit la rotation et le redimensionnement. */
export const useIsMobile = () => useSyncExternalStore(subscribe, () => matchMedia(PHONE).matches)

/**
 * Glisser-déposer : à la souris, comme avant (on tire de 6 px) ;
 * au doigt, un appui long (250 ms) — un simple glissement fait défiler la page au lieu d'attraper la fiche.
 */
export function useDragSensors(keyboard?: KeyboardSensorOptions) {
  const kb = useSensor(KeyboardSensor, keyboard ?? {})
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    keyboard ? kb : null,
  )
}
