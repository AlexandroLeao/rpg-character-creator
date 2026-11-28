import { useState } from 'react'
import { SignupTerms } from './SignupTerms'
import { TurnstileChallenge } from './TurnstileChallenge'
import './LocalGoogleSignIn.css'
import type { Language } from './lib/authTranslations'
import { oauthPreviewEnabled, prepareGoogleOAuth } from './lib/oauthLocal'
import { brokerLabEnabled, brokerLabNotice, startBrokerFlow } from './lib/brokerRuntime'

export function LocalGoogleSignIn({ language, working, setWorking, signupTermsAccepted, beginWork, endWork }: { language: Language; working: boolean; setWorking: (value: boolean) => void; signupTermsAccepted?: boolean; beginWork?: () => boolean; endWork?: () => void }) {
  const [loginTermsAccepted, setLoginTermsAccepted] = useState(false)
  const signup = signupTermsAccepted !== undefined
  const accepted = signup ? signupTermsAccepted : loginTermsAccepted
  const [result, setResult] = useState<'preview' | 'error' | null>(null)
  const broker = brokerLabEnabled()
  const persistent = import.meta.env.VITE_AF10_PERSISTENT_LAB === 'true'
  const siteKey = import.meta.env.VITE_AF10_OAUTH_CAPTCHA_SITE_KEY?.trim() ?? ''
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  if (persistent ? !broker || !siteKey : !oauthPreviewEnabled() && !broker) return null
  const pt = language === 'pt'
  async function start() {
    if (!accepted || working || (persistent && !captchaToken)) return
    if (beginWork ? !beginWork() : false) return
    if (!beginWork) setWorking(true)
    setResult(null)
    let navigating = false
    try {
      if (broker) {
        if (persistent) {
          const token = captchaToken!
          setCaptchaToken(null)
          await startBrokerFlow(accepted, token)
        } else await startBrokerFlow(accepted)
        navigating = true
      }
      else { await prepareGoogleOAuth(accepted); setResult('preview') }
    } catch { setResult('error') } finally {
      if (!navigating) { if (persistent) { setCaptchaToken(null); setCaptchaReset(n => n + 1) }; if (endWork) endWork(); else setWorking(false) }
    }
  }
  return <section className="auth-form auth-local-oauth" aria-label={pt ? 'Prévia local de autenticação Google' : 'Local Google authentication preview'}>
    <p>{broker ? (signup ? (pt ? 'Use a conta Google exclusiva de teste.' : 'Use the dedicated Google test account.') : brokerLabNotice(language)) : pt ? 'Experimento local: não abre o Google nem cria uma conta. Uma futura integração usará apenas dados básicos de identidade; para excluir a conta, será necessária uma senha confirmada.' : 'Local experiment: does not open Google or create an account. A future integration uses basic identity data only; account deletion requires a confirmed password.'}</p>
    {!signup && <SignupTerms language={language} accepted={accepted} onAcceptedChange={setLoginTermsAccepted} />}
    {persistent && <TurnstileChallenge siteKey={siteKey} language={language} action="adventure-google-oauth" resetSignal={captchaReset} onTokenChange={setCaptchaToken} verified={Boolean(captchaToken)} />}
    <button className="auth-local-oauth__button" type="button" disabled={working || !accepted || (persistent && !captchaToken)} onClick={() => { void start() }}>{broker ? (signup ? (pt ? 'Teste: criar conta com Google' : 'Lab: sign up with Google') : (pt ? 'Teste: entrar com Google' : 'Lab: sign in with Google')) : signup ? (pt ? 'Prévia: criar conta com Google' : 'Preview: sign up with Google') : (pt ? 'Prévia: entrar com Google' : 'Preview: sign in with Google')}</button>
    {result && <p role={result === 'error' ? 'alert' : 'status'}>{result === 'preview' ? (pt ? 'Solicitação PKCE preparada. Redirecionamento bloqueado.' : 'PKCE request prepared. Redirect blocked.') : (broker ? (pt ? 'Não foi possível iniciar o teste.' : 'Unable to start the lab.') : (pt ? 'Não foi possível preparar a prévia.' : 'Unable to prepare the preview.'))}</p>}
  </section>
}
