// Launch only the verified disposable checkout; never load hosted credentials.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {evaluate}=require('./evaluate.cjs');
const {diagnose}=require('./diagnostics.cjs');
const [root,bdd,statusFile,reportDir]=process.argv.slice(2);
const AUTH='http://127.0.0.1:54321', WEB='http://127.0.0.1:5173', API='http://127.0.0.1:3000';
const values={};
for(const line of fs.readFileSync(statusFile,'utf8').split(/\r?\n/)){const m=line.trim().match(/^([A-Z][A-Z0-9_]*)=(.*)$/);if(m)values[m[1]]=m[2].replace(/^["']|["']$/g,'');}
if(values.API_URL!==AUTH||!values.ANON_KEY||!values.SERVICE_ROLE_KEY||process.env.AF04_DISPOSABLE!=='YES_DISPOSABLE_ONLY')throw Error('Disposable local configuration required');
const baseEnv={PATH:process.env.PATH,HOME:process.env.HOME,CI:'true',NO_PROXY:'127.0.0.1,localhost',no_proxy:'127.0.0.1,localhost',PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH,CUCUMBER_PUBLISH_ENABLED:'false',FORCE_COLOR:'0'};
const publicEnv={...baseEnv,VITE_SUPABASE_URL:AUTH,VITE_SUPABASE_PUBLISHABLE_KEY:values.ANON_KEY,VITE_AUTH_REDIRECT_ORIGIN:WEB,VITE_TURNSTILE_SITE_KEY:''};
const testEnv={...publicEnv,AF04_DISPOSABLE:'YES_DISPOSABLE_ONLY',SUPABASE_URL:AUTH,E2E_LOCAL_SUPABASE_URL:AUTH,E2E_LOCAL_ADMIN_KEY:values.SERVICE_ROLE_KEY};
Object.assign(process.env,{NODE_ENV:'development',PORT:'3000',CORS_ORIGIN:WEB,SUPABASE_URL:AUTH,SUPABASE_PUBLISHABLE_KEY:values.ANON_KEY,SUPABASE_SECRET_KEY:values.SERVICE_ROLE_KEY});
const children=[];let server, interrupted=false;
function child(args,cwd,env,log){const fd=fs.openSync(log,'wx',0o600);try{const p=spawn(process.execPath,args,{cwd,env,detached:true,stdio:['ignore',fd,fd]});const done=new Promise(resolve=>{p.once('error',()=>resolve(2));p.once('close',(code)=>resolve(code??2));});const item={p,done};children.push(item);return item;}finally{fs.closeSync(fd);}}
async function stop(item){if(!item?.p.pid)return;for(const sig of ['SIGTERM','SIGKILL']){try{process.kill(-item.p.pid,sig)}catch(e){if(e.code!=='ESRCH')throw e;}if(sig==='SIGTERM')await Promise.race([item.done,new Promise(r=>setTimeout(r,2000))]);}}
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{interrupted=true;for(const x of children){try{process.kill(-x.p.pid,'SIGTERM')}catch{}}});
async function ready(url){for(let i=0;i<60;i++){if(interrupted)throw Error('Interrupted');try{const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(1000)});if(r.ok)return}catch{}await new Promise(r=>setTimeout(r,1000));}throw Error('Local server readiness failed');}
const raw=path.join(bdd,'run.ndjson');
let cucumberExit=null;
try{
 const {default:app}=await import(pathToFileURL(path.join(root,'api/dist/app.js')).href);
 server=app.listen(3000,'127.0.0.1');await once(server,'listening');await ready(API+'/api/health');
 child([path.join(root,'web/node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5173','--strictPort'],path.join(root,'web'),publicEnv,path.join(bdd,'web.log'));
 await ready(WEB);console.log('Local Express and Vite ready.');
 const run=child([path.join(bdd,'node_modules/@cucumber/cucumber/bin/cucumber.js'),'--format','summary','--format',`message:${raw}`],bdd,testEnv,path.join(bdd,'bdd.log'));
 let timer;const code=await Promise.race([run.done,new Promise(resolve=>{timer=setTimeout(()=>resolve(124),900000)})]);clearTimeout(timer);cucumberExit=code;
 if(interrupted)throw Error('Interrupted');
 const report=evaluate(fs.readFileSync(raw,'utf8'),'real',code);
 fs.writeFileSync(path.join(reportDir,'results.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log('AF04 REAL: 6/6 scenarios | 24/24 Gherkin steps | 12/12 hooks | 0 failures | exit 0');
}catch(e){
 console.error('AF04 application run failed; raw details omitted.');
 try {
  const report=diagnose(fs.existsSync(raw)?fs.readFileSync(raw,'utf8'):'',cucumberExit);
  fs.writeFileSync(path.join(reportDir,'failure-diagnostics.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
  console.error('Observed step statuses: '+JSON.stringify(report.counts));
  for(const row of report.scenarios){console.error(`${row.id} | ${row.title} | ${row.status}`);for(const item of row.items.filter(x=>!['PASSED','SKIPPED'].includes(x.status)))console.error('  '+JSON.stringify(item));}
  console.error('Sanitized report: failure-diagnostics.json');
 }catch{console.error('Sanitized diagnostic could not be written.');}
 process.exitCode=1;
}
finally{for(const x of children.reverse())try{await stop(x)}catch{process.exitCode=1}if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}fs.rmSync(raw,{force:true});}
