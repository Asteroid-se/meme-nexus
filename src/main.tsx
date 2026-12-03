import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { shouldReloadForStaleChunk } from './lib/staleChunk'

// Yeni yayından önce açılmış sekme eski bir parçayı (ör. admin paneli) yükleyemezse bir kez yenile
window.addEventListener('vite:preloadError', (e) => {
  if (shouldReloadForStaleChunk(window.sessionStorage)) {
    e.preventDefault()
    window.location.reload()
  }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
