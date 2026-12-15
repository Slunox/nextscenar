import { AnimatePresence, motion } from 'motion/react'
import { RefreshCw, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/**
 * Service worker de l'appli hors ligne.
 * Quand une nouvelle version est publiée, on le signale au lieu de recharger d'office
 * (on ne coupe pas quelqu'un en pleine écriture).
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // on vérifie les mises à jour toutes les heures, et à chaque retour sur l'onglet
      if (!reg) return
      const check = () => navigator.onLine && reg.update().catch(() => {})
      setInterval(check, 60 * 60 * 1000)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })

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
