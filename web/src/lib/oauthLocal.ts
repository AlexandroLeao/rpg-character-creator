// AF-10 experimental local-only integration. No hosted or production activation.
import { createClient } from '@supabase/supabase-js'
import { supabase } from './supabase'

const authOrigin = 'http://127.0.0.1:54321'
const appOrigin = 'http://127.0.0.1:5173'
const callback = `${appOrigin}/auth/callback`
const prefix = 'adventure-files-af10-oauth:'
let busy = false

export function localOAuthAllowed(dev: boolean, flag: unknown, origin: string, authUrl: unknown, captcha: unknown): boolean {
  return dev === true && flag === 'true' && origin === appOrigin && authUrl === authOrigin && !captcha
}
export function oauthPreviewEnabled() {
  return localOAuthAllowed(import.meta.env.DEV, import.meta.env.VITE_AF10_GOOGLE_OAUTH, window.location.origin, import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_TURNSTILE_SITE_KEY)
}
// Provider navigation is intentionally hard-disabled in this reviewed candidate.
// A later approved provider test must change and review this gate explicitly.
const providerNavigationAllowed = false

export function parseLocalOAuthCallback(raw: string): string {
  const u = new URL(raw)
  const code = u.searchParams.get('code') ?? ''
  let parameterCount = 0
  u.searchParams.forEach(() => { parameterCount += 1 })
  if (u.origin !== appOrigin || u.pathname !== '/auth/callback' || u.username || u.password || u.hash || parameterCount !== 1 || u.searchParams.getAll('code').length !== 1 || !/^[A-Za-z0-9_-]{1,512}$/.test(code)) throw Error('Invalid OAuth callback')
  return code
}
export function createOAuthTabStorage(instanceKey: string, backing: Storage) {
  const resolve = (key: string) => {
    if (key !== instanceKey && !key.startsWith(`${instanceKey}-`)) throw Error('Unexpected OAuth storage key')
    return `${prefix}sdk${key.slice(instanceKey.length)}`
  }
  return {
    getItem: (key: string) => backing.getItem(resolve(key)),
    setItem: (key: string, value: string) => backing.setItem(resolve(key), value),
    removeItem: (key: string) => backing.removeItem(resolve(key)),
  }
}
export function clearOAuthTabStorage(backing: Storage) {
  for (let i = backing.length - 1; i >= 0; i--) {
    const k = backing.key(i)
    if (k?.startsWith(prefix)) backing.removeItem(k)
  }
}
function makeClient() {
  if (!oauthPreviewEnabled()) throw Error('OAuth experiment disabled')
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!key) throw Error('Local Auth configuration unavailable')
  const storageKey = `af10-oauth-${crypto.randomUUID()}`
  return createClient(authOrigin, key, {
    auth: { flowType: 'pkce', autoRefreshToken: false, persistSession: true, detectSessionInUrl: false, storageKey, storage: createOAuthTabStorage(storageKey, window.sessionStorage) },
    global: { fetch: async (input, init) => {
      const req = new Request(input, init)
      if (new URL(req.url).origin !== authOrigin) throw Error('External Auth request blocked')
      return fetch(req, { redirect: 'error' })
    } },
  })
}
async function requireGuest() {
  const { data, error } = await supabase.auth.getSession()
  if (error || data.session) throw Error('Existing or unavailable session')
}
export async function prepareGoogleOAuth(accepted: boolean): Promise<'preview'> {
  if (!oauthPreviewEnabled() || accepted !== true || busy) throw Error('OAuth not available')
  busy = true
  try {
    await requireGuest()
    clearOAuthTabStorage(window.sessionStorage)
    const client = makeClient()
    const { data, error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback, scopes: 'openid email profile', skipBrowserRedirect: true } })
    if (error || !data.url || typeof data.flowId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(data.flowId)) throw Error('OAuth initiation failed')
    const url = new URL(data.url)
    if (url.origin !== authOrigin || url.pathname !== '/auth/v1/authorize' || url.username || url.password || url.hash || url.searchParams.get('provider') !== 'google' || url.searchParams.get('redirect_to') !== callback || url.searchParams.get('code_challenge_method')?.toLowerCase() !== 's256' || !/^[A-Za-z0-9_-]{43}$/.test(url.searchParams.get('code_challenge') ?? '')) throw Error('Unexpected authorization request')
    // Never navigate, expose the generated URL or leave a usable pending intent in this preview.
    return 'preview'
  } finally {
    try { clearOAuthTabStorage(window.sessionStorage) } finally { busy = false }
  }
}
// Callback route denies all exchange in the current candidate. Keep parser and
// separate storage tested; real exchange and session handoff require review.
export function rejectUnapprovedOAuthCallback(raw: string): void {
  try {
    if (providerNavigationAllowed) throw Error('Provider gate must remain closed')
    if (oauthPreviewEnabled()) parseLocalOAuthCallback(raw)
  } finally {
    try { clearOAuthTabStorage(window.sessionStorage) } finally { window.history.replaceState(null, '', '/auth/callback') }
  }
}
