import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Card, MediaInfo, Section, SubSection, StatusId, Template, TemplatePrefs, Values } from './types'
import { FREE, NO_PREFS, findTemplate, isBuiltin, type SavedTemplates } from './templates'
import { adjustCard, buildSections, buildTitle, defaultValues } from './variables'
import { uid } from './uid'
import type { ThemePref } from './theme'
import { markActivity } from './stats'

/**
 * Cache local (localStorage) ; avec Firebase configuré, src/sync.ts synchronise ce store avec Firestore.
 */

export { uid }

export interface Settings {
  tmdbKey: string
  language: string
  region: string
  wpm: number
  prompterFont: number
  prompterSpeed: number
  prompterMirror: boolean
  prompterWidth: number
  /** apparence de l'interface (sombre par défaut) */
  theme?: ThemePref
}

interface State {
  cards: Card[]
  settings: Settings
  /** modèles créés ou modifiés ; ceux d'origine restent dans src/templates.ts */
  templates: SavedTemplates
  templatePrefs: TemplatePrefs
  openCardId: string | null
  prompterCardId: string | null
  /** fiche ouverte en mode lecture */
  readerCardId: string | null
  createCard: (templateId: string, media?: MediaInfo, title?: string, values?: Values) => string
  /** change les réponses d'une fiche (top 5 → top 10) ; `dropWritten` retire aussi les blocs déjà écrits */
  setAnswers: (cardId: string, values: Values, dropWritten?: boolean) => void
  saveTemplate: (t: Template) => void
  /** supprime un modèle, ou rend à un modèle d'origine sa version de départ */
  dropTemplate: (id: string) => void
  setTemplatePrefs: (patch: Partial<Omit<TemplatePrefs, 'updatedAt'>>) => void
  updateCard: (id: string, patch: Partial<Card>) => void
  deleteCard: (id: string) => void
  duplicateCard: (id: string) => string
  moveCard: (id: string, status: StatusId, overId?: string | null) => void
  reorderCard: (id: string, overId: string) => void
  updateSection: (cardId: string, sectionId: string, patch: Partial<Section>) => void
  /** modifie la liste des sous-blocs d'une section */
  setItems: (cardId: string, sectionId: string, change: (items: SubSection[]) => SubSection[]) => void
  updateItem: (cardId: string, sectionId: string, itemId: string, patch: Partial<SubSection>) => void
  /** après la section donnée, au début (null) ou à la fin ; renvoie l'id de la nouvelle */
  addSection: (cardId: string, afterId?: string | null) => string
  removeSection: (cardId: string, sectionId: string) => void
  reorderSections: (cardId: string, from: number, to: number) => void
  setOpenCard: (id: string | null) => void
  setPrompter: (id: string | null) => void
  setReader: (id: string | null) => void
  updateSettings: (patch: Partial<Settings>) => void
  importCards: (cards: Card[], replace: boolean) => void
}

const touch = (c: Card): Card => ({ ...c, updatedAt: Date.now() })

