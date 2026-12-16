import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
// Self-hosted fonts (no request to Google Fonts): only the latin subset
// is downloaded thanks to unicode-range.
import '@fontsource-variable/outfit'
import '@fontsource-variable/fraunces/opsz.css'
import './index.css'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'
import { initMonitoring } from './utils/monitoring'

initMonitoring()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {/* reducedMotion="user" makes Framer Motion honor prefers-reduced-motion;
          the CSS media query alone only covers CSS animations. */}
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </ErrorBoundary>
  </StrictMode>,
)
