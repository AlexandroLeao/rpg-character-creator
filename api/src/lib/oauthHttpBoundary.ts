import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { createPersistentOAuthBroker } from './oauthPersistentBroker.js'
type Broker = ReturnType<typeof createPersistentOAuthBroker>
const COOKIE = 'af10_lab_tx'
const paths = ['/af10/begin', '/af10/callback', '/af10/take']
const validKey = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)
const fail = () => new Error('OAuth request rejected')
const exact = (x: unknown, fields: string[]): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).sort().join(',') === fields.slice().sort().join(',')
function cookie(req: IncomingMessage) {
  const values = (req.headers.cookie ?? '').split(';').map(x => x.trim()).filter(x => x.startsWith(COOKIE+'='))
  if (values.length === 0) return null
  if (values.length !== 1) throw fail()
  const parts = values[0].slice(COOKIE.length+1).split('.')
  if (parts.length !== 2 || !validKey(parts[0]) || !validKey(parts[1])) throw fail()
  return {id:parts[0],browser:parts[1]}
}
function response(res:ServerResponse, status:number, body:unknown, extra:Record<string,string>={}) {
  res.writeHead(status,{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'Content-Type':'application/json; charset=utf-8',...extra})
  res.end(status===303?undefined:JSON.stringify(body))
}
async function body(req:IncomingMessage):Promise<unknown> {
  if (req.headers['content-type'] !== 'application/json' || req.headers['content-encoding'] !== undefined) throw fail()
  const n = req.headers['content-length']; if (typeof n !== 'string' || !/^\d{1,4}$/.test(n) || Number(n)>4096 || req.headers['transfer-encoding']!==undefined) throw fail()
  let size=0; const chunks:Buffer[]=[]
  for await(const c of req){const b=Buffer.isBuffer(c)?c:Buffer.from(c);size+=b.length;if(size>4096)throw fail();chunks.push(b)}
  if (size!==Number(n)) throw fail()
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
/** Explicit opt-in loopback HTTP boundary. Never trust proxy headers. All
 * requests receive generic failures; provider credentials never reach cookies or URLs.
 * Begin budget is process-local defense in depth; a shared production limit is pending. */
export function createOAuthHttpBoundary(o:{origin:string;broker:Broker;enabled:boolean;beginPerMinute?:number;maxInFlight?:number;now?:()=>number}) {
  const u=new URL(o.origin)
  if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.origin!==o.origin)throw fail()
  const limit=o.beginPerMinute??20, concurrent=o.maxInFlight??8, now=o.now??Date.now
  if(!Number.isInteger(limit)||limit<1||limit>120||!Number.isInteger(concurrent)||concurrent<1||concurrent>32)throw fail()
  let windowStart=now(),count=0,beginActive=0,finishActive=0
  const cookieHeader=(value:string,age:number)=>`${COOKIE}=${value}; Path=/af10; HttpOnly; SameSite=Lax; Max-Age=${age}`
  return async(req:IncomingMessage,res:ServerResponse):Promise<boolean>=>{
    const raw=req.url??'', path=raw.split('?')[0]
    if(!paths.includes(path))return false
    let acquired:'begin'|'finish'|null=null
    try {
      if(!o.enabled){response(res,404,{error:'Route not found'});return true}
      if(req.headers.host!==u.host || raw.length>4096 || raw.includes('\\') || raw.includes('#'))throw fail()
      const parsed=new URL(raw,o.origin);if(parsed.origin!==o.origin||parsed.pathname!==path)throw fail()
      const current=cookie(req)
      if(req.method==='POST'&&(path==='/af10/begin'||path==='/af10/take')&&raw===path){
        if(req.headers.origin!==o.origin)throw fail()
        if(req.headers['sec-fetch-site']!==undefined&&req.headers['sec-fetch-site']!=='same-origin')throw fail()
        if(path==='/af10/begin'){
          if(current)throw fail()
          const t=now();if(t<windowStart||t-windowStart>=60000){windowStart=t;count=0}
          if(count>=limit||beginActive>=concurrent){response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'60'});return true}
          count++;beginActive++;acquired='begin'
          const d=await body(req)
          if(!exact(d,['accepted','version','tab','captchaToken'])||d.accepted!==true||!validKey(d.tab)||typeof d.version!=='string'||typeof d.captchaToken!=='string'||d.captchaToken.length<1||d.captchaToken.length>2048||/\s/.test(d.captchaToken))throw fail()
          const browser=randomBytes(32).toString('base64url'),r=await o.broker.begin({...d,accepted:d.accepted,version:d.version,tab:d.tab,captchaToken:d.captchaToken,browser})
          if(!validKey(r.id))throw fail()
          response(res,200,{id:r.id,location:r.location},{'Set-Cookie':cookieHeader(r.id+'.'+browser,600)})
        }else{
          if(!current)throw fail()
          if(finishActive>=concurrent){response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'1'});return true}
          finishActive++;acquired='finish'
          const d=await body(req);if(!exact(d,['id','tab'])||d.id!==current.id||!validKey(d.tab))throw fail()
          const r=await o.broker.take({id:current.id,tab:d.tab,browser:current.browser})
          response(res,200,r,{'Set-Cookie':cookieHeader('',0)})
        }
      }else if(req.method==='GET'&&path==='/af10/callback'&&current&&parsed.searchParams.getAll('code').length===1&&[...parsed.searchParams.keys()].length===1){
        const code=parsed.searchParams.get('code');if(!code||! /^[A-Za-z0-9_-]{1,512}$/.test(code))throw fail()
        if(finishActive>=concurrent){response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'1'});return true}
        finishActive++;acquired='finish'
        await o.broker.complete({...current,code})
        response(res,303,null,{Location:'/af10/complete'})
      }else throw fail()
    }catch{if(!res.headersSent&&!res.destroyed)response(res,400,{error:'OAuth request rejected'});else if(!res.writableEnded)res.end()}
    finally{if(acquired==='begin')beginActive--;else if(acquired==='finish')finishActive--}
    return true
  }
}
/** Each tick is bounded and never overlaps another tick on this process.
 * Actual row ownership and retry leases are enforced by PostgreSQL. */
export function createOAuthSweeper(broker:Pick<Broker,'sweepOne'>,batch=8) {
  if(!Number.isInteger(batch)||batch<1||batch>32)throw fail()
  let active:Promise<{cleaned:number;quarantined:number;errors:number}>|null=null, stopped=false
  const tick=()=>{
    if(stopped)return Promise.resolve({cleaned:0,quarantined:0,errors:0})
    if(active)return active
    active=(async()=>{const result={cleaned:0,quarantined:0,errors:0};for(let i=0;i<batch&&!stopped;i++){try{const s=await broker.sweepOne();if(s==='empty')break;result[s]++}catch{result.errors++;break}}return result})().finally(()=>{active=null})
    return active
  }
  return {tick,async stop(){stopped=true;await active}}
}
export function startOAuthSweep(broker:Pick<Broker,'sweepOne'>,intervalMs=30000,batch=8) {
  if(!Number.isInteger(intervalMs)||intervalMs<1000||intervalMs>300000)throw fail()
  const sweep=createOAuthSweeper(broker,batch)
  const timer=setInterval(()=>{void sweep.tick()},intervalMs);timer.unref()
  return {async stop(){clearInterval(timer);await sweep.stop()}}
}
