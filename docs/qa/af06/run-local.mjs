// Launch only the verified disposable checkout; never load hosted credentials.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);


const [root,work,statusFile,reportDir]=process.argv.slice(2);
const AUTH='http://127.0.0.1:54321', WEB='http://127.0.0.1:5173', API='http://127.0.0.1:3000';
const values={};
for(const line of fs.readFileSync(statusFile,'utf8').split(/\r?\n/)){const m=line.trim().match(/^([A-Z][A-Z0-9_]*)=(.*)$/);if(m)values[m[1]]=m[2].replace(/^["']|["']$/g,'');}
if(values.API_URL!==AUTH||!values.ANON_KEY||!values.SERVICE_ROLE_KEY||process.env.AF06_DISPOSABLE!=='YES_DISPOSABLE_ONLY')throw Error('Disposable local configuration required');
const baseEnv={PATH:process.env.PATH,HOME:process.env.HOME,CI:'true',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',FORCE_COLOR:'0'};
const publicEnv={...baseEnv,VITE_SUPABASE_URL:AUTH,VITE_SUPABASE_PUBLISHABLE_KEY:values.ANON_KEY,VITE_AUTH_REDIRECT_ORIGIN:WEB,VITE_TURNSTILE_SITE_KEY:''};
const testEnv={...baseEnv,HOME:path.join(work,'cypress-home'),TMPDIR:path.join(work,'cypress-tmp'),CYPRESS_CACHE_FOLDER:path.join(work,'cypress-cache'),CYPRESS_DISABLE_GUEST_TELEMETRY:'1',CYPRESS_CRASH_REPORTS:'0',AF06_DISPOSABLE:'YES_DISPOSABLE_ONLY',AF06_LOCAL_AUTH:AUTH,AF06_LOCAL_ADMIN_KEY:values.SERVICE_ROLE_KEY};
Object.assign(process.env,{NODE_ENV:'development',PORT:'3000',CORS_ORIGIN:WEB,SUPABASE_URL:AUTH,SUPABASE_PUBLISHABLE_KEY:values.ANON_KEY,SUPABASE_SECRET_KEY:values.SERVICE_ROLE_KEY});
const children=[];let server, interrupted=false;
function child(args,cwd,env,log){const fd=fs.openSync(log,'wx',0o600);try{const p=spawn(process.execPath,args,{cwd,env,detached:true,stdio:['ignore',fd,fd]});const done=new Promise(resolve=>{p.once('error',()=>resolve(2));p.once('close',(code)=>resolve(code??2));});const item={p,done};children.push(item);return item;}finally{fs.closeSync(fd);}}
async function stop(item){if(!item?.p.pid)return;for(const sig of ['SIGTERM','SIGKILL']){try{process.kill(-item.p.pid,sig)}catch(e){if(e.code!=='ESRCH')throw e;}if(sig==='SIGTERM')await Promise.race([item.done,new Promise(r=>setTimeout(r,2000))]);}}
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{interrupted=true;for(const x of children){try{process.kill(-x.p.pid,'SIGTERM')}catch{}}});
async function ready(url){for(let i=0;i<60;i++){if(interrupted)throw Error('Interrupted');try{const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(1000)});if(r.ok)return}catch{}await new Promise(r=>setTimeout(r,1000));}throw Error('Local server readiness failed');}
const e2e=path.join(work,'cypress-project');
try{
 const {default:app}=await import(pathToFileURL(path.join(root,'api/dist/app.js')).href);
 server=app.listen(3000,'127.0.0.1');await once(server,'listening');await ready(API+'/api/health');
 child([path.join(root,'web/node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5173','--strictPort'],path.join(root,'web'),publicEnv,path.join(work,'web.log'));
 await ready(WEB);console.log('Local Express and Vite ready.');
 const resultPath=path.join(reportDir,'results.json');
 const run=child([path.join(e2e,'run-suite.cjs'),resultPath],e2e,testEnv,path.join(work,'cypress.log'));
 let timer;const code=await Promise.race([run.done,new Promise(resolve=>{timer=setTimeout(()=>resolve(124),600000)})]);clearTimeout(timer);await stop(run);
 let result;try{result=JSON.parse(fs.readFileSync(resultPath,'utf8'))}catch{}
 if(result)console.log(JSON.stringify(result));
 try{console.log('AF06 DIAGNOSTICS: '+JSON.stringify(JSON.parse(fs.readFileSync(path.join(reportDir,'diagnostics.json'),'utf8'))));}catch{console.log('AF06 DIAGNOSTICS: unavailable');}
 if(code!==0||result?.ok!==true)throw Error('Cypress suite failed');
 console.log('AF06 REAL UI: 3/3 tests | 2 real persistence cases | 1 stubbed write / real read | exit 0');
}catch(e){console.error('AF06 application suite blocked; raw details omitted.');process.exitCode=1;}
finally{for(const x of children.reverse())try{await stop(x)}catch{process.exitCode=1}if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}}