/** date de publication : posée au passage en « Publié », retirée si la fiche en ressort */
export const stampStatus = (prev: Card, next: Card): Card => {
  if (prev.status === next.status) return next
  if (next.status === 'published') return { ...next, publishedAt: next.publishedAt ?? Date.now() }
  if (prev.status === 'published') return { ...next, publishedAt: undefined }
  return next
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      cards: [],
      templates: {},
      templatePrefs: NO_PREFS,
      openCardId: null,
      prompterCardId: null,
      readerCardId: null,
      settings: {
        tmdbKey: '',
        language: 'fr-FR',
        region: 'FR',
        wpm: 160,
        prompterFont: 64,
        prompterSpeed: 40,
        prompterMirror: false,
        prompterWidth: 70,
      },

      createCard: (templateId, media, title, values) => {
        const tpl = findTemplate(templateId, get().templates) ?? FREE
        const answers = { ...defaultValues(tpl), ...values }
        const id = uid()
        const now = Date.now()
        const card: Card = {
          id,
          title: title || buildTitle(tpl, answers, media?.title) || media?.title || `Nouvelle fiche ${tpl.label.toLowerCase()}`,
          categoryId: tpl.id,
          look: { label: tpl.label, emoji: tpl.emoji, color: tpl.color },
          // sans variable, il n'y aura rien à ajuster : inutile de garder le modèle dans la fiche
          template: tpl.vars.length ? { source: structuredClone(tpl), values: answers } : undefined,
          status: 'idea',
          media,
          sections: buildSections(tpl, answers, media?.title),
          checklist: tpl.checklist.filter((text) => text.trim()).map((text) => ({ id: uid(), text, done: false })),
          tags: [...tpl.tags],
          targetMinutes: tpl.targetMinutes,
          priority: 'normal',
          createdAt: now,
          updatedAt: now,
        }
        set((st) => ({ cards: [card, ...st.cards] }))
        return id
      },

      setAnswers: (cardId, values, dropWritten) =>
        set((st) => ({
          cards: st.cards.map((c) => {
            if (c.id !== cardId || !c.template) return c
            const { sections, title } = adjustCard(c, values, dropWritten)
            return touch({ ...c, sections, title, template: { ...c.template, values } })
          }),
        })),

      saveTemplate: (t) => set((st) => ({ templates: { ...st.templates, [t.id]: { ...t, updatedAt: Date.now() } } })),

      // une trace reste enregistrée : sans elle, un autre appareil renverrait l'ancienne version
      dropTemplate: (id) =>
        set((st) => {
          const hidden = st.templatePrefs.hidden.filter((x) => x !== id)
          const forget = !isBuiltin(id) && hidden.length < st.templatePrefs.hidden.length
          return {
            templates: { ...st.templates, [id]: { id, gone: true, updatedAt: Date.now() } },
            ...(forget && { templatePrefs: { ...st.templatePrefs, hidden, updatedAt: Date.now() } }),
          }
        }),

      setTemplatePrefs: (patch) => set((st) => ({ templatePrefs: { ...st.templatePrefs, ...patch, updatedAt: Date.now() } })),

      updateCard: (id, patch) =>
        set((st) => ({ cards: st.cards.map((c) => (c.id === id ? touch(stampStatus(c, { ...c, ...patch })) : c)) })),

      deleteCard: (id) =>
        set((st) => ({
          cards: st.cards.filter((c) => c.id !== id),
          openCardId: st.openCardId === id ? null : st.openCardId,
        })),

      duplicateCard: (id) => {
        const src = get().cards.find((c) => c.id === id)
        if (!src) return id
        const nid = uid()
        const now = Date.now()
        const copy: Card = {
          ...structuredClone(src),
          id: nid,
          title: `${src.title} (copie)`,
          status: 'idea',
          createdAt: now,
          updatedAt: now,
        }
        copy.sections = copy.sections.map((s) => ({ ...s, id: uid(), items: s.items?.map((i) => ({ ...i, id: uid() })) }))
        set((st) => {
          const idx = st.cards.findIndex((c) => c.id === id)
          const cards = [...st.cards]
          cards.splice(idx + 1, 0, copy)
          return { cards }
        })
        return nid
      },

      moveCard: (id, status, overId) =>
        set((st) => {
          const cards = [...st.cards]
          const from = cards.findIndex((c) => c.id === id)
          if (from < 0) return st
          const [card] = cards.splice(from, 1)
          const moved = card.status === status ? card : touch(stampStatus(card, { ...card, status }))
          let to = overId ? cards.findIndex((c) => c.id === overId) : -1
          if (to < 0) {
            // fin de colonne : après la dernière carte du même statut
            let last = -1
            cards.forEach((c, i) => c.status === status && (last = i))
            to = last >= 0 ? last + 1 : cards.length
          }
          cards.splice(to, 0, moved)
          return { cards }
        }),

      reorderCard: (id, overId) =>
        set((st) => {
          const from = st.cards.findIndex((c) => c.id === id)
          const to = st.cards.findIndex((c) => c.id === overId)
          if (from < 0 || to < 0 || from === to) return st
          const cards = [...st.cards]
          const [c] = cards.splice(from, 1)
          cards.splice(to, 0, c)
          return { cards }
        }),

      updateSection: (cardId, sectionId, patch) => {
        // jour d'écriture, pour la série affichée dans les statistiques
        if (patch.content !== undefined) markActivity()
        set((st) => ({
          cards: st.cards.map((c) =>
            c.id === cardId
              ? touch({ ...c, sections: c.sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)) })
              : c,
          ),
        }))
      },

      setItems: (cardId, sectionId, change) =>
        set((st) => ({
          cards: st.cards.map((c) => {
            if (c.id !== cardId) return c
            const sections = c.sections.map((s) => {
              if (s.id !== sectionId) return s
              const items = change(s.items ?? [])
              return { ...s, items: items.length ? items : undefined }
            })
            return touch({ ...c, sections })
          }),
        })),

      updateItem: (cardId, sectionId, itemId, patch) => {
        if (patch.content !== undefined) markActivity()
        get().setItems(cardId, sectionId, (items) => items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)))
      },

      addSection: (cardId, afterId) => {
        const nid = uid()
        set((st) => ({
          cards: st.cards.map((c) => {
            if (c.id !== cardId) return c
            const sections = [...c.sections]
            const idx = afterId === null ? 0 : afterId ? sections.findIndex((s) => s.id === afterId) + 1 : sections.length
            sections.splice(idx, 0, { id: nid, title: 'Nouvelle section', content: '' })
            return touch({ ...c, sections })
          }),
        }))
        return nid
      },

      removeSection: (cardId, sectionId) =>
        set((st) => ({
          cards: st.cards.map((c) =>
            c.id === cardId ? touch({ ...c, sections: c.sections.filter((s) => s.id !== sectionId) }) : c,
          ),
        })),

      reorderSections: (cardId, from, to) =>
        set((st) => ({
          cards: st.cards.map((c) => {
            if (c.id !== cardId) return c
            const sections = [...c.sections]
            const [s] = sections.splice(from, 1)
            sections.splice(to, 0, s)
            return touch({ ...c, sections })
          }),
        })),

      setOpenCard: (id) => set({ openCardId: id }),
      setPrompter: (id) => set({ prompterCardId: id }),

      setReader: (id) => set({ readerCardId: id }),
      updateSettings: (patch) => set((st) => ({ settings: { ...st.settings, ...patch } })),
      importCards: (incoming, replace) =>
        set((st) => {
          if (replace) return { cards: incoming }
          const ids = new Set(st.cards.map((c) => c.id))
          return { cards: [...st.cards, ...incoming.filter((c) => !ids.has(c.id))] }
        }),
    }),
    {
      name: 'nextscenar',
      version: 2,
      // v2 : suppression des fiches d’exemple des premières versions
      migrate: (persisted, version) => migrateState(persisted, version) as never,
      partialize: (s) => ({ cards: s.cards, settings: s.settings, templates: s.templates, templatePrefs: s.templatePrefs }),
    },
  ),
)

