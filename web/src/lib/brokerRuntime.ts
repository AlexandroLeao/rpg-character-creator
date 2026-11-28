// Explicit local lab mode; no production activation.
import { createBrokerClient } from './oauthBrokerClient'
import type { Language } from './authTranslations'
const ORIGIN = 'http://127.0.0.1:5173'
export function brokerLabEnabled() {
  return import.meta.env.DEV === true && import.meta.env.VITE_AF10_BROKER_LAB === 'true' &&
    import.meta.env.VITE_AF10_GOOGLE_OAUTH === 'true' && window.location.origin === ORIGIN &&
    import.meta.env.VITE_SUPABASE_URL === 'http://127.0.0.1:54321' && (import.meta.env.VITE_AF10_PERSISTENT_LAB === 'true' ? Boolean(import.meta.env.VITE_AF10_OAUTH_CAPTCHA_SITE_KEY?.trim()) : !import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim())
}
export function brokerLabNotice(language: Language) {
  return language === 'pt' ? 'Laboratório exclusivo para conta de teste (af10-lab-v1). Ao aceitar os termos e escolher Google, você autoriza o registro local de teste do UUID, versão e data; Google fornece identidade básica e Supabase autentica. Não é o aviso definitivo. A exclusão exige senha confirmada.' : 'Dedicated test-account lab (af10-lab-v1). By accepting the terms and choosing Google, you authorize a local test record of UUID, version and date; Google supplies basic identity and Supabase authenticates. This is not the final notice. Deletion requires a confirmed password.'
}
async function client() {
  if (!brokerLabEnabled()) throw Error('Lab unavailable')
  const { supabase } = await import('./supabase')
  return createBrokerClient({auth:supabase.auth,dev:true,enabled:true,captchaConfigured:import.meta.env.VITE_AF10_PERSISTENT_LAB === 'true',persistentLab:import.meta.env.VITE_AF10_PERSISTENT_LAB === 'true',origin:window.location.origin,storage:window.sessionStorage,request:window.fetch.bind(window),random:()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')})
}
export async function startBrokerFlow(accepted: boolean, captchaToken?: string) {
  const c = await client()
  const location = await c.begin(accepted,captchaToken)
  window.location.assign(location)
}
export async function completeBrokerFlow() {
  const c = await client()
  return c.finish(window.location.href)
}
export function returnToApp() { window.location.replace('/') }
