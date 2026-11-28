import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { OAuthBeginBudgetExceeded, OAuthExistingReceiptRequired, type createReleaseOAuthBroker } from './oauthReleaseBroker.js'
type Broker = ReturnType<typeof createReleaseOAuthBroker>
const HOSTED_COOKIE = '__Host-af10_release_tx'
const paths = ['/api/oauth/begin', '/api/oauth/callback', '/api/oauth/take', '/api/oauth/ack']
const validKey = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)
const fail = () => new Error('OAuth request rejected')
const exact = (x: unknown, fields: string[]): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).sort().join(',') === fields.slice().sort().join(',')
function cookie(req: IncomingMessage, COOKIE: string) {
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
/** Explicit opt-in HTTP boundary. Hosted profile is an unactivated candidate.
 * Never trust proxy headers. All
 * requests receive generic failures; provider credentials never reach cookies or URLs.
 * Verification budget is separate from the post-CAPTCHA authorization budget. */
export function createReleaseOAuthHttpBoundary(o:{origin:string;broker:Broker;enabled:boolean;acceptNewStarts?:boolean;beginPerMinute?:number;maxInFlight?:number;now?:()=>number;hosted?:{backendOrigin:string;consumeVerification:()=>Promise<boolean>}}) {
  const u=new URL(o.origin)
  const hosted=o.hosted
  const validHttps=(x:URL,raw:string)=>x.protocol==='https:'&&x.origin===raw&&x.hostname.includes('.')&&!x.port&&!/^[0-9.]+$/.test(x.hostname)
  let requestHost=u.host
  if(hosted){
    const backend=new URL(hosted.backendOrigin)
    if(!validHttps(u,o.origin)||!validHttps(backend,hosted.backendOrigin)||typeof hosted.consumeVerification!=='function'||backend.origin===u.origin)throw fail()
    requestHost=backend.host
  }else if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.origin!==o.origin)throw fail()
  if(!hosted)throw fail()
  const cookieName=HOSTED_COOKIE
  const limit=o.beginPerMinute??80, concurrent=o.maxInFlight??8, now=o.now??Date.now
  if(!Number.isInteger(limit)||limit<1||limit>120||!Number.isInteger(concurrent)||concurrent<1||concurrent>32)throw fail()
  let windowStart=now(),count=0,beginActive=0,finishActive=0
  const cookieHeader=(value:string,age:number)=>`${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}; Secure`
  return async(req:IncomingMessage,res:ServerResponse):Promise<boolean>=>{
    const raw=req.url??'', path=raw.split('?')[0]
    if(!paths.includes(path))return false
    let acquired:'begin'|'finish'|null=null
    try {
      if(!o.enabled){response(res,404,{error:'Route not found'});return true}
      if(req.headers.host!==requestHost || raw.length>4096 || raw.includes('\\') || raw.includes('#'))throw fail()
      const parsed=new URL(raw,o.origin);if(parsed.origin!==o.origin||parsed.pathname!==path)throw fail()
      const current=cookie(req,cookieName)
      if(req.method==='POST'&&(path==='/api/oauth/begin'||path==='/api/oauth/take'||path==='/api/oauth/ack')&&raw===path){
        if(req.headers.origin!==o.origin)throw fail()
        if(req.headers['sec-fetch-site']!==undefined&&req.headers['sec-fetch-site']!=='same-origin')throw fail()
        if(path==='/api/oauth/begin'){
          if(o.acceptNewStarts===false){response(res,503,{error:'OAuth temporarily unavailable'},{'Retry-After':'60'});return true}
          if(current)throw fail()
          const t=now();if(t<windowStart||t-windowStart>=60000){windowStart=t;count=0}
          if(count>=limit||beginActive>=concurrent){response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'60'});return true}
          beginActive++;acquired='begin'
          const d=await body(req)
          if(!exact(d,['accepted','version','tab','captchaToken'])||typeof d.accepted!=='boolean'||!validKey(d.tab)||typeof d.version!=='string'||typeof d.captchaToken!=='string'||d.captchaToken.length<1||d.captchaToken.length>2048||/\s/.test(d.captchaToken))throw fail()
          const checkedAt=now();if(checkedAt<windowStart||checkedAt-windowStart>=60000){windowStart=checkedAt;count=0}
          if(count>=limit){response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'60'});return true}
          count++;
          if(hosted && await hosted.consumeVerification()!==true){response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'60'});return true}
          const browser=randomBytes(32).toString('base64url'),r=await o.broker.begin({...d,accepted:d.accepted,version:d.version,tab:d.tab,captchaToken:d.captchaToken,browser})
          if(!validKey(r.id))throw fail()
          response(res,200,{id:r.id,location:r.location},{'Set-Cookie':cookieHeader(r.id+'.'+browser,600)})
        }else{
          if(!current)throw fail()
          if(finishActive>=concurrent){response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'1'});return true}
          finishActive++;acquired='finish'
          const d=await body(req)
          if(path==='/api/oauth/take'){
            if(!exact(d,['id','tab'])||d.id!==current.id||!validKey(d.tab))throw fail()
            response(res,200,await o.broker.take({id:current.id,tab:d.tab,browser:current.browser}))
          }else{
            if(!exact(d,['id','tab','delivery'])||d.id!==current.id||!validKey(d.tab)||!validKey(d.delivery))throw fail()
            response(res,200,await o.broker.ack({id:current.id,tab:d.tab,browser:current.browser,delivery:d.delivery}),{'Set-Cookie':cookieHeader('',0)})
          }
        }
      }else if(req.method==='GET'&&path==='/api/oauth/callback'&&current&&parsed.searchParams.getAll('code').length===1&&[...parsed.searchParams.keys()].length===1){
        const code=parsed.searchParams.get('code');if(!code||! /^[A-Za-z0-9_-]{1,512}$/.test(code))throw fail()
        if(finishActive>=concurrent){response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'1'});return true}
        finishActive++;acquired='finish'
        try{await o.broker.complete({...current,code})}catch(e){if(e instanceof OAuthExistingReceiptRequired){response(res,303,null,{Location:'/af10/complete','Set-Cookie':cookieHeader('',0)});return true}throw e}
        response(res,303,null,{Location:'/af10/complete'})
      }else throw fail()
    }catch(e){if(!res.headersSent&&!res.destroyed){if(e instanceof OAuthBeginBudgetExceeded)response(res,429,{error:'OAuth temporarily unavailable'},{'Retry-After':'60'});else response(res,400,{error:'OAuth request rejected'})}else if(!res.writableEnded)res.end()}
    finally{if(acquired==='begin')beginActive--;else if(acquired==='finish')finishActive--}
    return true
  }
}
/** Each tick is bounded and never overlaps another tick on this process.
 * Actual row ownership and retry leases are enforced by PostgreSQL. */
