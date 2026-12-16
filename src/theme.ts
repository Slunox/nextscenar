/**
 * Thème de l'interface : sombre (par défaut), clair, ou celui du système.
 * Appliqué sur <html data-theme> ; le prompteur reste toujours noir.
 */
export type ThemePref = 'dark' | 'light' | 'system'

const media = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: light)') : null

export function resolveTheme(pref: ThemePref | undefined): 'dark' | 'light' {
  if (pref === 'light') return 'light'
  if (pref === 'system') return media?.matches ? 'light' : 'dark'
  return 'dark'
}

let current: ThemePref | undefined
export function applyTheme(pref: ThemePref | undefined) {
  current = pref
  const theme = resolveTheme(pref)
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f5f3fa' : '#0b0a12')
}
media?.addEventListener('change', () => current === 'system' && applyTheme(current))

/** Au démarrage, avant le premier affichage : on lit le réglage enregistré pour éviter un flash */
export function applySavedTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem('nextscenar') ?? 'null') as { state?: { settings?: { theme?: ThemePref } } } | null
    applyTheme(saved?.state?.settings?.theme)
  } catch {
    applyTheme(undefined)
  }
}
