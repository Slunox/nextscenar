import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base relative : fonctionne sur GitHub Pages (https://<user>.github.io/nextscenar/)
export default defineConfig({
  base: './',
  plugins: [react()],
})
