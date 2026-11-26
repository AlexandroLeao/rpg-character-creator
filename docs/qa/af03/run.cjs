const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const {spawn} = require('node:child_process');
const base='http://127.0.0.1:54321';
const env = {};
for (const line of fs.readFileSync('status.env','utf8').split(/\r?\n/)) {
 const m=line.trim().match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
 if(m) env[m[1]]=m[2].replace(/^["']|["']$/g,'');
}
if(env.API_URL!==base || !env.ANON_KEY || !env.SERVICE_ROLE_KEY) {
 console.error('Status local nao corresponde ao contrato esperado de API_URL/ANON_KEY/SERVICE_ROLE_KEY.'); process.exit(2);
}
process.env.NODE_ENV='development'; process.env.CORS_ORIGIN='http://127.0.0.1:5173';
process.env.SUPABASE_URL=base; process.env.SUPABASE_PUBLISHABLE_KEY=env.ANON_KEY; process.env.SUPABASE_SECRET_KEY=env.SERVICE_ROLE_KEY;
const localKey=env.ANON_KEY; const adminKey=env.SERVICE_ROLE_KEY;
const collection=JSON.parse(fs.readFileSync('collection.json','utf8'));
const { evaluate } = require('./evaluate.cjs');
const vars={local_only:'ADVENTURE_FILES_DISPOSABLE',allow_local_deletes:'YES_DISPOSABLE_ONLY',local_publishable_key:localKey,token_a:'',token_b:'',character_a_id:'',character_b_id:''};
let server;
async function main(){
 if(collection.item.length!==22 || collection.item.some(x=>!/^http:\/\/127\.0\.0\.1:(3000\/api\/|54321\/auth\/v1\/token\?grant_type=password)/.test(x.request.url) || x.protocolProfileBehavior.followRedirects!==false)) throw Error('Collection validation');
 for(const k of ['a','b']){
   vars[`email_${k}`]=`af03-${k}-${crypto.randomUUID()}@example.test`;
   vars[`password_${k}`]=crypto.randomBytes(24).toString('hex')+'Aa1!';
   const r=await fetch(base+'/auth/v1/admin/users',{method:'POST',headers:{apikey:adminKey,Authorization:`Bearer ${adminKey}`,'Content-Type':'application/json'},body:JSON.stringify({email:vars[`email_${k}`],password:vars[`password_${k}`],email_confirm:true}),redirect:'error',signal:AbortSignal.timeout(20000)});
   if(!r.ok) throw Error(`Local test-user creation HTTP ${r.status}`);
 }
 console.log('Duas contas locais ficticias criadas e confirmadas.');
 const {default:app}=await import(pathToFileURL(path.resolve('repo/api/dist/app.js')).href);
 server=app.listen(3000,'127.0.0.1'); await once(server,'listening');
 const environment={name:'AF03 disposable local',values:Object.entries(vars).map(([key,value])=>({key,value,enabled:true}))};
 const envFile=path.resolve('cli-env.json'), rawFile=path.resolve('cli-raw.json');
 const cliEnv={PATH:process.env.PATH,HOME:process.env.AF03_CLI_HOME,XDG_CONFIG_HOME:path.join(process.env.AF03_CLI_HOME,'config'),XDG_CACHE_HOME:path.join(process.env.AF03_CLI_HOME,'cache'),XDG_DATA_HOME:path.join(process.env.AF03_CLI_HOME,'data'),CI:'true',NO_PROXY:'127.0.0.1,localhost'};
 let result;
 try {
   fs.writeFileSync(envFile,JSON.stringify({...environment,_postman_variable_scope:'environment'}),{mode:0o600,flag:'wx'});
   const code=await new Promise((resolve,reject)=>{
     const child=spawn(process.env.AF03_CLI,['collection','run',path.resolve('collection.json'),'--environment',envFile,'--report-events=false','--ignore-redirects','--no-insecure-file-read','--reporters','json','--reporter-json-structure','newman','--reporter-json-omitAllHeadersAndBody','--reporter-json-export',rawFile],{env:cliEnv,stdio:'ignore',shell:false});
     const timer=setTimeout(()=>child.kill('SIGKILL'),600000);
     child.once('error',e=>{clearTimeout(timer);reject(e);});
     child.once('close',(code,signal)=>{clearTimeout(timer);resolve(signal||code===null?2:code);});
   });
   const summary=JSON.parse(fs.readFileSync(rawFile,'utf8').replace(/^\uFEFF/,''));
   result=evaluate(collection,summary,code,process.env.AF03_COMMIT);
 } finally {for(const f of [envFile,rawFile]) fs.rmSync(f,{force:true});}
 for(const item of result.cases) console.log(`${item.passed?'PASS':'FAIL'} ${collection.item[item.case-1].name} | HTTP ${item.actualStatus??'SEM RESPOSTA'} | esperado ${item.expectedStatus} | assertions ${item.assertions}`);
 console.log(`RESULTADO AF-03 COLECAO: ${result.passed}/22 | respostas ${result.requests}/22 | assercoes ${result.assertions} | falhas ${result.failedAssertions} | ignoradas ${result.skipped} | falhas gerais ${result.failures}`);
 fs.writeFileSync(path.join(process.env.AF03_REPORT_DIR,'results.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
 if(!result.ok) process.exitCode=1;
 console.log('Escopo: Postman CLI local, Express real, Supabase Auth/PostgreSQL descartaveis; sem servicos hospedados.');
}
main().catch(e=>{console.error('Falha no laboratorio:',e.name, /^Local test-user creation HTTP \d+$/.test(e.message)?e.message:'consulte a etapa acima; detalhes sensiveis omitidos');process.exitCode=1;}).finally(async()=>{if(server) await new Promise(resolve=>server.close(resolve));});
