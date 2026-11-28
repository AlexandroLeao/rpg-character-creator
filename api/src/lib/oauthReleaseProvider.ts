import { randomUUID } from 'node:crypto'
import type { PersistentOAuthAdapter } from './oauthReleaseBroker.js'
type Obj = Record<string, unknown>
type Result = {data:unknown;error:unknown}
type Store = {getItem(k:string):string|null;setItem(k:string,v:string):void;removeItem(k:string):void}
type Client = {authorize():Promise<Result>;exchange(code:string,flowId:string):Promise<Result>;getUser(token:string):Promise<Result>;refresh?(token:string):Promise<Result>;signOut(token:string):Promise<{error:unknown}>}
type Options = {termsVersion?:ReleaseTermsVersion;supabaseOrigin:string;webOrigin:string;clientId:string;publishableKey:string;makeClient(storageKey:string,storage:Store):Client;record(userId:string,version:string,allowInsert:boolean):Promise<{userId:string;termsVersion:string;acceptedAt:string}>;revokeAdmission(userId:string,sessionId:string):Promise<boolean>;sessionAbsent?(userId:string,sessionId:string):Promise<boolean>;request?:typeof fetch}
const fail=()=>new Error('OAuth provider operation rejected')
const obj=(v:unknown):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v)
const str=(v:unknown,max=8192):v is string=>typeof v==='string'&&v.length>0&&v.length<=max
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)
import { exactHttpsOrigin, releaseSupabaseOrigin, RELEASE_PATH, RELEASE_TERMS_VERSION, PUBLIC_TERMS_VERSION, type ReleaseTermsVersion } from './oauthReleaseProfile.js'
const once=(u:URL,k:string,v?:string)=>{const a=u.searchParams.getAll(k);if(a.length!==1||!a[0]||(v!==undefined&&a[0]!==v))throw fail();return a[0]}
export function validateGoogleRedirect(status:number,raw:unknown,clientId:string,callback:string){
 if(![302,303,307,308].includes(status)||!str(raw,16384))throw fail()
 const u=new URL(raw);if(u.origin!=='https://accounts.google.com'||!['/o/oauth2/auth','/o/oauth2/v2/auth'].includes(u.pathname)||u.username||u.password||u.hash)throw fail()
 once(u,'client_id',clientId);once(u,'redirect_uri',callback);once(u,'response_type','code');once(u,'state');
 const scopes=new Set(once(u,'scope').trim().split(/\s+/)),allowed=['openid','email','profile','https://www.googleapis.com/auth/userinfo.email','https://www.googleapis.com/auth/userinfo.profile'];
 if([...scopes].some(s=>!allowed.includes(s))||!scopes.has('openid')||!(scopes.has('email')||scopes.has(allowed[3]))||!(scopes.has('profile')||scopes.has(allowed[4])))throw fail()
 if(u.searchParams.has('access_type'))once(u,'access_type','online')
 return raw
}
function state(storageKey:string,entries:unknown=[]){
 if(!/^af10-provider-[0-9a-f-]{36}$/.test(storageKey)||!Array.isArray(entries)||entries.length>12)throw fail()
 const m=new Map<string,string>();const scoped=(k:string)=>k===storageKey||k.startsWith(storageKey+'-')
 for(const e of entries){if(!Array.isArray(e)||e.length!==2||!str(e[0],256)||!scoped(e[0])||e[0]===storageKey||!str(e[1],4096)||m.has(e[0]))throw fail();m.set(e[0],e[1])}
 const storage:Store={getItem:k=>{if(!scoped(k))throw fail();return m.get(k)??null},setItem:(k,v)=>{if(!scoped(k)||!str(k,256)||!str(v,32768)||(!m.has(k)&&m.size>=12))throw fail();m.set(k,v)},removeItem:k=>{if(!scoped(k))throw fail();m.delete(k)}}
 return {storage,snapshot:()=>{const a=[...m];if(!a.length||a.some(([k,v])=>k===storageKey||v.length>4096))throw fail();return a},clear:()=>m.clear()}
}
function claims(token:string){if(!str(token)||token.split('.').length!==3)throw fail();const c:unknown=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));if(!obj(c)||!uuid(c.sub)||!uuid(c.session_id)||c.role!=='authenticated'||c.aud!=='authenticated'||!Array.isArray(c.amr)||!c.amr.some(x=>obj(x)&&x.method==='oauth'))throw fail();return {id:c.sub,sessionId:c.session_id}}
/** Review-only HTTPS adapter. SDK instance and storage are reconstructed for each operation.
 * Secrets and PKCE snapshots are server-only; caller encrypts handle before persistence. */
