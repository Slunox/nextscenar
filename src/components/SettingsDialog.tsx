import { useRef, useState } from 'react'
import { Download, ExternalLink, KeyRound, LayoutTemplate, Trash2, Upload, X } from 'lucide-react'
import { DEFAULT_TMDB_KEY, useStore } from '../store'
import { cloudEnabled } from '../cloud'
import { Modal, Switch } from '../ui'
import { toast } from '../notify'
import { enableNotifications, notificationsWanted } from '../reminders'
import { searchMedia } from '../tmdb'
import { backupLabel, exportBackup } from '../backup'
import { parseBackup } from '../backupFile'
import { openLibrary } from '../library'

export function SettingsDialog({ onClose, onOpenTrash }: { onClose: () => void; onOpenTrash: () => void }) {
  const settings = useStore((s) => s.settings)
  const update = useStore((s) => s.updateSettings)
  const [key, setKey] = useState(settings.tmdbKey)
  const [testing, setTesting] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const saveKey = async () => {
    update({ tmdbKey: key.trim() })
    if (!key.trim() && !DEFAULT_TMDB_KEY) return
    setTesting(true)
    try {
      await searchMedia('Dune')
      toast('✅ Clé TMDB valide')
    } catch (e) {
      toast(`❌ ${(e as Error).message}`)
    } finally {
      setTesting(false)
    }
  }

  const [backupInfo, setBackupInfo] = useState(backupLabel)
  const exportJson = () => {
    exportBackup()
    setBackupInfo(backupLabel())
  }

  const importJson = async (f: File) => {
    try {
      const { cards, templates, skipped } = parseBackup(await f.text())
      const st = useStore.getState()
      st.importCards(cards, false)
      // un modèle présent ici n'est jamais remplacé par celui du fichier
      const missing = templates.filter((t) => !st.templates[t.id] || 'gone' in st.templates[t.id])
      missing.forEach(st.saveTemplate)
      toast(`📥 ${cards.length} fiche(s) importée(s)${missing.length ? ` · ${missing.length} modèle(s)` : ''}${skipped ? ` · ${skipped} illisible(s) ignorée(s)` : ''}`)
    } catch {
      toast('❌ Fichier invalide')
    }
  }

  return (
    <Modal onClose={onClose} width={620}>
      <div className="modal-head">
        <h2>Réglages</h2>
        <button className="btn ghost icon" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <div className="modal-body">
        <div className="field">
          <label>Clé API TMDB</label>
          <div className="row">
            <input
              className="input grow"
              type="password"
              placeholder={DEFAULT_TMDB_KEY ? 'Clé par défaut de l’app utilisée' : 'Clé API v3 ou jeton de lecture v4'}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveKey()}
            />
            <button className="btn primary" onClick={saveKey} disabled={testing}>
              {testing ? <span className="spinner" /> : <KeyRound size={15} />} Enregistrer
            </button>
          </div>
          <span className="hint">
            Gratuite sur{' '}
            <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">
              themoviedb.org <ExternalLink size={11} />
            </a>
            . Elle reste stockée uniquement dans ce navigateur.{DEFAULT_TMDB_KEY && ' Laisse vide pour utiliser la clé par défaut de l’app.'}
          </span>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="field grow">
            <label>Langue</label>
            <select className="select" value={settings.language} onChange={(e) => update({ language: e.target.value })}>
              <option value="fr-FR">Français</option>
              <option value="en-US">English</option>
            </select>
          </div>
          <div className="field grow">
            <label>Région (plateformes)</label>
            <select className="select" value={settings.region} onChange={(e) => update({ region: e.target.value })}>
              {['FR', 'BE', 'CH', 'CA', 'US', 'GB'].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label>Apparence</label>
          <div className="segmented" role="radiogroup" aria-label="Apparence">
            {(
              [
                ['dark', 'Sombre'],
                ['light', 'Clair'],
                ['system', 'Comme le système'],
              ] as const
            ).map(([v, label]) => (
              <button key={v} role="radio" aria-checked={(settings.theme ?? 'dark') === v} className={(settings.theme ?? 'dark') === v ? 'on' : ''} onClick={() => update({ theme: v })}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Modèles de fiches</label>
          <button
            className="btn"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              onClose()
              openLibrary()
            }}
          >
            <LayoutTemplate size={15} /> Gérer mes modèles
          </button>
        </div>
        <Notifications />
        <div className="field">
          <label>Débit de parole : {settings.wpm} mots / minute</label>
          <input type="range" min={100} max={230} step={5} value={settings.wpm} onChange={(e) => update({ wpm: Number(e.target.value) })} />
          <span className="hint">Sert à estimer la durée de tes vidéos (≈ 150-170 pour un débit YouTube classique).</span>
        </div>
        <div className="divider" />
        <div className="field" style={{ marginTop: 14 }}>
          <label>Sauvegarde et corbeille</label>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn" onClick={exportJson}>
              <Download size={15} /> Exporter (JSON)
            </button>
            <button className="btn" onClick={() => file.current?.click()}>
              <Upload size={15} /> Importer
            </button>
            <button className="btn" onClick={onOpenTrash}>
              <Trash2 size={15} /> Corbeille
            </button>
            <input ref={file} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
          </div>
          <span className="hint">{backupInfo}.</span>
          <span className="hint">{cloudEnabled ? 'Les fiches importées sont ajoutées à ton compte et synchronisées.' : 'Les fiches sont enregistrées automatiquement dans ce navigateur.'}</span>
        </div>
      </div>
    </Modal>
  )
}

/** Notifications de tournage (réglage propre à cet appareil) */
function Notifications() {
  const [on, setOn] = useState(notificationsWanted)
  const supported = typeof Notification !== 'undefined'
  return (
    <div className="field">
      <label>Rappels de tournage</label>
      <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
        <span className="hint">
          La veille et le jour J, un message s’affiche à l’ouverture de l’appli.
          {supported ? ' Active aussi les notifications de cet appareil :' : ' Ce navigateur ne gère pas les notifications.'}
        </span>
        {supported && (
          <Switch
            on={on}
            onChange={async (v) => {
              const ok = await enableNotifications(v)
              setOn(ok)
              if (v && !ok) toast('🔕 Notifications refusées : autorise-les dans les réglages du navigateur')
            }}
          />
        )}
      </div>
    </div>
  )
}
