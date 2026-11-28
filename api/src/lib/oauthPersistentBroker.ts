import { createHash, randomBytes } from 'node:crypto'
import { createOAuthFlowCipher } from './oauthFlowCipher.js'
import type { OAuthCaptchaResult } from './oauthCaptcha.js'

type Obj = Record<string, unknown>
type RPC = (name: string, args: Obj) => Promise<unknown>
type Session = { access_token: string; refresh_token: string; provider_token: string; provider_refresh_token?: string; expires_at: number; userId: string }
type Identity = { id: string; sessionId: string; email: string; email_confirmed_at: string; identities: { provider: string }[] }
type Receipt = { userId: string; termsVersion: string; acceptedAt: string }
export type PersistentOAuthAdapter = {
  authorize(): Promise<{ handle: Obj; location: string }>
  exchange(handle: Obj, code: string): Promise<Session>
  verify(accessToken: string): Promise<Identity>
  revoke(session: Session): Promise<boolean>
  record(userId: string, version: string): Promise<Receipt>
  // Must revoke the admission, if any, and invalidate the exact session, not all sessions.
  abandon(session: Pick<Session,'access_token'|'refresh_token'>): Promise<boolean>
}
const fail = () => new Error('OAuth transaction rejected')
const random = () => randomBytes(32).toString('base64url')
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const key = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s)
const obj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const uuid = (v: unknown): v is string => typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)
const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 8192
function session(v: unknown): Session {
  if (!obj(v) || !str(v.access_token) || !str(v.refresh_token) || !str(v.provider_token) || !str(v.userId) || typeof v.expires_at !== 'number' || !Number.isFinite(v.expires_at) || (v.provider_refresh_token !== undefined && !str(v.provider_refresh_token))) throw fail()
  return { access_token:v.access_token, refresh_token:v.refresh_token, provider_token:v.provider_token, ...(v.provider_refresh_token ? {provider_refresh_token:v.provider_refresh_token}:{}), expires_at:v.expires_at, userId:v.userId }
}
function receipt(v: unknown, user: string, version: string): Receipt {
  if (!obj(v) || v.userId !== user || v.termsVersion !== version || !str(v.acceptedAt) || !Number.isFinite(Date.parse(v.acceptedAt))) throw fail()
  return {userId:user,termsVersion:version,acceptedAt:v.acceptedAt}
}
/** Inert candidate, lab schema only. The provider adapter must validate the exact
 * authorize redirect, verified identity and session binding. No routes are mounted. */
