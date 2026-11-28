// Review-only HTTPS client; not imported by the application.
const REVIEW_VERSION = 'af10-terms-candidate-2026-11-28'
export const PUBLIC_TERMS_VERSION = 'af10-terms-v1'
export const PUBLIC_WEB_ORIGIN = 'https://adventure-files-staging.vercel.app'
export const PUBLIC_SUPABASE_ORIGIN = 'https://sehadzbpkqtycalemjrg.supabase.co'
const TTL = 600000
const reject = () => new Error('OAuth transaction rejected')
const key = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s)
const token = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= 16384 && !/\s/.test(s)
const exact = (x: unknown, fields: string[]): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).sort().join(',') === fields.slice().sort().join(',')
type User = { id: string; email_confirmed_at?: string; identities?: { provider: string }[] }
type Session = { access_token: string; refresh_token: string; user: User; expires_at?: number; provider_token?: string | null; provider_refresh_token?: string | null }
type R<T> = { data: T; error: unknown }
type Auth = { getSession(): Promise<R<{session: Session | null}>>; getUser(jwt?: string): Promise<R<{user: User | null}>>; setSession(tokens: {access_token: string; refresh_token: string}): Promise<R<{session: Session | null; user: User | null}>>; signOut(options: {scope: 'local'}): Promise<{error: unknown}> }
type Options = { auth: Auth; reviewOnly: boolean; publicTermsVersion?:typeof PUBLIC_TERMS_VERSION; enabled: boolean; captchaConfigured: boolean;  origin: string; storage: Pick<Storage,'getItem'|'setItem'|'removeItem'>; request: typeof fetch; random: () => string; now?: () => number }
/** Serialize review initiation across same-origin browser tabs. No fallback if the lock API is unavailable. */
export async function withReviewBeginLock<T>(locks: Pick<LockManager,'request'> | undefined, task:()=>Promise<T>):Promise<T> {
 if(!locks||typeof locks.request!=='function')throw reject()
 return locks.request('adventure-files-af10-review-begin',{mode:'exclusive',ifAvailable:true},async lock=>{
  if(!lock)throw reject()
  return task()
 })
}
export function createReleaseBrokerClient(o: Options) {
 const publicMode=o.reviewOnly===false&&o.publicTermsVersion===PUBLIC_TERMS_VERSION&&o.origin===PUBLIC_WEB_ORIGIN
 const VERSION=publicMode?PUBLIC_TERMS_VERSION:REVIEW_VERSION
 const INTENT=publicMode?'adventure-files-af10-public-intent-v1':'adventure-files-af10-release-review-intent-v1'
 const now = o.now ?? Date.now
 let busy = false
 const gate = () => { const u=new URL(o.origin); if((!publicMode&&o.reviewOnly!==true)||(o.reviewOnly===true&&o.origin===PUBLIC_WEB_ORIGIN)||o.enabled!==true||o.captchaConfigured!==true||u.origin!==o.origin||u.protocol!=='https:'||u.port||!u.hostname.includes('.')||/^[0-9.]+$/.test(u.hostname))throw reject() }
 const guest = async () => { const r=await o.auth.getSession(); if(r.error||r.data.session) throw reject() }
 const verify = (u: User | null, id: string) => !!u && u.id===id && !!u.email_confirmed_at && !!u.identities?.some(i=>i.provider==='google')
 const read = () => { const raw=o.storage.getItem(INTENT); if(!raw) throw reject(); const i: unknown=JSON.parse(raw); if(!exact(i,['id','tab','deadline'])||!key(i.id)||!key(i.tab)||typeof i.deadline!=='number'||!Number.isFinite(i.deadline)||i.deadline<=now()||i.deadline>now()+TTL) throw reject(); return {id:i.id,tab:i.tab,deadline:i.deadline} }
 // Clear expired local intent only; never attempt to reuse it or override an active intent.
 // The server transaction cookie and persistent reservation remain authoritative.
 const discardExpiredIntent = () => {
  const raw=o.storage.getItem(INTENT); if(raw===null)return
  let i:unknown
  try{i=JSON.parse(raw)}catch{ o.storage.removeItem(INTENT);throw reject() }
  if(!exact(i,['id','tab','deadline'])||!key(i.id)||!key(i.tab)||typeof i.deadline!=='number'||!Number.isFinite(i.deadline)||i.deadline>now()+TTL){o.storage.removeItem(INTENT);throw reject()}
  if(i.deadline<=now()){o.storage.removeItem(INTENT);if(o.storage.getItem(INTENT)!==null)throw reject()}
 }
 async function post(path: '/api/oauth/begin'|'/api/oauth/take'|'/api/oauth/ack', body: object): Promise<unknown> {
  const r=await o.request(o.origin+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(!r.ok || r.redirected || r.headers.get('content-type')?.split(';')[0]!=='application/json' || !r.headers.get('cache-control')?.toLowerCase().split(',').some(x=>x.trim()==='no-store')) throw reject()
  return r.json()
 }
 return {
  async begin(accepted: boolean, captchaToken?: string): Promise<string> {
   gate(); if(busy||typeof accepted!=='boolean'||(!token(captchaToken)||captchaToken.length>2048))throw reject();discardExpiredIntent();if(o.storage.getItem(INTENT)!==null)throw reject();busy=true
   try{ await guest();const tab=o.random();if(!key(tab))throw reject();const deadline=now()+TTL;const result=await post('/api/oauth/begin',{accepted,version:VERSION,tab,captchaToken});if(!exact(result,['id','location'])||!key(result.id)||typeof result.location!=='string')throw reject();const url=new URL(result.location);if(url.origin!=='https://accounts.google.com'||url.pathname!=='/o/oauth2/v2/auth'&&url.pathname!=='/o/oauth2/auth'||url.username||url.password||url.hash||now()>=deadline)throw reject();await guest();o.storage.setItem(INTENT,JSON.stringify({id:result.id,tab,deadline}));return result.location
   }finally{busy=false}
  },
  async finish(raw: string): Promise<string> {
   gate();if(busy)throw reject();discardExpiredIntent();busy=true;let input:{access_token:string;refresh_token:string}|null=null;let installed:Session|null=null;let attempted=false
   try{
    const u=new URL(raw);if(u.href!==o.origin+'/af10/complete')throw reject();await guest();const i=read();o.storage.removeItem(INTENT);if(o.storage.getItem(INTENT)!==null)throw reject();
    const e=await post('/api/oauth/take',{id:i.id,tab:i.tab});if(!exact(e,['access_token','refresh_token','receipt','delivery'])||!key(e.delivery)||!token(e.access_token)||!token(e.refresh_token)||!exact(e.receipt,['userId','termsVersion','acceptedAt','consentRecorded','providerRevoked']))throw reject();const r=e.receipt;if(typeof r.userId!=='string'||!r.userId||r.termsVersion!==VERSION||r.consentRecorded!==true||r.providerRevoked!==true||typeof r.acceptedAt!=='string'||!Number.isFinite(Date.parse(r.acceptedAt))||Date.parse(r.acceptedAt)>now()+30000||now()>=i.deadline)throw reject();
    const id=r.userId;input={access_token:e.access_token,refresh_token:e.refresh_token};const proof=await o.auth.getUser(input.access_token);if(proof.error||!verify(proof.data.user,id))throw reject();await guest();if(now()>=i.deadline)throw reject();
    attempted=true;const s=await o.auth.setSession(input);installed=s.data.session;if(s.error||!installed||s.data.user?.id!==id||installed.user.id!==id||installed.provider_token||installed.provider_refresh_token||!Number.isFinite(installed.expires_at)||installed.expires_at!<=now()/1000+30)throw reject();
    const final=await o.auth.getUser(installed.access_token);if(final.error||!verify(final.data.user,id))throw reject();const saved=await o.auth.getSession();if(saved.error||saved.data.session?.user.id!==id||saved.data.session.access_token!==installed.access_token||saved.data.session.provider_token||saved.data.session.provider_refresh_token)throw reject();if(now()>=i.deadline)throw reject();const ack=await post('/api/oauth/ack',{id:i.id,tab:i.tab,delivery:e.delivery});if(!exact(ack,['acknowledged'])||ack.acknowledged!==true)throw reject();return id
   }catch(error){
    if(attempted&&input){const current=await o.auth.getSession();if(current.error)throw Error('Session cleanup unverified');const s=current.data.session;if(s&&(s.access_token===input.access_token||s.refresh_token===input.refresh_token||s.access_token===installed?.access_token)){const removed=await o.auth.signOut({scope:'local'});const after=await o.auth.getSession();if(removed.error||after.error||after.data.session)throw Error('Session cleanup unverified')}}throw error
   }finally{busy=false}
  }
 }
}
