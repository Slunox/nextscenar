import { AnimatePresence, motion } from 'motion/react'
import { RefreshCw, X } from 'lucide-react'
import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { smoothReload } from '../smoothReload'
import { useStore } from '../store'

/** dans les premières secondes, si rien n'a été touché, la mise à jour passe sans prévenir */
const bootedAt = Date.now()
const BOOT_MS = 15_000
let touched = false
for (const e of ['pointerdown', 'keydown'] as const) window.addEventListener(e, () => (touched = true), { capture: true, once: true })
/** une fenêtre ouverte (nouvelle fiche, modèle…) serait perdue */
const windowOpen = () => !!document.querySelector('.scrim, .tpl-editor')

/**
 * Service worker de l'appli hors ligne.
 * Une nouvelle version s'installe d'elle-même quand ça ne dérange personne : à l'ouverture de
 * l'appli, ou quand elle passe en arrière-plan sans fiche, fenêtre ni prompteur ouvert. Sinon (en pleine
 * écriture, prompteur lancé), on le signale au lieu de couper la personne.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedReload: smoothReload,
    onRegisteredSW(_url, reg) {
      // on vérifie les mises à jour toutes les heures, et à chaque retour sur l'onglet
      if (!reg) return
      const check = () => navigator.onLine && reg.update().catch(() => {})
      setInterval(check, 60 * 60 * 1000)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })

  const busy = useStore((s) => !!s.openCardId || !!s.prompterCardId || !!s.readerCardId)
  useEffect(() => {
    if (!needRefresh) return
    const apply = () => void updateServiceWorker(true)
    if (!busy && !touched && Date.now() - bootedAt < BOOT_MS) return apply()
    const onHide = () => document.visibilityState === 'hidden' && !busy && !windowOpen() && apply()
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [needRefresh, busy, updateServiceWorker])

  return (
    <AnimatePresence>
      {needRefresh && (
        <motion.div
          className="update-prompt"
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        >
          <span>✨ Nouvelle version disponible</span>
          <button className="btn primary sm" onClick={() => updateServiceWorker(true)}>
            <RefreshCw size={14} /> Recharger
          </button>
          <button className="btn ghost sm icon" title="Plus tard" onClick={() => setNeedRefresh(false)}>
            <X size={15} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
