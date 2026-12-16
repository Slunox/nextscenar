import { create } from 'zustand'

/**
 * Télécommande du prompteur : l'appareil qui affiche le prompteur publie son état dans
 * le document users/{uid} (champ `remote`) ; un autre appareil connecté au même compte
 * (le téléphone) l'affiche et envoie des commandes (champ `remoteCmd`).
 * Sans compte, il n'y a pas de télécommande.
 */

export type RemoteCmd = 'toggle' | 'next' | 'prev' | 'faster' | 'slower' | 'restart' | 'close'

export interface RemoteHost {
  /** appareil qui affiche le prompteur */
  host: string
  title: string
  sections: string[]
  current: number
  playing: boolean
  speed: number
  /** secondes déjà lues au moment de `at` (le téléphone continue le chrono si `playing`) */
  elapsed: number
  rehearse: boolean
  at: number
}

export interface RemoteCommand {
  to: string
  cmd: RemoteCmd
  id: string
  at: number
}

/** au-delà, un prompteur qui ne donne plus de nouvelles est considéré comme fermé */
export const STALE_MS = 3 * 60_000

/** identifiant de cet onglet */
export const deviceId = (() => {
  try {
    let id = sessionStorage.getItem('nextscenar-device')
    if (!id) sessionStorage.setItem('nextscenar-device', (id = Math.random().toString(36).slice(2, 10)))
    return id
  } catch {
    return Math.random().toString(36).slice(2, 10)
  }
})()

type Writer = (field: 'remote' | 'remoteCmd', value: RemoteHost | RemoteCommand | null) => Promise<void>

interface RemoteState {
  /** état publié par l'appareil qui affiche le prompteur (vu depuis Firestore) */
  host: RemoteHost | null
  command: RemoteCommand | null
  /** branché par la synchro quand un compte est connecté */
  write: Writer | null
}

export const useRemote = create<RemoteState>(() => ({ host: null, command: null, write: null }))

/** un prompteur tourne sur un autre appareil, et il est récent */
export const liveHost = (h: RemoteHost | null, now = Date.now()) => (h && h.host !== deviceId && now - h.at < STALE_MS ? h : null)

export function publishHost(state: Omit<RemoteHost, 'host' | 'at'> | null) {
  const w = useRemote.getState().write
  if (!w) return
  void w('remote', state ? { ...state, host: deviceId, at: Date.now() } : null).catch(() => {})
}

export function sendCommand(cmd: RemoteCmd) {
  const { write, host } = useRemote.getState()
  if (!write || !host) return
  void write('remoteCmd', { to: host.host, cmd, id: Math.random().toString(36).slice(2, 10), at: Date.now() }).catch(() => {})
}
