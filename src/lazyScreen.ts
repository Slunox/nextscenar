import { createElement, lazy, useState, type ComponentType } from 'react'

/**
 * Écran chargé à la demande, avec `preload()` pour le préparer en arrière-plan.
 * Un écran déjà chargé s'affiche directement : avec `lazy` seul, React attend
 * environ 0,3 s à la première ouverture, même quand le code est déjà là.
 */
export function lazyScreen<P extends object>(load: () => Promise<ComponentType<P>>) {
  let ready: ComponentType<P> | undefined
  const fetchScreen = () => load().then((c) => (ready = c))
  const Lazy = lazy(() => fetchScreen().then((c) => ({ default: c }))) as unknown as ComponentType<P>
  function Screen(props: P) {
    // choisi une fois pour toutes : en changer en cours de route viderait l'écran ouvert
    const [Shown] = useState<ComponentType<P>>(() => ready ?? Lazy)
    return createElement(Shown, props)
  }
  // sans réseau, tant pis : l'écran sera redemandé à l'ouverture
  return Object.assign(Screen, { preload: () => void fetchScreen().catch(() => {}) })
}
