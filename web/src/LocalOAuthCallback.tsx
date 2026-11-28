import { useEffect, useState } from 'react'
import type { Language } from './lib/authTranslations'
import { rejectUnapprovedOAuthCallback } from './lib/oauthLocal'
import './App.css'

const LANGUAGE_STORAGE_KEY = 'adventure-files-language'

function initialLanguage(): Language {
  try { return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'pt' ? 'pt' : 'en' }
  catch { return 'en' }
}

export function LocalOAuthCallback() {
  const [language, setLanguage] = useState<Language>(initialLanguage)
  const pt = language === 'pt'
  useEffect(() => {
    try { rejectUnapprovedOAuthCallback(window.location.href) } catch { /* No credentials or provider errors in UI. */ }
  }, [])
  useEffect(() => { document.documentElement.lang = pt ? 'pt-BR' : 'en' }, [pt])

  function changeLanguage(next: Language) {
    setLanguage(next)
    try { window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next) } catch { /* Keep language switching available. */ }
  }

  return (
    <main className="auth-shell">
      <section className="auth-window">
        <header className="auth-titlebar">
          <h1 className="auth-titlebar__heading">OAuth — experimental</h1>
          <nav className="auth-language" aria-label={pt ? 'Idioma' : 'Language'}>
            <button type="button" aria-label="Português" aria-pressed={pt} onClick={() => changeLanguage('pt')}>PT</button>
            <span aria-hidden="true">/</span>
            <button type="button" aria-label="English" aria-pressed={!pt} onClick={() => changeLanguage('en')}>EN</button>
          </nav>
        </header>
        <div className="auth-content">
          <div className="auth-success">
            <p role="alert">{pt ? 'Callback não autorizado.' : 'Callback not authorized.'}</p>
            <button type="button" onClick={() => window.location.assign('/')}>{pt ? 'Voltar' : 'Back'}</button>
          </div>
        </div>
      </section>
    </main>
  )
}
