// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: { auth: {} } }))
import { clearOAuthTabStorage, createOAuthTabStorage, localOAuthAllowed, parseLocalOAuthCallback, prepareGoogleOAuth, rejectUnapprovedOAuthCallback } from './oauthLocal'
const app = 'http://127.0.0.1:5173'
const auth = 'http://127.0.0.1:54321'
describe('AF-10 local UI policy', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear(); history.replaceState(null,'','/') })
  it('is disabled by default and for production', () => {
    expect(localOAuthAllowed(true, undefined, app, auth, '')).toBe(false)
    expect(localOAuthAllowed(false, 'true', app, auth, '')).toBe(false)
  })
  it('allows only exact loopback development origins and no CAPTCHA override', () => {
    expect(localOAuthAllowed(true, 'true', app, auth, '')).toBe(true)
    for (const value of ['https://example.invalid', 'http://localhost:54321', auth+'/', auth+'@example.invalid']) expect(localOAuthAllowed(true,'true',app,value,'')).toBe(false)
    expect(localOAuthAllowed(true,'true','https://example.invalid',auth,'')).toBe(false)
    expect(localOAuthAllowed(true,'true',app,auth,'configured')).toBe(false)
  })
  it('requires an explicit opt-in and never invokes Auth while disabled', async () => {
    await expect(prepareGoogleOAuth(true)).rejects.toThrow('OAuth not available')
    await expect(prepareGoogleOAuth(false)).rejects.toThrow('OAuth not available')
  })
  it('parses only the expected callback and a single code', () => {
    expect(parseLocalOAuthCallback(app+'/auth/callback?code=abc_123')).toBe('abc_123')
    for (const path of ['/reset-password?code=x','/auth/callback?code=x&code=y','/auth/callback?code=x&next=y','/auth/callback?code=x#access_token=bad','/auth/callback?error=denied','/auth/callback?code=']) expect(() => parseLocalOAuthCallback(app+path)).toThrow()
    expect(() => parseLocalOAuthCallback('https://example.invalid/auth/callback?code=x')).toThrow()
  })
  it('isolates canonical and per-flow verifiers from the recovery storage', () => {
    localStorage.setItem('adventure-files-auth-code-verifier','recovery')
    const a=createOAuthTabStorage('instance-a',sessionStorage)
    a.setItem('instance-a-code-verifier','test')
    a.setItem('instance-a-flow-123-code-verifier','flow')
    expect(localStorage.getItem('adventure-files-auth-code-verifier')).toBe('recovery')
    expect(localStorage.length).toBe(1)
    const b=createOAuthTabStorage('instance-b',sessionStorage)
    expect(b.getItem('instance-b-flow-123-code-verifier')).toBe('flow')
    expect(() => a.setItem('instance-ab-code-verifier','bad')).toThrow()
  })
  it('clears only the OAuth namespace, preserving ordinary session and recovery', () => {
    sessionStorage.setItem('adventure-files-auth','session')
    localStorage.setItem('adventure-files-auth-code-verifier','recovery')
    createOAuthTabStorage('a',sessionStorage).setItem('a-code-verifier','test')
    clearOAuthTabStorage(sessionStorage)
    expect(sessionStorage.length).toBe(1)
    expect(sessionStorage.getItem('adventure-files-auth')).toBe('session')
    expect(localStorage.getItem('adventure-files-auth-code-verifier')).toBe('recovery')
  })
  it('scrubs unapproved callback URL without touching the normal session', () => {
    sessionStorage.setItem('adventure-files-auth','session')
    createOAuthTabStorage('a',sessionStorage).setItem('a-code-verifier','test')
    history.replaceState(null,'','/auth/callback?code=synthetic#token')
    rejectUnapprovedOAuthCallback(window.location.href)
    expect(window.location.pathname).toBe('/auth/callback')
    expect(window.location.search+window.location.hash).toBe('')
    expect(sessionStorage.getItem('adventure-files-auth')).toBe('session')
    expect(sessionStorage.length).toBe(1)
  })
})
