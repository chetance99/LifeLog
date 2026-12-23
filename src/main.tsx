import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/newsreader/wght-italic.css'
import './index.css'
import App from './App'
import { initPwaInstallCapture } from '@/lib/pwaInstall'

// Capture `beforeinstallprompt` as early as possible so the login screen can
// trigger the browser's install flow on a later click.
initPwaInstallCapture()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
