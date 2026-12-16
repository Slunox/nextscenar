/**
 * Sauvegarde JSON de toutes les fiches, et rappel quand la dernière date un peu.
 */
import { useStore } from './store'
import { toast } from './notify'

const LAST_KEY = 'nextscenar-last-backup'
const NAG_KEY = 'nextscenar-backup-nag'
const DAY = 24 * 60 * 60 * 1000

export function exportBackup() {
  const blob = new Blob([JSON.stringify({ app: 'nextscenar', version: 1, cards: useStore.getState().cards }, null, 2)], {
    type: 'application/json',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `nextscenar-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  localStorage.setItem(LAST_KEY, String(Date.now()))
}

export const lastBackup = () => Number(localStorage.getItem(LAST_KEY)) || 0

export function backupLabel() {
  const at = lastBackup()
  if (!at) return 'Jamais sauvegardé sur ce navigateur'
  const days = Math.floor((Date.now() - at) / DAY)
  return days === 0 ? 'Dernière sauvegarde aujourd’hui' : `Dernière sauvegarde il y a ${days} jour${days > 1 ? 's' : ''}`
}

/** Une fois par semaine au plus : si la dernière sauvegarde a plus de 30 jours et qu'il y a de quoi perdre */
export function remindBackup() {
  const cards = useStore.getState().cards
  if (cards.length < 3) return
  const now = Date.now()
  if (now - lastBackup() < 30 * DAY) return
  if (now - (Number(localStorage.getItem(NAG_KEY)) || 0) < 7 * DAY) return
  localStorage.setItem(NAG_KEY, String(now))
  toast(
    <>💾 {lastBackup() ? 'Ta dernière sauvegarde date de plus d’un mois.' : 'Pense à sauvegarder tes fiches de temps en temps.'}</>,
    { label: 'Exporter', run: exportBackup },
    10000,
  )
}