const DEMO_TITLES = new Set([
  'Top 5 des séries SF de 2026',
  'Les sorties de janvier',
  'Avis : ma série coup de cœur',
  'Mes visionnages de décembre',
  'Critique du blockbuster de Noël',
  'Le trailer qui a tout cassé',
  'FAQ : vos questions',
])

/** Données enregistrées d'une ancienne version → format actuel */
export function migrateState(persisted: unknown, version: number) {
  const st = persisted as { cards?: Card[] }
  // v2 : suppression des fiches d’exemple des premières versions
  if (version < 2 && st?.cards) st.cards = st.cards.filter((c) => !DEMO_TITLES.has(c.title))
  return st
}

/** Utilitaires texte */
export const stripHtml = (html: string) =>
  html
    .replace(/<\/(p|h\d|li|blockquote)>/g, '\n')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')

export const countWords = (html: string) => {
  const t = stripHtml(html).trim()
  return t ? t.split(/\s+/).length : 0
}

/** mots d'une section, sous-blocs compris */
export const sectionWords = (s: Section) => (s.items ?? []).reduce((n, i) => n + countWords(i.content), countWords(s.content))
export const cardWords = (c: Card) => c.sections.reduce((n, s) => n + sectionWords(s), 0)

export const formatDuration = (words: number, wpm: number) => {
  const secs = Math.round((words / Math.max(60, wpm)) * 60)
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return m ? `${m} min ${s.toString().padStart(2, '0')}` : `${s} s`
}

export const cardProgress = (c: Card) => {
  if (!c.sections.length) return 0
  const filled = c.sections.filter((s) => sectionWords(s) >= 5).length
  return filled / c.sections.length
}

/** Clé TMDB fournie au build (VITE_TMDB_KEY), utilisée si aucune clé perso n'est saisie */
export const DEFAULT_TMDB_KEY = (import.meta.env.VITE_TMDB_KEY ?? '').trim()
export const effectiveTmdbKey = (s: Settings) => s.tmdbKey.trim() || DEFAULT_TMDB_KEY
