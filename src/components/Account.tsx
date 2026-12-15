import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, Cloud, CloudOff, HardDrive, LogOut, RefreshCw } from 'lucide-react'
import { LogoMark } from './Logo'
import { continueLocally, signIn, signOut, useCloud, type SyncStatus } from '../cloud'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

/** Écran plein page : chargement de la session ou connexion */
export function AuthScreen() {
  const user = useCloud((s) => s.user)
  const ready = useCloud((s) => s.ready)
  const error = useCloud((s) => s.error)
  const [busy, setBusy] = useState(false)
  const loading = user === undefined || (!!user && !ready)

  return (
    <motion.div className="auth-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <motion.div
        className="auth-card"
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 24, delay: 0.05 }}
      >
        <div className="auth-logo">
          <LogoMark size={76} animated />
        </div>
        <h1>
          Next<b>Scenar</b>
        </h1>
        <p className="auth-tag">Ton studio d’écriture vidéo</p>
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div key="l" className="auth-loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <span className="spinner" /> Ouverture du studio…
            </motion.div>
          ) : (
            <motion.div key="s" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <p className="auth-lead">Connecte-toi pour retrouver tes fiches sur tous tes appareils.</p>
              <button
                className="btn google"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  await signIn()
                  setBusy(false)
                }}
              >
                {busy ? <span className="spinner" /> : <GoogleIcon />}
                Continuer avec Google
              </button>
              <button className="btn ghost local-btn" onClick={continueLocally}>
                <HardDrive size={16} /> Continuer sans compte
              </button>
              {error && <p className="auth-error">{error}</p>}
              <p className="auth-note">
                Sans compte, tes fiches restent sur cet appareil. Tu pourras te connecter plus tard : tout sera synchronisé.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  )
}

const STATUS: Record<SyncStatus, { label: string; Icon: typeof Cloud; tone: string }> = {
  idle: { label: 'Cloud', Icon: Cloud, tone: 'muted' },
  loading: { label: 'Chargement…', Icon: RefreshCw, tone: 'muted' },
  saving: { label: 'Enregistrement…', Icon: RefreshCw, tone: 'muted' },
  saved: { label: 'Synchronisé', Icon: Check, tone: 'ok' },
  offline: { label: 'Hors ligne', Icon: CloudOff, tone: 'warn' },
  error: { label: 'Erreur de synchro', Icon: AlertTriangle, tone: 'err' },
}

/** Avatar + état de synchro dans la barre du haut */
export function AccountMenu() {
  const user = useCloud((s) => s.user)
  const local = useCloud((s) => s.local)
  const status = useCloud((s) => s.status)
  const error = useCloud((s) => s.error)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])

  if (!user) return local ? <LocalMenu /> : null
  const s = STATUS[status]
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div className="account" ref={ref}>
      <span className={`sync-pill ${s.tone}`} title={error ?? s.label}>
        <s.Icon size={13} className={status === 'saving' || status === 'loading' ? 'spin' : ''} />
        <span>{s.label}</span>
      </span>
      <button className="avatar" onClick={() => setOpen((o) => !o)} title={user.name}>
        {user.photo ? <img src={user.photo} alt="" referrerPolicy="no-referrer" /> : initials}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="account-menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
          >
            <div className="account-who">
              <strong>{user.name}</strong>
              <span className="muted">{user.email}</span>
            </div>
            {error && status === 'error' && <div className="account-error">{error}</div>}
            <button
              className="btn ghost sm"
              onClick={async () => {
                setOpen(false)
                await signOut()
              }}
            >
              <LogOut size={14} /> Se déconnecter
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Mode sans compte : pastille « Local » et proposition de connexion */
function LocalMenu() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <div className="account" ref={ref}>
      <button className="sync-pill local" onClick={() => setOpen((o) => !o)} title="Mode local : fiches enregistrées sur cet appareil">
        <HardDrive size={13} />
        <span>Local</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="account-menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
          >
            <div className="account-who">
              <strong>Mode local</strong>
              <span className="muted local-text">Tes fiches sont enregistrées seulement dans ce navigateur. Connecte-toi pour les retrouver partout : elles seront ajoutées à ton compte.</span>
            </div>
            <button
              className="btn google sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                await signIn()
                setBusy(false)
              }}
            >
              {busy ? <span className="spinner" /> : <GoogleIcon />}
              Se connecter avec Google
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
