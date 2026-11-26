// Launch only the verified disposable checkout; never load hosted credentials.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {evaluate}=require('./evaluate.cjs');

const [root,work,statusFile,reportDir]=process.argv.slice(2);
const AUTH='http://127.0.0.1:54321', WEB='http://127.0.0.1:5173', API='http://127.0.0.1:3000';
const values={};
for(const line of fs.readFileSync(statusFile,'utf8').split(/\r?\n/)){const m=line.trim().match(/^([A-Z][A-Z0-9_]*)=(.*)$/);if(m)values[m[1]]=m[2].replace(/^["']|["']$/g,'');}
if(values.API_URL!==AUTH||!values.ANON_KEY||!values.SERVICE_ROLE_KEY||process.env.AF05_DISPOSABLE!=='YES_DISPOSABLE_ONLY')throw Error('Disposable local configuration required');
const baseEnv={PATH:process.env.PATH,HOME:process.env.HOME,CI:'true',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH,FORCE_COLOR:'0'};
const publicEnv={...baseEnv,VITE_SUPABASE_URL:AUTH,VITE_SUPABASE_PUBLISHABLE_KEY:values.ANON_KEY,VITE_AUTH_REDIRECT_ORIGIN:WEB,VITE_TURNSTILE_SITE_KEY:''};
const testEnv={...publicEnv,AF05_DISPOSABLE:'YES_DISPOSABLE_ONLY',SUPABASE_URL:AUTH,E2E_LOCAL_SUPABASE_URL:AUTH,E2E_LOCAL_ADMIN_KEY:values.SERVICE_ROLE_KEY};
Object.assign(process.env,{NODE_ENV:'development',PORT:'3000',CORS_ORIGIN:WEB,SUPABASE_URL:AUTH,SUPABASE_PUBLISHABLE_KEY:values.ANON_KEY,SUPABASE_SECRET_KEY:values.SERVICE_ROLE_KEY});
const children=[];let server, interrupted=false;
function child(args,cwd,env,log){const fd=fs.openSync(log,'wx',0o600);try{const p=spawn(process.execPath,args,{cwd,env,detached:true,stdio:['ignore',fd,fd]});const done=new Promise(resolve=>{p.once('error',()=>resolve(2));p.once('close',(code)=>resolve(code??2));});const item={p,done};children.push(item);return item;}finally{fs.closeSync(fd);}}
async function stop(item){if(!item?.p.pid)return;for(const sig of ['SIGTERM','SIGKILL']){try{process.kill(-item.p.pid,sig)}catch(e){if(e.code!=='ESRCH')throw e;}if(sig==='SIGTERM')await Promise.race([item.done,new Promise(r=>setTimeout(r,2000))]);}}
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{interrupted=true;for(const x of children){try{process.kill(-x.p.pid,'SIGTERM')}catch{}}});
async function ready(url){for(let i=0;i<60;i++){if(interrupted)throw Error('Interrupted');try{const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(1000)});if(r.ok)return}catch{}await new Promise(r=>setTimeout(r,1000));}throw Error('Local server readiness failed');}
const e2e=path.join(root,'e2e');
let matrix=[];
try{
 const {default:app}=await import(pathToFileURL(path.join(root,'api/dist/app.js')).href);
 server=app.listen(3000,'127.0.0.1');await once(server,'listening');await ready(API+'/api/health');
 child([path.join(root,'web/node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5173','--strictPort'],path.join(root,'web'),publicEnv,path.join(work,'web.log'));
 await ready(WEB);console.log('Local Express and Vite ready.');
 for(const engine of ['chromium','firefox','webkit']){
  if(interrupted)throw Error('Interrupted');
  const raw=path.join(work,engine+'-raw.json');
  const run=child([path.join(e2e,'node_modules/@playwright/test/cli.js'),'test','--config=cross-browser.config.mjs','--project='+engine],e2e,{...testEnv,AF05_ENGINE:engine,AF05_REPORT:raw,PLAYWRIGHT_BROWSERS_PATH:path.join(work,'browsers-'+engine)},path.join(work,engine+'.log'));
  let timer;const code=await Promise.race([run.done,new Promise(resolve=>{timer=setTimeout(()=>resolve(124),600000)})]);clearTimeout(timer);await stop(run);
  let data;try{data=JSON.parse(fs.readFileSync(raw,'utf8'))}catch{}
  const result=evaluate(engine,data,code);matrix.push(result);
  console.log(JSON.stringify(result));
  fs.rmSync(raw,{force:true});fs.rmSync(path.join(work,'browsers-'+engine),{recursive:true,force:true});
 }
 const ok=matrix.length===3&&matrix.every(r=>r.ok);
 fs.writeFileSync(path.join(reportDir,'results.json'),JSON.stringify({baseline:'d1167db0551160bdb1d29d6bb5500025e04df0fc',playwright:'1.65.0',ok,matrix},null,2)+'\n',{mode:0o600,flag:'wx'});
 if(!ok)throw Error('Matrix failed');
 console.log('AF05 REAL: 9/9 tests | 3/3 engines | 0 failures | exit 0');
}catch(e){console.error('AF05 application matrix blocked; raw details omitted.');process.exitCode=1;}
finally{for(const x of children.reverse())try{await stop(x)}catch{process.exitCode=1}if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}}
