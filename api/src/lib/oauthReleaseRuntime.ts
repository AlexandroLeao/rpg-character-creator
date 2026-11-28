import { createReleaseSupabaseOAuthAdapter } from './oauthReleaseSupabase.js'
import { createOAuthCaptchaVerifier } from './oauthCaptcha.js'
import { createReleaseOAuthBroker } from './oauthReleaseBroker.js'
import { createReleaseOAuthHttpBoundary, startOAuthSweep, startOAuthHealthObserver, type OAuthHealth, type SweepSummary } from './oauthReleaseHttp.js'
import { exactHttpsOrigin, releaseSupabaseOrigin, RELEASE_TERMS_VERSION, PUBLIC_TERMS_VERSION, PUBLIC_WEB_ORIGIN, PUBLIC_BACKEND_ORIGIN, PUBLIC_SUPABASE_ORIGIN, type ReleaseTermsVersion } from './oauthReleaseProfile.js'
/** Shared implementation; only explicit environment-specific wrappers may construct it. */
type RuntimeConfig = {
  enabled: boolean; supabaseOrigin: string; webOrigin: string; backendOrigin: string; clientId: string;
  publishableKey: string; serviceKey: string; encryptionKey: string; captchaSecret: string; request?: typeof fetch
}
export function createOAuthReleaseReviewRuntime(o:RuntimeConfig & {reviewOnly:true}) {
  if(o.reviewOnly!==true)throw Error('OAuth review unavailable')
  return createRuntime(o,RELEASE_TERMS_VERSION,true)
}
export function createOAuthPublicRuntime(o:RuntimeConfig & {publicRelease:true;termsVersion:typeof PUBLIC_TERMS_VERSION;acceptNewStarts:boolean}) {
  if(o.publicRelease!==true||o.termsVersion!==PUBLIC_TERMS_VERSION||typeof o.acceptNewStarts!=='boolean'||o.webOrigin!==PUBLIC_WEB_ORIGIN||o.backendOrigin!==PUBLIC_BACKEND_ORIGIN||o.supabaseOrigin!==PUBLIC_SUPABASE_ORIGIN)throw Error('OAuth public configuration rejected')
  return createRuntime(o,PUBLIC_TERMS_VERSION,o.acceptNewStarts)
}
function createRuntime(o:RuntimeConfig,termsVersion:ReleaseTermsVersion,acceptNewStarts:boolean) {
  const web=exactHttpsOrigin(o.webOrigin), backend=exactHttpsOrigin(o.backendOrigin), supabase=releaseSupabaseOrigin(o.supabaseOrigin)
  if (o.enabled !== true || new Set([web.origin,backend.origin,supabase.origin]).size!==3 || !o.captchaSecret.trim() || !o.publishableKey || !o.serviceKey || o.publishableKey===o.serviceKey || /^[123]x0{10}/.test(o.captchaSecret)) throw Error('OAuth release review unavailable')
  const request=o.request??globalThis.fetch.bind(globalThis)
  const upstream:typeof fetch=async(input,init)=>{
    const req=new Request(input,init), u=new URL(req.url)
    if(u.origin!==supabase.origin&&u.href!=='https://oauth2.googleapis.com/revoke'&&u.href!=='https://challenges.cloudflare.com/turnstile/v0/siteverify') throw Error('OAuth upstream rejected')
    return request(req)
  }
  const {adapter,rpc,consumeBegin,consumeVerification,readHealth}=createReleaseSupabaseOAuthAdapter({...o,termsVersion,request:upstream})
  const captcha=createOAuthCaptchaVerifier({secret:o.captchaSecret,hostname:web.hostname},upstream)
  const broker=createReleaseOAuthBroker({adapter,rpc,captcha,consumeBegin,encryptionKey:o.encryptionKey,termsVersion,enabled:true})
  const handler=createReleaseOAuthHttpBoundary({origin:web.origin,broker,enabled:true,acceptNewStarts,hosted:{backendOrigin:backend.origin,consumeVerification}})
  return {handler,broker,startSweep:(onResult?:(result:SweepSummary)=>void)=>startOAuthSweep(broker,30000,8,onResult),startHealth:(report:(health:OAuthHealth)=>void)=>startOAuthHealthObserver(readHealth,report)}
}