export function singleRefreshFetch(fetcher:typeof fetch):typeof fetch {
 let sent=false
 return async(input,init)=>{
  const req=new Request(input,init),u=new URL(req.url)
  if(u.pathname==='/auth/v1/token'&&u.searchParams.getAll('grant_type').includes('refresh_token')){
   if(sent)throw fail()
   sent=true
  }
  return fetcher(req)
 }
}
export function createReleaseOAuthProviderAdapter(o:Options):PersistentOAuthAdapter {
 const origin=releaseSupabaseOrigin(o.supabaseOrigin).origin,web=exactHttpsOrigin(o.webOrigin).origin,callback=web+RELEASE_PATH+'/callback',request=o.request??globalThis.fetch.bind(globalThis)
 if(!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(o.clientId)||!str(o.publishableKey))throw fail()
 const fresh=()=>{const storageKey='af10-provider-'+randomUUID(),s=state(storageKey);return {...s,storageKey,client:o.makeClient(storageKey,s.storage)}}
 const verify=async(token:string)=>{const x=fresh();try{const r=await x.client.getUser(token);if(r.error||!obj(r.data)||!obj(r.data.user))throw fail();const u=r.data.user,c=claims(token);if(u.id!==c.id||!str(u.email,320)||!u.email.includes('@')||!str(u.email_confirmed_at)||!Number.isFinite(Date.parse(u.email_confirmed_at))||!Array.isArray(u.identities)||!u.identities.some(i=>obj(i)&&i.provider==='google'))throw fail();return {...c,email:u.email,email_confirmed_at:u.email_confirmed_at,identities:[{provider:'google'}]}}finally{x.clear()}}
 return {
  async authorize(){const x=fresh();try{const r=await x.client.authorize();if(r.error||!obj(r.data)||!str(r.data.url,16384)||!str(r.data.flowId,256))throw fail();const u=new URL(r.data.url);if(u.origin!==origin||u.pathname!=='/auth/v1/authorize'||u.username||u.password||u.hash)throw fail();once(u,'provider','google');once(u,'redirect_to',callback);if(once(u,'code_challenge_method').toLowerCase()!=='s256'||!(/^[A-Za-z0-9_-]{43}$/.test(once(u,'code_challenge'))))throw fail();const resp=await request(u.href,{headers:{apikey:o.publishableKey},redirect:'manual',signal:AbortSignal.timeout(15000)});try{return {handle:{storageKey:x.storageKey,flowId:r.data.flowId,entries:x.snapshot()},location:validateGoogleRedirect(resp.status,resp.headers.get('location'),o.clientId,origin+'/auth/v1/callback')}}finally{await resp.body?.cancel().catch(()=>{})}}finally{x.clear()}},
  async exchange(h,code){if(!obj(h)||Object.keys(h).sort().join(',')!=='entries,flowId,storageKey'||!str(h.storageKey,256)||!str(h.flowId,256)||!str(code,512))throw fail();const s=state(h.storageKey,h.entries);try{const r=await o.makeClient(h.storageKey,s.storage).exchange(code,h.flowId);if(r.error||!obj(r.data)||!obj(r.data.session))throw fail();const t=r.data.session;if(!obj(t.user)||!uuid(t.user.id)||!str(t.access_token)||!str(t.refresh_token)||!str(t.provider_token)||typeof t.expires_at!=='number'||!Number.isFinite(t.expires_at)||(t.provider_refresh_token!==undefined&&t.provider_refresh_token!==null&&!str(t.provider_refresh_token)))throw fail();return {userId:t.user.id,access_token:t.access_token,refresh_token:t.refresh_token,provider_token:t.provider_token,...(str(t.provider_refresh_token)?{provider_refresh_token:t.provider_refresh_token}:{}),expires_at:t.expires_at}}finally{s.clear()}},
  verify,
  async revoke(s){try{const token=s.provider_refresh_token||s.provider_token;if(!str(token))return false;const r=await request('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token}),redirect:'error',signal:AbortSignal.timeout(15000)});await r.body?.cancel().catch(()=>{});return r.status===200}catch{return false}},
  record:async(id,v,allowInsert)=>{if(!uuid(id)||v!==(o.termsVersion??RELEASE_TERMS_VERSION)||![RELEASE_TERMS_VERSION,PUBLIC_TERMS_VERSION].some(version=>version===v))throw fail();if(typeof allowInsert!=='boolean')throw fail();return o.record(id,v,allowInsert)},
  async abandon(s,identity,persist){const x=fresh();try{
   const u=claims(s.access_token)
   // identity is a server-verified checkpoint from authenticated encrypted storage, never browser input.
   if(identity){if(!uuid(identity.id)||!uuid(identity.sessionId)||identity.id!==u.id||identity.sessionId!==u.sessionId)return false}
   else {const r=await x.client.getUser(s.access_token);if(r.error||!obj(r.data)||!obj(r.data.user)||r.data.user.id!==u.id)return false}
   if(await o.revokeAdmission(u.id,u.sessionId)!==true)return false
   // Absence is a server-only, exact session check, never inferred from a 401/403.
   const absent=async()=>identity!==undefined&&o.sessionAbsent!==undefined&&await o.sessionAbsent(u.id,u.sessionId)===true
   if(await absent())return true
   const exp:unknown=JSON.parse(Buffer.from(s.access_token.split('.')[1],'base64url').toString('utf8')).exp
   if(identity&&typeof exp==='number'&&Number.isFinite(exp)&&exp<=Date.now()/1000){
     // One controlled refresh only for an encrypted, previously verified abandoned session.
     // Store intent BEFORE refreshing: a timeout or lost response never authorizes replay.
     if(s.refreshAttempted||!persist||!x.client.refresh||!str(s.refresh_token))return false
     await persist({...s,refreshAttempted:true})
     const result=await x.client.refresh(s.refresh_token)
     if(result.error||!obj(result.data)||!obj(result.data.session))return await absent()
     const t=result.data.session
     if(!str(t.access_token)||!str(t.refresh_token))return false
     const checked=await verify(t.access_token)
     if(checked.id!==u.id||checked.sessionId!==u.sessionId)return false
     // Keep the rotated pair durable before logout; never deliver it to the browser.
     await persist({access_token:t.access_token,refresh_token:t.refresh_token,refreshAttempted:true})
     const logout=await x.client.signOut(t.access_token)
     return o.sessionAbsent?await absent():!logout.error
   }
   const logout=await x.client.signOut(s.access_token)
   return !logout.error||await absent()
  }catch{return false}finally{x.clear()}}
 }
}
