// Disposable local HTTP boundary, not a production route. One transaction per server.
import {randomBytes} from 'node:crypto';
const random=()=>randomBytes(32).toString('base64url');
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
function send(res,status,data,extra={}){res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8',...extra});res.end(JSON.stringify(data))}
async function body(req){if(req.headers['content-type']!=='application/json')throw Error('invalid');let n=0;const parts=[];for await(const part of req){n+=part.length;if(n>4096)throw Error('invalid');parts.push(part)}const data=JSON.parse(Buffer.concat(parts).toString('utf8'));if(!data||typeof data!=='object'||Array.isArray(data))throw Error('invalid');return data}
const fields=(x,expected)=>Object.keys(x).sort().join(',')===expected.slice().sort().join(',');
function cookie(req){const values=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('af10_lab_browser='));return values.length===1?values[0].slice('af10_lab_browser='.length):null}
export function createHandler(broker,origin){const base=new URL(origin);if(base.protocol!=='http:'||base.hostname!=='127.0.0.1'||base.origin!==origin)throw Error('invalid origin');let id=null;return async(req,res)=>{try{
 if(req.headers.host!==base.host||typeof req.url!=='string'||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))throw Error('invalid');
 const url=new URL(req.url,origin);if(url.origin!==origin)throw Error('invalid');
 if(req.method==='POST'&&['/af10/begin','/af10/take'].includes(url.pathname)&&!url.search){if(req.headers.origin!==origin)throw Error('invalid');const d=await body(req);
  if(url.pathname==='/af10/begin'){if(!fields(d,['accepted','version','tab'])||!key(d.tab)||id)throw Error('invalid');const browser=random();const r=await broker.begin({...d,browser});id=r.id;return send(res,200,r,{'Set-Cookie':`af10_lab_browser=${browser}; Path=/af10; HttpOnly; SameSite=Lax; Max-Age=600`})}
  if(!fields(d,['id','tab'])||d.id!==id||!key(d.tab)||!key(cookie(req)))throw Error('invalid');const r=broker.take({...d,browser:cookie(req)});return send(res,200,r,{'Set-Cookie':'af10_lab_browser=; Path=/af10; HttpOnly; SameSite=Lax; Max-Age=0'});
 }
 if(req.method==='GET'&&url.pathname==='/af10/callback'&&id&&key(cookie(req))&&url.searchParams.getAll('code').length===1&&[...url.searchParams.keys()].length===1){await broker.complete({id,browser:cookie(req),code:url.searchParams.get('code')});res.writeHead(303,{...headers,Location:'/af10/complete'});return res.end()}
 throw Error('invalid');
 }catch{if(!res.headersSent)send(res,400,{error:'OAuth transaction rejected'});else res.end()}}}
