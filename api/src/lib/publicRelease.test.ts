import { describe,it,expect,vi } from 'vitest'
import type {IncomingMessage,ServerResponse} from 'node:http'
import {publicServerConfig,reviewServerConfig} from './reviewServerConfig.js'
import {PUBLIC_TERMS_VERSION,PUBLIC_WEB_ORIGIN,PUBLIC_BACKEND_ORIGIN,PUBLIC_SUPABASE_ORIGIN} from './oauthReleaseProfile.js'
import {createReleaseOAuthHttpBoundary} from './oauthReleaseHttp.js'
const env={AF10_PUBLIC_RELEASE:'true',AF10_PUBLIC_ACCEPT_NEW_STARTS:'false',AF10_PUBLIC_TERMS_VERSION:PUBLIC_TERMS_VERSION,AF10_PUBLIC_WEB_ORIGIN:PUBLIC_WEB_ORIGIN,AF10_PUBLIC_BACKEND_ORIGIN:PUBLIC_BACKEND_ORIGIN,AF10_PUBLIC_SUPABASE_ORIGIN:PUBLIC_SUPABASE_ORIGIN,SUPABASE_URL:PUBLIC_SUPABASE_ORIGIN,SUPABASE_PUBLISHABLE_KEY:'synthetic-public',SUPABASE_SECRET_KEY:'synthetic-secret',AF10_OAUTH_CAPTCHA_SECRET:'synthetic-captcha',AF10_FLOW_ENCRYPTION_KEY:'A'.repeat(43),AF10_GOOGLE_CLIENT_ID:'123-synthetic.apps.googleusercontent.com'}
describe('public AF10 release gates',()=>{
 it('requires explicit public version, original origins and pause mode',()=>{
  expect(publicServerConfig(env)).toMatchObject({publicRelease:true,termsVersion:PUBLIC_TERMS_VERSION,acceptNewStarts:false})
  expect(publicServerConfig({...env,AF10_PUBLIC_ACCEPT_NEW_STARTS:'true'}).acceptNewStarts).toBe(true)
  for(const change of [{AF10_PUBLIC_RELEASE:undefined},{AF10_PUBLIC_TERMS_VERSION:'af10-terms-candidate-2026-11-28'},{AF10_PUBLIC_WEB_ORIGIN:'https://review.example.com'},{SUPABASE_URL:'https://flbmeymqhnpcsfaqitcz.supabase.co'},{AF10_RELEASE_REVIEW_ONLY:'true'},{AF10_PUBLIC_ACCEPT_NEW_STARTS:undefined}])expect(()=>publicServerConfig({...env,...change})).toThrow()
 })
 it('does not permit review flags to target the public database',()=>{
  expect(()=>reviewServerConfig({...env,AF10_PUBLIC_RELEASE:undefined,AF10_RELEASE_REVIEW_ONLY:'true',AF10_REVIEW_WEB_ORIGIN:PUBLIC_WEB_ORIGIN,AF10_REVIEW_BACKEND_ORIGIN:PUBLIC_BACKEND_ORIGIN,AF10_REVIEW_SUPABASE_ORIGIN:PUBLIC_SUPABASE_ORIGIN})).toThrow()
 })
 it('pauses only new OAuth starts before verification or reservation',async()=>{
  const begin=vi.fn(),consumeVerification=vi.fn()
  const handler=createReleaseOAuthHttpBoundary({origin:PUBLIC_WEB_ORIGIN,enabled:true,acceptNewStarts:false,broker:{begin} as unknown as Parameters<typeof createReleaseOAuthHttpBoundary>[0]['broker'],hosted:{backendOrigin:PUBLIC_BACKEND_ORIGIN,consumeVerification}})
  const req={method:'POST',url:'/api/oauth/begin',headers:{host:new URL(PUBLIC_BACKEND_ORIGIN).host,origin:PUBLIC_WEB_ORIGIN}} as IncomingMessage
  const res={writeHead:vi.fn(),end:vi.fn(),headersSent:false,destroyed:false} as unknown as ServerResponse
  expect(await handler(req,res)).toBe(true)
  expect(res.writeHead).toHaveBeenCalledWith(503,expect.objectContaining({'Cache-Control':'no-store'}))
  expect(begin).not.toHaveBeenCalled()
  expect(consumeVerification).not.toHaveBeenCalled()
  const completion={...req,url:'/api/oauth/callback?code=synthetic'} as IncomingMessage
  expect(await handler(completion,res)).toBe(true)
  expect(res.writeHead).toHaveBeenLastCalledWith(400,expect.anything())
 })
})
