import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// Catch Chrome's beforeinstallprompt at startup, before the lazy InstallHelp page loads.
import './lib/install/installPrompt'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
