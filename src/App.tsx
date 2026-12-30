import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarClock, CalendarDays, Clapperboard, Columns3, Clock, BarChart3, Download, LayoutTemplate, Moon, Plus, Search, Settings, Sparkles, Sun, Trash2 } from 'lucide-react'
import { Logo } from './components/Logo'
import { Board } from './components/Board'
import { NewCardDialog } from './components/NewCardDialog'
import { AccountMenu, AuthScreen } from './components/Account'
import { UpdatePrompt } from './components/UpdatePrompt'
import { exportBackup } from './backup'
import { startReminders } from './reminders'
import { matches, terms, useSearch } from './search'
import { CommandPalette, type Command } from './components/CommandPalette'
import { Welcome } from './components/Welcome'
import { RemoteControl } from './components/RemoteControl'
import { applyTheme, resolveTheme } from './theme'
import { cloudEnabled, useCloud } from './cloud'
import { useTagFilter } from './tagUtils'
import { TagFilter } from './components/TagFilter'
import { STATUSES } from './templates'
import { lazyScreen } from './lazyScreen'
import { openLibrary, useLibrary, useRemovedTemplates, useTemplates } from './library'
import { cardWords, formatDuration, useStore } from './store'
import { Toasts } from './ui'
import type { StatusId, Template } from './types'
import { useToday } from './clock'

// écrans lourds chargés à la demande (l'éditeur embarque TipTap) : le tableau s'affiche plus vite
const CardEditor = lazyScreen(() => import('./components/CardEditor').then((m) => m.CardEditor))
const CalendarView = lazyScreen(() => import('./components/CalendarView').then((m) => m.CalendarView))
const Reader = lazyScreen(() => import('./components/Reader').then((m) => m.Reader))
const Prompter = lazyScreen(() => import('./components/Prompter').then((m) => m.Prompter))
const SettingsDialog = lazyScreen(() => import('./components/SettingsDialog').then((m) => m.SettingsDialog))
const StatsDialog = lazyScreen(() => import('./components/StatsDialog').then((m) => m.default))
const TrashDialog = lazyScreen(() => import('./components/TrashDialog').then((m) => m.default))
const TemplateLibrary = lazyScreen(() => import('./components/templates/TemplateLibrary').then((m) => m.default))
const TemplateEditor = lazyScreen(() => import('./components/templates/TemplateEditor').then((m) => m.default))

/** Une fois le tableau affiché, on précharge les écrans pour qu'ils s'ouvrent sans attendre */
function preloadScreens() {
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500))
  idle(() => {
    for (const screen of [CardEditor, SettingsDialog, CalendarView, Prompter, Reader, StatsDialog, TrashDialog, TemplateLibrary, TemplateEditor]) screen.preload()
  })
}

const closeLibrary = () => useLibrary.setState({ open: false })
const closeTemplate = () => useLibrary.setState({ editing: null })

