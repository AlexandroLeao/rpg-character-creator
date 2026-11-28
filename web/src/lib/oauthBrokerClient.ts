// AF-10 local-only client contract. Not imported by the approved V5 application.
const ORIGIN = 'http://127.0.0.1:5173'
const INTENT = 'adventure-files-af10-broker-intent-v1'
const VERSION = 'af10-lab-v1' // Fictional laboratory terms, never a production acknowledgement.
const TTL = 600000
const reject = () => new Error('OAuth transaction rejected')
const key = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s)
const token = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= 16384 && !/\s/.test(s)
const exact = (x: unknown, fields: string[]): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).sort().join(',') === fields.slice().sort().join(',')
type User = { id: string; email_confirmed_at?: string; identities?: { provider: string }[] }
type Session = { access_token: string; refresh_token: string; user: User; expires_at?: number; provider_token?: string | null; provider_refresh_token?: string | null }
type R<T> = { data: T; error: unknown }
type Auth = { getSession(): Promise<R<{session: Session | null}>>; getUser(jwt?: string): Promise<R<{user: User | null}>>; setSession(tokens: {access_token: string; refresh_token: string}): Promise<R<{session: Session | null; user: User | null}>>; signOut(options: {scope: 'local'}): Promise<{error: unknown}> }
type Options = { auth: Auth; dev: boolean; enabled: boolean; captchaConfigured: boolean; persistentLab?: boolean; origin: string; storage: Pick<Storage,'getItem'|'setItem'|'removeItem'>; request: typeof fetch; random: () => string; now?: () => number }
export function createBrokerClient(o: Options) {
 const now = o.now ?? Date.now
 let busy = false
 const gate = () => { if(o.dev !== true || o.enabled !== true || (o.persistentLab === true ? o.captchaConfigured !== true : o.captchaConfigured !== false) || o.origin !== ORIGIN) throw reject() }
 const guest = async () => { const r=await o.auth.getSession(); if(r.error||r.data.session) throw reject() }
 const verify = (u: User | null, id: string) => !!u && u.id===id && !!u.email_confirmed_at && !!u.identities?.some(i=>i.provider==='google')
 const read = () => { const raw=o.storage.getItem(INTENT); if(!raw) throw reject(); const i: unknown=JSON.parse(raw); if(!exact(i,['id','tab','deadline'])||!key(i.id)||!key(i.tab)||typeof i.deadline!=='number'||!Number.isFinite(i.deadline)||i.deadline<=now()||i.deadline>now()+TTL) throw reject(); return {id:i.id,tab:i.tab,deadline:i.deadline} }
 async function post(path: '/af10/begin'|'/af10/take', body: object): Promise<unknown> {
  const r=await o.request(ORIGIN+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(!r.ok || r.redirected || r.headers.get('content-type')?.split(';')[0]!=='application/json' || !r.headers.get('cache-control')?.toLowerCase().split(',').some(x=>x.trim()==='no-store')) throw reject()
  return r.json()
 }
 return {
  async begin(accepted: boolean, captchaToken?: string): Promise<string> {
   gate(); if(busy||accepted!==true||o.storage.getItem(INTENT)!==null||(o.persistentLab===true && (!token(captchaToken)||captchaToken.length>2048))||(o.persistentLab!==true && captchaToken!==undefined))throw reject();busy=true
   try{ await guest();const tab=o.random();if(!key(tab))throw reject();const deadline=now()+TTL;const result=await post('/af10/begin',{accepted:true,version:VERSION,tab,...(o.persistentLab===true?{captchaToken}: {})});if(!exact(result,['id','location'])||!key(result.id)||typeof result.location!=='string')throw reject();const url=new URL(result.location);if(url.origin!=='https://accounts.google.com'||url.pathname!=='/o/oauth2/v2/auth'&&url.pathname!=='/o/oauth2/auth'||url.username||url.password||url.hash||now()>=deadline)throw reject();await guest();o.storage.setItem(INTENT,JSON.stringify({id:result.id,tab,deadline}));return result.location
   }finally{busy=false}
  },
  async finish(raw: string): Promise<string> {
   gate();if(busy)throw reject();busy=true;let input:{access_token:string;refresh_token:string}|null=null;let installed:Session|null=null;let attempted=false
   try{
    const u=new URL(raw);if(u.href!==ORIGIN+'/af10/complete')throw reject();await guest();const i=read();o.storage.removeItem(INTENT);if(o.storage.getItem(INTENT)!==null)throw reject();
    const e=await post('/af10/take',{id:i.id,tab:i.tab});if(!exact(e,['access_token','refresh_token','receipt'])||!token(e.access_token)||!token(e.refresh_token)||!exact(e.receipt,['userId','termsVersion','acceptedAt','consentRecorded','providerRevoked']))throw reject();const r=e.receipt;if(typeof r.userId!=='string'||!r.userId||r.termsVersion!==VERSION||r.consentRecorded!==true||r.providerRevoked!==true||typeof r.acceptedAt!=='string'||!Number.isFinite(Date.parse(r.acceptedAt))||Date.parse(r.acceptedAt)>now()+30000||now()>=i.deadline)throw reject();
    const id=r.userId;input={access_token:e.access_token,refresh_token:e.refresh_token};const proof=await o.auth.getUser(input.access_token);if(proof.error||!verify(proof.data.user,id))throw reject();await guest();if(now()>=i.deadline)throw reject();
    attempted=true;const s=await o.auth.setSession(input);installed=s.data.session;if(s.error||!installed||s.data.user?.id!==id||installed.user.id!==id||installed.provider_token||installed.provider_refresh_token||!Number.isFinite(installed.expires_at)||installed.expires_at!<=now()/1000+30)throw reject();
    const final=await o.auth.getUser(installed.access_token);if(final.error||!verify(final.data.user,id))throw reject();const saved=await o.auth.getSession();if(saved.error||saved.data.session?.user.id!==id||saved.data.session.access_token!==installed.access_token||saved.data.session.provider_token||saved.data.session.provider_refresh_token)throw reject();return id
   }catch(error){
    if(attempted&&input){const current=await o.auth.getSession();if(current.error)throw Error('Session cleanup unverified');const s=current.data.session;if(s&&(s.access_token===input.access_token||s.refresh_token===input.refresh_token||s.access_token===installed?.access_token)){const removed=await o.auth.signOut({scope:'local'});const after=await o.auth.getSession();if(removed.error||after.error||after.data.session)throw Error('Session cleanup unverified')}}throw error
   }finally{busy=false}
  }
 }
}
