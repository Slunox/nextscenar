import { defineConfig } from '@playwright/test'

const CI = !!process.env.CI
const PORT = 5179

/**
 * Tests de bout en bout : l'appli tourne sans Firebase ni TMDB (mode sans compte).
 * La télécommande et la reconnaissance vocale sont simulées (voir e2e/helpers.ts).
 * En local, ils utilisent Edge déjà installé ; sur GitHub, Chromium.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  // la machine de GitHub est bien plus lente
  timeout: CI ? 60_000 : 30_000,
  retries: CI ? 1 : 0,
  reporter: CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    channel: CI ? undefined : 'msedge',
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !CI,
    // les variables vides l'emportent sur .env.local : pas de connexion, pas de TMDB
    env: { VITE_FIREBASE_API_KEY: '', VITE_FIREBASE_PROJECT_ID: '', VITE_TMDB_KEY: '' },
  },
})
