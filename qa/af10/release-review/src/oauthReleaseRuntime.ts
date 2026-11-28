import { createReleaseSupabaseOAuthAdapter } from './oauthReleaseSupabase.js'
import { createOAuthCaptchaVerifier } from './oauthCaptcha.js'
import { createReleaseOAuthBroker } from './oauthReleaseBroker.js'
import { createReleaseOAuthHttpBoundary, startOAuthSweep, startOAuthHealthObserver, type OAuthHealth, type SweepSummary } from './oauthReleaseHttp.js'
import { exactHttpsOrigin, releaseSupabaseOrigin, RELEASE_TERMS_VERSION } from './oauthReleaseProfile.js'
/** NOT mounted in server.ts. Explicit injection in tests/review only. */
export function createOAuthReleaseReviewRuntime(o: {
  enabled: boolean; reviewOnly: true; supabaseOrigin: string; webOrigin: string; backendOrigin: string; clientId: string;
  publishableKey: string; serviceKey: string; encryptionKey: string; captchaSecret: string; request?: typeof fetch
}) {
  const web=exactHttpsOrigin(o.webOrigin), backend=exactHttpsOrigin(o.backendOrigin), supabase=releaseSupabaseOrigin(o.supabaseOrigin)
  if (o.enabled !== true || o.reviewOnly !== true || new Set([web.origin,backend.origin,supabase.origin]).size!==3 || !o.captchaSecret.trim() || !o.publishableKey || !o.serviceKey || o.publishableKey===o.serviceKey || /^[123]x0{10}/.test(o.captchaSecret)) throw Error('OAuth release review unavailable')
  const request=o.request??globalThis.fetch.bind(globalThis)
  const upstream:typeof fetch=async(input,init)=>{
    const req=new Request(input,init), u=new URL(req.url)
    if(u.origin!==supabase.origin&&u.href!=='https://oauth2.googleapis.com/revoke'&&u.href!=='https://challenges.cloudflare.com/turnstile/v0/siteverify') throw Error('OAuth upstream rejected')
    return request(req)
  }
  const {adapter,rpc,consumeBegin,consumeVerification,readHealth}=createReleaseSupabaseOAuthAdapter({...o,request:upstream})
  const captcha=createOAuthCaptchaVerifier({secret:o.captchaSecret,hostname:web.hostname},upstream)
  const broker=createReleaseOAuthBroker({adapter,rpc,captcha,consumeBegin,encryptionKey:o.encryptionKey,termsVersion:RELEASE_TERMS_VERSION,enabled:true})
  const handler=createReleaseOAuthHttpBoundary({origin:web.origin,broker,enabled:true,hosted:{backendOrigin:backend.origin,consumeVerification}})
  return {handler,broker,startSweep:(onResult?:(result:SweepSummary)=>void)=>startOAuthSweep(broker,30000,8,onResult),startHealth:(report:(health:OAuthHealth)=>void)=>startOAuthHealthObserver(readHealth,report)}
}
