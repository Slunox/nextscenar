import { flushSync } from 'react-dom'
import { MotionGlobalConfig } from 'motion/react'

/**
 * Passage à une nouvelle version sans écran vide : on change de page au lieu de recharger, et le
 * navigateur fond l'ancienne dans la nouvelle (@view-transition dans index.css). La nouvelle page
 * attend d'être dessinée pour s'afficher (voir vite.config.ts), sans rejouer les animations
 * d'entrée, avec la même recherche, les mêmes filtres et la même position.
 * Un navigateur sans ces fondus recharge simplement, avec la même reprise.
 */
const KEY = 'nextscenar-maj'
const SCROLLERS = '.board, .col-body'

interface View {
  query: string
  cat: string | null
  tag: string | null
}
interface Saved extends View {
  scroll: [number, number][]
}

function takeSaved(): Saved | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Saved | null
    sessionStorage.removeItem(KEY)
    return s
  } catch {
    return null
  }
}

/** Ce qui était affiché juste avant la mise à jour ; null pour une ouverture normale */
export const resumed = takeSaved()

/** Ce qui est affiché maintenant, tenu à jour par l'appli */
export const view: View = { query: '', cat: null, tag: null }

export function smoothReload() {
  const scroll = [...document.querySelectorAll(SCROLLERS)].map((e): [number, number] => [e.scrollLeft, e.scrollTop])
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...view, scroll } satisfies Saved))
  } catch {
    // stockage refusé : la page se recharge quand même
  }
  location.replace(location.pathname + location.search)
}

/** Premier affichage : après une mise à jour, tout est dessiné d'un coup, à la même place */
export function firstRender(render: () => void) {
  if (!resumed) return render()
  MotionGlobalConfig.skipAnimations = true
  setTimeout(() => (MotionGlobalConfig.skipAnimations = false), 800)
  flushSync(render)
  document.querySelectorAll(SCROLLERS).forEach((e, i) => {
    const [left, top] = resumed.scroll[i] ?? [0, 0]
    e.scrollTo({ left, top, behavior: 'instant' })
  })
}
