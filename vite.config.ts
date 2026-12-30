import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Après une mise à jour (src/smoothReload.ts), la page n'apparaît qu'une fois l'appli dessinée :
 * le même script est redemandé avec « blocking=render », et l'ancienne page reste affichée en attendant.
 */
const waitForApp: Plugin = {
  name: 'wait-for-app',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) =>
      html.replace(
        /<script type="module"[^>]*><\/script>/,
        (tag) =>
          `${tag}\n    <script>try{if(sessionStorage.getItem('nextscenar-maj')){const s=document.currentScript.previousElementSibling.cloneNode();s.setAttribute('blocking','render');document.head.append(s)}}catch{}</script>`,
      ),
  },
}

// base relative : fonctionne sur GitHub Pages (https://<user>.github.io/nextscenar/)
export default defineConfig({
  base: './',
  plugins: [
    react(),
    waitForApp,
    // Appli installable et utilisable hors ligne : tous les fichiers du site sont gardés par un service worker
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'NextScenar',
        short_name: 'NextScenar',
        description: 'Prépare, écris et tourne tes vidéos ciné & séries.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0b0a12',
        theme_color: '#0b0a12',
        // icônes générées une fois pour toutes dans public/ (npx pwa-assets-generator)
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // affiches TMDB déjà vues : gardées pour le hors-ligne (300 max, 60 jours)
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname === 'image.tmdb.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'tmdb-images',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
