import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { LocalOAuthCallback } from './LocalOAuthCallback'
import { BrokerCompletion } from './BrokerCompletion'
import { ReleaseReviewCompletion } from './ReleaseReviewCompletion'
import { ReleasePrivacyPage } from './ReleaseSignupTerms'
import { releaseReviewRequested } from './lib/releaseReviewRuntime'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {releaseReviewRequested() && ['/privacy','/privacidade','/terms','/termos','/about','/sobre'].includes(window.location.pathname) ? <ReleasePrivacyPage/> : window.location.pathname === '/af10/complete' ? (releaseReviewRequested() ? <ReleaseReviewCompletion /> : <BrokerCompletion />) : window.location.pathname === '/auth/callback' ? <LocalOAuthCallback /> : <App />}
  </StrictMode>,
)
