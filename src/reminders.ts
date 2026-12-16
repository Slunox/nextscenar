import type { Card } from './types'
import { useStore } from './store'
import { dayKey } from './stats'
import { toast } from './notify'

/**
 * Rappels de tournage : la veille et le jour même, un message dans l'appli et, si autorisé,
 * une notification du système. Sans serveur, ils ne partent que quand l'appli est ouverte
 * (ou installée et lancée) — vérification à l'ouverture puis toutes les 30 minutes.
 */

const DONE = new Set(['shot', 'editing', 'published'])
const SENT_KEY = 'nextscenar-reminded'
const NOTIFY_KEY = 'nextscenar-notify'

/** fiches à tourner aujourd'hui et demain (pas encore tournées) */
export function dueShoots(cards: Card[], now = Date.now()) {
  const d = new Date(now)
  const today = dayKey(d)
  const tomorrow = dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12))
  const open = cards.filter((c) => c.shootDate && !DONE.has(c.status))
  return {
    today: open.filter((c) => c.shootDate === today),
    tomorrow: open.filter((c) => c.shootDate === tomorrow),
  }
}

export const notificationsWanted = () => localStorage.getItem(NOTIFY_KEY) === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted'

export async function enableNotifications(on: boolean) {
  if (!on) return localStorage.removeItem(NOTIFY_KEY), false
  if (typeof Notification === 'undefined') return false
  const p = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
  if (p !== 'granted') return false
  localStorage.setItem(NOTIFY_KEY, '1')
  return true
}

async function notify(title: string, body: string, tag: string) {
  if (!notificationsWanted()) return
  try {
    // appli installée : la notification passe par le service worker (obligatoire sur Android)
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(title, { body, tag, icon: `${import.meta.env.BASE_URL}pwa-192x192.png` })
    else new Notification(title, { body, tag })
  } catch {
    /* notifications refusées par le navigateur : le message dans l'appli suffit */
  }
}

export function checkReminders(now = Date.now()) {
  const { today, tomorrow } = dueShoots(useStore.getState().cards, now)
  let sent: string[] = []
  try {
    sent = JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]')
  } catch {
    /* rien */
  }
  const fresh = (c: Card, when: string) => !sent.includes(`${c.id}:${c.shootDate}:${when}`)
  const list = [...today.filter((c) => fresh(c, 'today')).map((c) => [c, 'today'] as const), ...tomorrow.filter((c) => fresh(c, 'tomorrow')).map((c) => [c, 'tomorrow'] as const)]
  if (!list.length) return
  for (const [c, when] of list) {
    const title = when === 'today' ? '🎬 Tournage aujourd’hui' : '🎬 Tournage demain'
    const pending = c.checklist.filter((i) => !i.done).length
    const body = `${c.title}${pending ? ` · ${pending} point${pending > 1 ? 's' : ''} de checklist à faire` : ''}`
    toast(`${title} : ${body}`, { label: 'Ouvrir', run: () => useStore.getState().setOpenCard(c.id) }, 9000)
    void notify(title, body, `shoot-${c.id}`)
    sent.push(`${c.id}:${c.shootDate}:${when}`)
  }
  localStorage.setItem(SENT_KEY, JSON.stringify(sent.slice(-200)))
}

let started = false
export function startReminders() {
  if (started) return
  started = true
  checkReminders()
  setInterval(checkReminders, 30 * 60_000)
}