export function createPersistentOAuthBroker(o: {rpc:RPC; encryptionKey:string; adapter:PersistentOAuthAdapter; captcha:(token:unknown)=>Promise<OAuthCaptchaResult>; termsVersion:'af10-lab-v1'; expectedEmail:string; enabled:boolean; now?:()=>number}) {
  if(o.termsVersion!=='af10-lab-v1'||!str(o.expectedEmail)) throw fail()
  const cipher=createOAuthFlowCipher(o.encryptionKey), now=o.now??Date.now, rpc=(name:string,args:Obj)=>o.rpc('af10_lab_flow_'+name,args)
  const required=async(name:string,args:Obj)=>{if(await rpc(name,args)!==true)throw fail()}
  const checkpoint=(id:string,lease:string,value:Obj)=>required('checkpoint',{p_id:id,p_lease:lease,p_payload:cipher.seal(id,value)})
  return {
    async begin(input: {accepted:unknown;version:unknown;browser:unknown;tab:unknown;captchaToken:unknown}) {
      if(o.enabled!==true||input.accepted!==true||input.version!==o.termsVersion||!key(input.browser)||!key(input.tab))throw fail()
      if(await o.captcha(input.captchaToken)!=='verified')throw fail()
      const id=random(), browser=hash(input.browser), initial=cipher.seal(id,{kind:'reserved'})
      await required('reserve',{p_id:id,p_browser:browser,p_tab:hash(input.tab),p_payload:initial})
      // No URL is exposed before the encrypted PKCE state is durably recorded.
      const a=await o.adapter.authorize()
      if(!obj(a.handle)||!str(a.location))throw fail()
      const location=new URL(a.location)
      if(location.origin!=='https://accounts.google.com'||!['/o/oauth2/auth','/o/oauth2/v2/auth'].includes(location.pathname)||location.username||location.password||location.hash)throw fail()
      await required('prepare',{p_id:id,p_browser:browser,p_previous:initial,p_payload:cipher.seal(id,{kind:'prepared',handle:a.handle})})
      return {id,location:a.location}
    },
    async complete(input:{id:unknown;browser:unknown;code:unknown}) {
      if(o.enabled!==true||!key(input.id)||!key(input.browser)||typeof input.code!=='string'||! /^[A-Za-z0-9_-]{1,512}$/.test(input.code))throw fail()
      const id=input.id,lease=random(), raw=await rpc('claim',{p_id:id,p_browser:hash(input.browser),p_lease:lease})
      if(typeof raw!=='string')throw fail()
      const p=cipher.open(id,raw);if(p.kind!=='prepared'||!obj(p.handle))throw fail()
      const s=session(await o.adapter.exchange(p.handle,input.code))
      // On a known exchange, checkpoint before any other external side effect.
      try {await checkpoint(id,lease,{kind:'session',session:s,revoked:false})}
      catch { // Can't prove a checkpoint was stored; try both compensating actions.
        await Promise.allSettled([o.adapter.revoke(s),o.adapter.abandon(s)]);throw fail()
      }
      if(s.expires_at<=now()/1000+30)throw fail()
      const u=await o.adapter.verify(s.access_token)
      if(!uuid(u.id)||!uuid(u.sessionId)||u.id!==s.userId||u.email?.toLowerCase()!==o.expectedEmail.toLowerCase()||!u.email_confirmed_at||!u.identities?.some(i=>i.provider==='google'))throw fail()
      if(await o.adapter.revoke(s)!==true)throw fail()
      await checkpoint(id,lease,{kind:'session',session:s,revoked:true})
      const r=receipt(await o.adapter.record(u.id,o.termsVersion),u.id,o.termsVersion)
      if(s.expires_at<=now()/1000+30)throw fail()
      await required('finalize',{p_id:id,p_lease:lease,p_user_id:u.id,p_session_id:u.sessionId,p_token_expires_at:Math.floor(s.expires_at),p_payload:cipher.seal(id,{kind:'ready',access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at,receipt:{...r,consentRecorded:true,providerRevoked:true}})})
      return {ready:true}
    },
    async take(input:{id:unknown;browser:unknown;tab:unknown}) {
      if(o.enabled!==true||!key(input.id)||!key(input.browser)||!key(input.tab))throw fail()
      const raw=await rpc('take',{p_id:input.id,p_browser:hash(input.browser),p_tab:hash(input.tab)})
      if(typeof raw!=='string')throw fail()
      const p=cipher.open(input.id,raw)
      if(p.kind!=='ready'||!str(p.access_token)||!str(p.refresh_token)||typeof p.expires_at!=='number'||!obj(p.receipt)||!str(p.receipt.userId)||p.receipt.consentRecorded!==true||p.receipt.providerRevoked!==true)throw fail()
      const r=receipt(p.receipt,p.receipt.userId,o.termsVersion)
      if(p.expires_at<=now()/1000+30){await o.adapter.abandon({access_token:p.access_token,refresh_token:p.refresh_token});throw fail()}
      return {access_token:p.access_token,refresh_token:p.refresh_token,receipt:{...r,consentRecorded:true,providerRevoked:true}}
    },
    async sweepOne():Promise<'empty'|'cleaned'|'quarantined'> {
      const lease=random(),r=await rpc('cleanup_claim',{p_lease:lease})
      if(r===null)return 'empty'
      if(!obj(r)||!key(r.id)||(typeof r.payload!=='string'||r.payload.length>24000))throw fail()
      const p=cipher.open(r.id,r.payload)
      if(p.kind==='session'){
        const s=session(p.session)
        const [revoke,abandon]=await Promise.allSettled([p.revoked===true?Promise.resolve(true):o.adapter.revoke(s),o.adapter.abandon(s)])
        const revoked=revoke.status==='fulfilled'&&revoke.value===true
        const abandoned=abandon.status==='fulfilled'&&abandon.value===true
        if(!revoked||!abandoned)return 'quarantined'
      }else if(p.kind==='ready'){
        if(!str(p.access_token)||!str(p.refresh_token)||await o.adapter.abandon({access_token:p.access_token,refresh_token:p.refresh_token})!==true)return 'quarantined'
      }else if(r.from!=='pending'||!['reserved','prepared'].includes(String(p.kind)))return 'quarantined' // unknown exchange; never retry code
      await required('cleanup_done',{p_id:r.id,p_lease:lease});return 'cleaned'
    }
  }
}
