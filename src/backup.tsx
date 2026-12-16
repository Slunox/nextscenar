/**
 * Sauvegarde JSON de toutes les fiches.
 */
import { useStore } from './store'

const LAST_KEY = 'nextscenar-last-backup'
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
