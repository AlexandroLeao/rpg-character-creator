import { randomUUID } from 'node:crypto'
import type { PersistentOAuthAdapter } from './oauthPersistentBroker.js'
type Obj = Record<string, unknown>
type Result = {data:unknown;error:unknown}
type Store = {getItem(k:string):string|null;setItem(k:string,v:string):void;removeItem(k:string):void}
type Client = {authorize():Promise<Result>;exchange(code:string,flowId:string):Promise<Result>;getUser(token:string):Promise<Result>;signOut(token:string):Promise<{error:unknown}>}
type Options = {supabaseOrigin:string;webOrigin:string;clientId:string;publishableKey:string;expectedEmail:string;makeClient(storageKey:string,storage:Store):Client;record(userId:string,version:string):Promise<{userId:string;termsVersion:string;acceptedAt:string}>;revokeAdmission(userId:string,sessionId:string):Promise<boolean>;request?:typeof fetch}
const fail=()=>new Error('OAuth provider operation rejected')
const obj=(v:unknown):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v)
const str=(v:unknown,max=8192):v is string=>typeof v==='string'&&v.length>0&&v.length<=max
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)
const labOrigin=(v:string)=>{const u=new URL(v);if(u.origin!==v||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port)throw fail();return u.origin}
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
/** Lab-only adapter. SDK instance and storage are reconstructed for each operation.
 * Secrets and PKCE snapshots are server-only; caller encrypts handle before persistence. */
export function createOAuthProviderAdapter(o:Options):PersistentOAuthAdapter {
 const origin=labOrigin(o.supabaseOrigin),web=labOrigin(o.webOrigin),callback=web+'/af10/callback',request=o.request??globalThis.fetch.bind(globalThis)
 if(!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(o.clientId)||!str(o.publishableKey)||!str(o.expectedEmail,320))throw fail()
 const fresh=()=>{const storageKey='af10-provider-'+randomUUID(),s=state(storageKey);return {...s,storageKey,client:o.makeClient(storageKey,s.storage)}}
 const verify=async(token:string)=>{const x=fresh();try{const r=await x.client.getUser(token);if(r.error||!obj(r.data)||!obj(r.data.user))throw fail();const u=r.data.user,c=claims(token);if(u.id!==c.id||typeof u.email!=='string'||u.email.toLowerCase()!==o.expectedEmail.toLowerCase()||!str(u.email_confirmed_at)||!Number.isFinite(Date.parse(u.email_confirmed_at))||!Array.isArray(u.identities)||!u.identities.some(i=>obj(i)&&i.provider==='google'))throw fail();return {...c,email:u.email,email_confirmed_at:u.email_confirmed_at,identities:[{provider:'google'}]}}finally{x.clear()}}
 return {
  async authorize(){const x=fresh();try{const r=await x.client.authorize();if(r.error||!obj(r.data)||!str(r.data.url,16384)||!str(r.data.flowId,256))throw fail();const u=new URL(r.data.url);if(u.origin!==origin||u.pathname!=='/auth/v1/authorize'||u.username||u.password||u.hash)throw fail();once(u,'provider','google');once(u,'redirect_to',callback);if(once(u,'code_challenge_method').toLowerCase()!=='s256'||!(/^[A-Za-z0-9_-]{43}$/.test(once(u,'code_challenge'))))throw fail();const resp=await request(u.href,{headers:{apikey:o.publishableKey},redirect:'manual',signal:AbortSignal.timeout(15000)});try{return {handle:{storageKey:x.storageKey,flowId:r.data.flowId,entries:x.snapshot()},location:validateGoogleRedirect(resp.status,resp.headers.get('location'),o.clientId,origin+'/auth/v1/callback')}}finally{await resp.body?.cancel().catch(()=>{})}}finally{x.clear()}},
  async exchange(h,code){if(!obj(h)||Object.keys(h).sort().join(',')!=='entries,flowId,storageKey'||!str(h.storageKey,256)||!str(h.flowId,256)||!str(code,512))throw fail();const s=state(h.storageKey,h.entries);try{const r=await o.makeClient(h.storageKey,s.storage).exchange(code,h.flowId);if(r.error||!obj(r.data)||!obj(r.data.session))throw fail();const t=r.data.session;if(!obj(t.user)||!uuid(t.user.id)||!str(t.access_token)||!str(t.refresh_token)||!str(t.provider_token)||typeof t.expires_at!=='number'||!Number.isFinite(t.expires_at)||(t.provider_refresh_token!==undefined&&t.provider_refresh_token!==null&&!str(t.provider_refresh_token)))throw fail();return {userId:t.user.id,access_token:t.access_token,refresh_token:t.refresh_token,provider_token:t.provider_token,...(str(t.provider_refresh_token)?{provider_refresh_token:t.provider_refresh_token}:{}),expires_at:t.expires_at}}finally{s.clear()}},
  verify,
  async revoke(s){try{const token=s.provider_refresh_token||s.provider_token;if(!str(token))return false;const r=await request('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token}),redirect:'error',signal:AbortSignal.timeout(15000)});await r.body?.cancel().catch(()=>{});return r.status===200}catch{return false}},
  record:async(id,v)=>{if(!uuid(id)||v!=='af10-lab-v1')throw fail();return o.record(id,v)},
  async abandon(s){const x=fresh();try{const r=await x.client.getUser(s.access_token),u=claims(s.access_token);if(r.error||!obj(r.data)||!obj(r.data.user)||r.data.user.id!==u.id)return false;if(await o.revokeAdmission(u.id,u.sessionId)!==true)return false;return !(await x.client.signOut(s.access_token)).error}catch{return false}finally{x.clear()}}
 }
}
