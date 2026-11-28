/// <reference types="node" />
// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://127.0.0.1:5173/"}
import { webcrypto } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const mocks=vi.hoisted(()=>({getSession:vi.fn()}))
vi.mock('./supabase',()=>({supabase:{auth:{getSession:mocks.getSession}}}))
import { oauthPreviewEnabled, prepareGoogleOAuth } from './oauthLocal'
beforeEach(()=>{
 sessionStorage.clear();localStorage.clear();vi.resetAllMocks()
 vi.stubEnv('VITE_AF10_GOOGLE_OAUTH','true')
 vi.stubEnv('VITE_SUPABASE_URL','http://127.0.0.1:54321')
 vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY','synthetic-not-a-key')
 vi.stubEnv('VITE_TURNSTILE_SITE_KEY','')
 vi.stubGlobal('crypto',webcrypto)
 vi.stubGlobal('BroadcastChannel',undefined)
 mocks.getSession.mockResolvedValue({data:{session:null},error:null})
})
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();sessionStorage.clear();localStorage.clear()})
it('prepares with the installed SDK without fetching, navigating or changing recovery storage',async()=>{
 const fetchSpy=vi.fn(()=>{throw Error('Network not permitted')})
 vi.stubGlobal('fetch',fetchSpy)
 localStorage.setItem('adventure-files-auth-code-verifier','existing-recovery')
 expect(oauthPreviewEnabled()).toBe(true)
 await expect(prepareGoogleOAuth(true)).resolves.toBe('preview')
 expect(fetchSpy).not.toHaveBeenCalled()
 expect(window.location.pathname).toBe('/')
 expect(sessionStorage.length).toBe(0)
 expect(localStorage.getItem('adventure-files-auth-code-verifier')).toBe('existing-recovery')
})
it('blocks an existing application session before starting OAuth',async()=>{
 mocks.getSession.mockResolvedValue({data:{session:{user:{id:'existing'}}},error:null})
 sessionStorage.setItem('adventure-files-auth','existing-session')
 await expect(prepareGoogleOAuth(true)).rejects.toThrow('Existing or unavailable session')
 expect(sessionStorage.getItem('adventure-files-auth')).toBe('existing-session')
})
