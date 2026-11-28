// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { brokerLabEnabled, startBrokerFlow } from './brokerRuntime'
const mocks = vi.hoisted(() => ({ getSession: vi.fn() }))
vi.mock('./supabase', () => ({ supabase: { auth: { getSession: mocks.getSession } } }))
const origin = 'http://127.0.0.1:5173'
let target: { location: { origin: string }; sessionStorage: Pick<Storage, 'getItem'|'setItem'|'removeItem'>; fetch: typeof fetch }
const calls = vi.fn()
beforeEach(() => {
  calls.mockClear()
  mocks.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null })
  const storage = new Map<string, string>()
  // A strict receiver surrogate reproduces the native Chromium invocation constraint.
  const strictFetch: typeof fetch = async function (this: unknown, input, init) {
    if (this !== target) throw new TypeError('Illegal invocation')
    calls(input, init)
    // No external request or navigation is performed.
    return new Response('{}', { status: 403, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
  }
  target = { location: { origin }, sessionStorage: { getItem: k => storage.get(k) ?? null, setItem: (k,v) => { storage.set(k,v) }, removeItem: k => { storage.delete(k) } }, fetch: strictFetch }
  vi.stubGlobal('window', target)
  vi.stubGlobal('fetch', strictFetch)
  vi.stubEnv('DEV', true)
  vi.stubEnv('VITE_AF10_BROKER_LAB', 'true')
  vi.stubEnv('VITE_AF10_GOOGLE_OAUTH', 'true')
  vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '')
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
it('actual runtime binds fetch to window before broker HTTP request', async () => {
  expect(brokerLabEnabled()).toBe(true)
  await expect(startBrokerFlow(true)).rejects.toThrow('OAuth transaction rejected')
  expect(calls).toHaveBeenCalledOnce()
  expect(calls.mock.calls[0][0]).toBe(origin + '/af10/begin')
  expect(calls.mock.calls[0][1]).toMatchObject({ method: 'POST', credentials: 'same-origin', redirect: 'error' })
})
it('configured CAPTCHA still blocks runtime before auth or HTTP', async () => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'synthetic-configured')
  expect(brokerLabEnabled()).toBe(false)
  await expect(startBrokerFlow(true)).rejects.toThrow('Lab unavailable')
  expect(calls).not.toHaveBeenCalled()
  expect(mocks.getSession).not.toHaveBeenCalled()
})
it('persistent lab requires its own CAPTCHA key and token, forwards token only in POST', async () => {
  vi.stubEnv('VITE_AF10_PERSISTENT_LAB','true')
  vi.stubEnv('VITE_AF10_OAUTH_CAPTCHA_SITE_KEY','')
  expect(brokerLabEnabled()).toBe(false)
  vi.stubEnv('VITE_AF10_OAUTH_CAPTCHA_SITE_KEY','synthetic-site')
  expect(brokerLabEnabled()).toBe(true)
  await expect(startBrokerFlow(true)).rejects.toThrow('OAuth transaction rejected')
  expect(calls).not.toHaveBeenCalled()
  await expect(startBrokerFlow(true,'synthetic-token')).rejects.toThrow('OAuth transaction rejected')
  expect(calls).toHaveBeenCalledOnce()
  expect(JSON.parse(calls.mock.calls[0][1].body)).toMatchObject({captchaToken:'synthetic-token',accepted:true,version:'af10-lab-v1'})
})
