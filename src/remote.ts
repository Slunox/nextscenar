import { create } from 'zustand'

/**
 * Télécommande du prompteur : l'appareil qui affiche le prompteur publie son état dans
 * le document users/{uid} (champ `remote`) ; un autre appareil connecté au même compte
 * (le téléphone) l'affiche et envoie des commandes (champ `remoteCmd`).
 * Sans compte, il n'y a pas de télécommande.
 */

export type RemoteCmd = 'toggle' | 'next' | 'prev' | 'faster' | 'slower' | 'restart' | 'close' | 'good' | 'bad'

export interface RemoteHost {
  /** appareil qui affiche le prompteur */
  host: string
  /** ouverture du prompteur (une pastille fermée à la main ne revient qu'au prochain prompteur) */
  session?: string
  title: string
  sections: string[]
  current: number
  playing: boolean
  speed: number
  /** secondes déjà lues au moment de `at` (le téléphone continue le chrono si `playing`) */
  elapsed: number
  rehearse: boolean
  /** le texte suit la voix */
  voice?: boolean
  at: number
}

export interface RemoteCommand {
  to: string
  cmd: RemoteCmd
  id: string
  at: number
}

/** le prompteur redonne de ses nouvelles à ce rythme… */
export const HEARTBEAT_MS = 20_000
/** …et sans nouvelles depuis ce délai (appli tuée, plus de réseau), il est considéré comme fermé.
 *  Large marge : un onglet en arrière-plan ne réveille ses minuteries qu'une fois par minute. */
export const STALE_MS = 90_000

/**
 * Identifiant de cet appareil (de ce navigateur), conservé quand l'appli est fermée puis rouverte :
 * un appareil ne se propose jamais de piloter son propre prompteur.
 */
export const deviceId = (() => {
  const make = () => Math.random().toString(36).slice(2, 10)
  try {
    let id = localStorage.getItem('nextscenar-device')
    if (!id) localStorage.setItem('nextscenar-device', (id = make()))
    return id
  } catch {
    return make()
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

/** état laissé par cet appareil-ci (appli tuée sans avoir pu prévenir) : à effacer */
export const leftover = (h: RemoteHost | null, now = Date.now()) => !!h && h.host === deviceId && now - h.at > 2 * HEARTBEAT_MS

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