export default function App() {
  const cards = useStore((s) => s.cards)
  const wpm = useStore((s) => s.settings.wpm)
  const openId = useStore((s) => s.openCardId)
  const prompterId = useStore((s) => s.prompterCardId)
  const readerId = useStore((s) => s.readerCardId)
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<string | null>(null)
  const tag = useTagFilter((s) => s.tag)
  const [newIn, setNewIn] = useState<StatusId | null>(null)
  const [settings, setSettings] = useState(false)
  // 0 : fermée ; sinon une clé neuve à chaque ouverture (jamais l'ancienne palette en train de se fermer)
  const [palette, setPalette] = useState(0)
  const [stats, setStats] = useState(false)
  const [trash, setTrash] = useState(false)
  const library = useLibrary((s) => s.open)
  const editing = useLibrary((s) => s.editing)
  const [view, setView] = useState<'board' | 'calendar'>(() => (localStorage.getItem('nextscenar-view') === 'calendar' ? 'calendar' : 'board'))
  useEffect(() => localStorage.setItem('nextscenar-view', view), [view])
  useEffect(preloadScreens, [])
  const themePref = useStore((s) => s.settings.theme)
  useEffect(() => applyTheme(themePref), [themePref])
  const searchRef = useRef<HTMLInputElement>(null)
  const cloudUser = useCloud((s) => s.user)
  const cloudReady = useCloud((s) => s.ready)
  // avec Firebase : écran de connexion tant qu'on n'est pas connecté et synchronisé
  const localMode = useCloud((s) => s.local)
  const gate = cloudEnabled && !localMode && (!cloudUser || !cloudReady)
  // rappels de tournage (veille et jour J), une fois le studio ouvert
  useEffect(() => {
    if (gate) return
    const r = setTimeout(startReminders, 2500)
    return () => clearTimeout(r)
  }, [gate])

  // la saisie reste fluide : la liste suit juste après, en tâche de fond
  const deferredQuery = useDeferredValue(query)
  const words = useMemo(() => terms(deferredQuery), [deferredQuery])
  const filtered = useMemo(
    () => cards.filter((c) => (!cat || c.categoryId === cat) && (!tag || c.tags.includes(tag)) && matches(c, words)),
    [cards, words, cat, tag],
  )
  // les cartes affichent l'extrait trouvé
  useEffect(() => useSearch.setState({ words }), [words])

  // un modèle masqué ou supprimé garde son filtre tant que des fiches l'utilisent
  const templates = useTemplates()
  const hidden = useStore((s) => s.templatePrefs.hidden)
  const removed = useRemovedTemplates()
  const used = (t: Template) => cards.some((c) => c.categoryId === t.id)
  const chips = [...templates.filter((t) => !hidden.includes(t.id) || used(t)), ...removed.filter(used)]

  const openCard = cards.find((c) => c.id === openId)
  const prompterCard = cards.find((c) => c.id === prompterId)
  const readerCard = cards.find((c) => c.id === readerId)

  // Ctrl + K : palette de commandes, même en pleine écriture
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K') && !gate && !prompterId && !readerId) {
        e.preventDefault()
        setPalette((p) => (p ? 0 : Date.now()))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [gate, prompterId, readerId])

  // raccourcis globaux
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable=true]')
      if (typing || gate || openId || prompterId || readerId || newIn || settings || stats || trash || library || editing || !!palette) return
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        setNewIn('idea')
      } else if (e.key === 'c' || e.key === 'C') setView((v) => (v === 'board' ? 'calendar' : 'board'))
      else if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openId, prompterId, readerId, newIn, settings, stats, trash, library, editing, gate, palette])

  const themeNow = resolveTheme(themePref)
  const actions = useMemo<Command[]>(
    () => [
      { id: 'new', label: 'Nouvelle fiche', hint: 'N', icon: <Plus size={16} />, keywords: 'créer ajouter', run: () => setNewIn('idea') },
      { id: 'board', label: 'Vue Kanban', hint: 'C', icon: <Columns3 size={16} />, keywords: 'tableau colonnes', run: () => (useStore.getState().setOpenCard(null), setView('board')) },
      { id: 'calendar', label: 'Vue Calendrier', hint: 'C', icon: <CalendarDays size={16} />, keywords: 'planning dates tournage', run: () => (useStore.getState().setOpenCard(null), setView('calendar')) },
      {
        id: 'theme',
        label: themeNow === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre',
        icon: themeNow === 'dark' ? <Sun size={16} /> : <Moon size={16} />,
        keywords: 'apparence couleurs mode nuit jour theme thème clair sombre light dark',
        run: () => useStore.getState().updateSettings({ theme: themeNow === 'dark' ? 'light' : 'dark' }),
      },
      { id: 'stats', label: 'Statistiques', icon: <BarChart3 size={16} />, keywords: 'stats publiées mois série rythme', run: () => setStats(true) },
      { id: 'templates', label: 'Mes modèles', icon: <LayoutTemplate size={16} />, keywords: 'modele template bibliothèque variables format créer', run: openLibrary },
      { id: 'backup', label: 'Exporter une sauvegarde (JSON)', icon: <Download size={16} />, keywords: 'sauvegarde backup export', run: exportBackup },
      { id: 'trash', label: 'Corbeille', icon: <Trash2 size={16} />, keywords: 'supprimées restaurer récupérer effacer', run: () => setTrash(true) },
      { id: 'settings', label: 'Réglages', icon: <Settings size={16} />, keywords: 'options tmdb débit', run: () => setSettings(true) },
    ],
    [themeNow],
  )

  const toShoot = cards.filter((c) => c.status === 'ready')
  const inProgress = cards.filter((c) => ['idea', 'writing', 'ready'].includes(c.status))
  const today = useToday()
  const nextShoot = cards
    .filter((c) => c.shootDate && c.shootDate >= today && ['idea', 'writing', 'ready'].includes(c.status))
    .sort((a, b) => a.shootDate!.localeCompare(b.shootDate!))[0]
  const minutesToShoot = toShoot.reduce((n, c) => n + cardWords(c), 0)

  return (
    <>
      <div className="ambient">
        <div className="blob b1" />
        <div className="blob b2" />
        <div className="blob b3" />
        <div className="grain" />
      </div>

      <div className="app">
        <header className="topbar">
          <Logo />
          <label className="search">
            <Search size={16} className="muted" />
            <input ref={searchRef} placeholder="Rechercher une fiche, un titre, un mot…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <span className="kbd">/</span>
          </label>
          <div className="top-actions">
            <AccountMenu />
            <button className="btn icon ghost" title="Statistiques" aria-label="Statistiques" onClick={() => setStats(true)}>
              <BarChart3 size={18} />
            </button>
            <button className="btn icon ghost" title="Réglages" onClick={() => setSettings(true)}>
              <Settings size={18} />
            </button>
            <button className="btn primary new-btn" onClick={() => setNewIn('idea')} title="Nouvelle fiche (N)">
              <Plus size={17} /> <span className="lbl">Nouvelle fiche</span> <span className="kbd" style={{ borderColor: 'rgba(255,255,255,.35)', color: '#fff' }}>N</span>
            </button>
          </div>
        </header>

        <nav className="filterbar">
          <div className="chips">
            <button className={`chip${!cat ? ' on' : ''}`} onClick={() => setCat(null)}>
              Tout
            </button>
            {chips.map((c) => (
              <button key={c.id} className={`chip${cat === c.id ? ' on' : ''}`} style={{ ['--c' as string]: c.color }} onClick={() => setCat(cat === c.id ? null : c.id)}>
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
          <TagFilter />
          <div className="view-switch">
            {([
              ['board', 'Kanban', Columns3],
              ['calendar', 'Calendrier', CalendarDays],
            ] as const).map(([id, label, Icon]) => (
              <button key={id} className={view === id ? 'on' : ''} onClick={() => setView(id)} title={`${label} (C)`}>
                {view === id && <motion.span layoutId="view-pill" className="pill-bg" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
        </nav>

        <div className="stats">
          <div className="stat" style={{ ['--c' as string]: '#3fd0c9' }}>
            <div className="ico">
              <Clapperboard size={17} />
            </div>
            <div>
              <div className="v">{toShoot.length}</div>
              <div className="l">prête{toShoot.length > 1 ? 's' : ''} à tourner</div>
            </div>
          </div>
          <div className="stat" style={{ ['--c' as string]: '#f5b740' }}>
            <div className="ico">
              <Sparkles size={17} />
            </div>
            <div>
              <div className="v">{inProgress.length}</div>
              <div className="l">en préparation</div>
            </div>
          </div>
          <div className="stat" style={{ ['--c' as string]: '#ff4f8b' }}>
            <div className="ico">
              <Clock size={17} />
            </div>
            <div>
              <div className="v">{minutesToShoot ? formatDuration(minutesToShoot, wpm) : '0 s'}</div>
              <div className="l">de texte à enregistrer</div>
            </div>
          </div>
          <div className="stat" style={{ ['--c' as string]: '#7c8cff' }}>
            <div className="ico">
              <CalendarClock size={17} />
            </div>
            <div>
              <div className="v" style={{ fontSize: 15 }}>
                {nextShoot ? new Date(nextShoot.shootDate!).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : '—'}
              </div>
              <div className="l" style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {nextShoot ? nextShoot.title : 'aucun tournage planifié'}
              </div>
            </div>
          </div>
          <div className="stat stat-progress">
            <div className="bar">
              {STATUSES.map((s) => {
                const n = cards.filter((c) => c.status === s.id).length
                return n ? <span key={s.id} style={{ flexGrow: n, background: s.color }} title={`${s.label} : ${n}`} /> : null
              })}
            </div>
            <div className="legend">
              {STATUSES.map((s) => (
                <span key={s.id}>
                  <i style={{ background: s.color }} />
                  {s.label} {cards.filter((c) => c.status === s.id).length}
                </span>
              ))}
            </div>
          </div>
        </div>

        {cards.length === 0 && <Welcome onCreate={() => setNewIn('idea')} onImport={() => setSettings(true)} />}
        {view === 'board' ? (
          <Board cards={filtered} onAdd={(s) => setNewIn(s)} />
        ) : (
          <Suspense fallback={<div className="screen-loading"><span className="spinner" /></div>}>
            <CalendarView cards={filtered} />
          </Suspense>
        )}
      </div>

      <AnimatePresence>
        {newIn && (
          <NewCardDialog
            status={newIn}
            onClose={() => setNewIn(null)}
            onOpenSettings={() => {
              setNewIn(null)
              setSettings(true)
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {openCard && (
          <Suspense key={openCard.id} fallback={null}>
            <CardEditor card={openCard} onOpenSettings={() => setSettings(true)} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>{!!palette && <CommandPalette key={palette} actions={actions} onClose={() => setPalette(0)} />}</AnimatePresence>
      <AnimatePresence>
        {stats && (
          <Suspense key="stats" fallback={null}>
            <StatsDialog onClose={() => setStats(false)} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {settings && (
          <Suspense key="settings" fallback={null}>
            <SettingsDialog
              onClose={() => setSettings(false)}
              onOpenTrash={() => {
                setSettings(false)
                setTrash(true)
              }}
            />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {library && (
          <Suspense key="library" fallback={null}>
            <TemplateLibrary onClose={closeLibrary} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {editing && (
          <Suspense key={editing} fallback={null}>
            <TemplateEditor id={editing} onClose={closeTemplate} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {trash && (
          <Suspense key="trash" fallback={null}>
            <TrashDialog onClose={() => setTrash(false)} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {readerCard && (
          <Suspense key={`reader-${readerCard.id}`} fallback={null}>
            <Reader card={readerCard} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {prompterCard && (
          // une clé par fiche : un autre prompteur ouvert pendant l'animation de fermeture repart de zéro
          <Suspense key={`prompter-${prompterCard.id}`} fallback={null}>
            <Prompter card={prompterCard} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>{gate && <AuthScreen />}</AnimatePresence>
      {/* pastilles du bas, empilées dans une seule colonne pour ne jamais se recouvrir */}
      <div className="dock">
        <Toasts />
        <UpdatePrompt />
        <RemoteControl />
      </div>
    </>
  )
}
