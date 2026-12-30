import { useEffect } from 'react'

/**
 * Garde l'écran allumé tant que le composant est affiché (prompteur, télécommande).
 * Le navigateur relâche le verrou quand l'appli passe en arrière-plan : on le redemande au retour.
 * Sans effet si le navigateur ne sait pas faire, ou refuse (économie d'énergie).
 */
export function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let pending = false
    let gone = false
    const request = async () => {
      if (gone || pending || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      pending = true
      try {
        const l = await navigator.wakeLock.request('screen')
        // fermé pendant la demande : on ne garde pas l'écran allumé pour rien
        if (gone) void l.release().catch(() => {})
        else lock = l
      } catch {
        /* refusé : l'écran suit les réglages de l'appareil */
      } finally {
        pending = false
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release().catch(() => {})
    }
  }, [])
}