export type SweepSummary = Readonly<{cleaned:number;quarantined:number;errors:number}>
export function createOAuthSweeper(broker:Pick<Broker,'sweepOne'>,batch=8,onResult?:(result:SweepSummary)=>void) {
  if(!Number.isInteger(batch)||batch<1||batch>32)throw fail()
  let active:Promise<{cleaned:number;quarantined:number;errors:number}>|null=null, stopped=false
  const tick=()=>{
    if(stopped)return Promise.resolve({cleaned:0,quarantined:0,errors:0})
    if(active)return active
    active=(async()=>{const result={cleaned:0,quarantined:0,errors:0};for(let i=0;i<batch&&!stopped;i++){try{const s=await broker.sweepOne();if(s==='empty')break;result[s]++}catch{result.errors++;break}}try{onResult?.(Object.freeze({...result}))}catch{/* observation cannot alter cleanup */}return result})().finally(()=>{active=null})
    return active
  }
  return {tick,async stop(){stopped=true;await active}}
}
export function startOAuthSweep(broker:Pick<Broker,'sweepOne'>,intervalMs=30000,batch=8,onResult?:(result:SweepSummary)=>void) {
  if(!Number.isInteger(intervalMs)||intervalMs<1000||intervalMs>300000)throw fail()
  const sweep=createOAuthSweeper(broker,batch,onResult)
  const timer=setInterval(()=>{void sweep.tick()},intervalMs);timer.unref()
  return {async stop(){clearInterval(timer);await sweep.stop()}}
}

/** Service-only aggregate health polling. No raw upstream errors, IDs, or payloads. */
export type OAuthHealth = Readonly<{total:number;cleanup:number;available:number;warning:boolean;saturated:boolean}> | Readonly<{unavailable:true}>
function checkedHealth(v:unknown):OAuthHealth {
  if(!exact(v,['total','cleanup','available','warning','saturated']))throw fail()
  const {total,cleanup,available,warning,saturated}=v
  if(typeof total!=='number'||!Number.isSafeInteger(total)||total<0||typeof cleanup!=='number'||!Number.isSafeInteger(cleanup)||cleanup<0||cleanup>total||available!==Math.max(0,32-total)||warning!==(total>=24)||saturated!==(total>=32))throw fail()
  return Object.freeze({total,cleanup,available:Math.max(0,32-total),warning:total>=24,saturated:total>=32})
}
export function createOAuthHealthObserver(read:()=>Promise<unknown>,report:(health:OAuthHealth)=>void){
  let active:Promise<void>|null=null,stopped=false
  function tick():Promise<void>{
    if(stopped)return Promise.resolve()
    if(active)return active
    active=(async()=>{
      let health:OAuthHealth
      try{health=checkedHealth(await read())}catch{health=Object.freeze({unavailable:true as const})}
      if(!stopped){try{report(health)}catch{/* logging cannot change availability */}}
    })().finally(()=>{active=null})
    return active
  }
  return {tick,async stop(){stopped=true;await active}}
}
export function startOAuthHealthObserver(read:()=>Promise<unknown>,report:(health:OAuthHealth)=>void,intervalMs=30000){
  if(!Number.isInteger(intervalMs)||intervalMs<1000||intervalMs>300000)throw fail()
  const observer=createOAuthHealthObserver(read,report)
  const timer=setInterval(()=>{void observer.tick()},intervalMs);timer.unref();void observer.tick()
  return {async stop(){clearInterval(timer);await observer.stop()}}
}
