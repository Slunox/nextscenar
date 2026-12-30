import { StrictMode } from 'react'
import { MotionConfig } from 'motion/react'
import { createRoot } from 'react-dom/client'
// polices embarquées (plus de Google Fonts) : l'appli s'affiche pareil hors ligne
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/outfit/latin-500.css'
import '@fontsource/outfit/latin-600.css'
import '@fontsource/outfit/latin-700.css'
import '@fontsource/outfit/latin-800.css'
import './index.css'
import './templates.css'
import App from './App.tsx'
import { startCloud } from './cloud'
import { startHistory } from './history'
import { firstRender } from './smoothReload'
import { applySavedTheme } from './theme'

applySavedTheme()
startCloud()
startHistory()

const root = createRoot(document.getElementById('root')!)
firstRender(() => root.render(
  <StrictMode>
    {/* « Réduire les animations » du système : les animations deviennent de simples fondus */}
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
))
