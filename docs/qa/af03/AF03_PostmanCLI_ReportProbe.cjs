// Adventure Files AF-03 - JSON report probe only (simulated HTTP, no production).
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const {spawn, spawnSync} = require('node:child_process');
const {once} = require('node:events');
const originalHealth = {
  "name": "01 — Health",
  "protocolProfileBehavior": {
    "followRedirects": false,
    "disableCookies": true
  },
  "event": [
    {
      "listen": "prerequest",
      "script": {
        "type": "text/javascript",
        "exec": [
          "const resolved = pm.variables.replaceIn(pm.request.url.toString());",
          "if (resolved !== \"http://127.0.0.1:3000/api/health\") { pm.execution.skipRequest(); throw new Error(\"AF-02: URL fora do alvo local previsto\"); }",
          "if (pm.environment.get(\"local_only\") !== \"ADVENTURE_FILES_DISPOSABLE\") { pm.execution.skipRequest(); throw new Error(\"Selecione o ambiente local descartável\"); }"
        ]
      }
    },
    {
      "listen": "test",
      "script": {
        "type": "text/javascript",
        "exec": [
          "pm.test(\"HTTP 200\", () => pm.response.to.have.status(200));",
          "pm.test(\"Contrato health\", () => { const b=pm.response.json(); pm.expect(b).to.deep.eql({status:\"ok\",service:\"rpg-character-creator-api\"}); });"
        ]
      }
    }
  ],
  "request": {
    "method": "GET",
    "header": [],
    "auth": {
      "type": "noauth"
    },
    "url": "http://127.0.0.1:3000/api/health",
    "description": "Executar apenas no laboratório local descartável."
  },
  "response": []
};
const originalUrl = 'http://127.0.0.1:3000/api/health';
const env = {...process.env};
for (const key of Object.keys(env)) {
  if (/^(POSTMAN_API_KEY|POSTMAN_ACCESS_TOKEN|POSTMAN_TOKEN|HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|NODE_OPTIONS|NODE_USE_ENV_PROXY)$/i.test(key)) delete env[key];
}
env.NO_PROXY = '127.0.0.1,localhost';
env.no_proxy = env.NO_PROXY;
// Windows npm installs may expose postman.cmd instead of a directly callable executable.
// Resolve from PATH in the private temporary directory, then invoke the batch shim via cmd.exe.
let cli;
function resolveCLI(cwd) {
  if (process.platform !== 'win32') return {file:'postman', batch:false};
  for (const name of ['postman.cmd','postman.exe']) {
    const found = spawnSync('where.exe',[name],{cwd,env,encoding:'utf8',windowsHide:true,shell:false,timeout:10000});
    if (found.status !== 0) continue;
    const file = String(found.stdout).split(/\r?\n/).map(x=>x.trim()).find(x=>path.isAbsolute(x) && fs.existsSync(x) && x.toLowerCase().endsWith('\\'+name));
    if (file) return {file,batch:name.endsWith('.cmd')};
  }
  throw Object.assign(new Error('Postman CLI nao encontrado no PATH'),{code:'ENOENT'});
}
function quoteCmdArg(value) {
  // Reject shell metacharacters instead of trying to escape arbitrary paths.
  if (/["%&|<>^!\r\n]/.test(value)) throw new Error('Caminho com caracteres nao suportados pelo cmd.exe');
  return '"'+value+'"';
}
function invoke(args, cwd) {
  return new Promise((resolve, reject) => {
    const opts={cwd,env,shell:false,windowsHide:true,stdio:['ignore','pipe','pipe']};
    const child = cli.batch
      ? spawn(process.env.ComSpec || 'cmd.exe', ['/d','/s','/v:off','/c','"'+[cli.file,...args].map(quoteCmdArg).join(' ')+'"'], {...opts,windowsVerbatimArguments:true})
      : spawn(cli.file,args,opts);
    let output = '', timedOut = false;
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {if(output.length < 32768) output += chunk.toString().slice(0,32768-output.length);});
    const timer = setTimeout(() => {timedOut = true; child.kill();}, 90000);
    child.once('error', err => {clearTimeout(timer); reject(err);});
    child.once('close', (code, signal) => {clearTimeout(timer); if(timedOut || signal || code===null) reject(new Error('CLI interrompido ou timeout')); else resolve({code,output});});
  });
}
async function main() {
  let work, server;
  try {
    work = fs.mkdtempSync(path.join(os.tmpdir(),'adventure-files-af03-cli-'));
    cli = resolveCLI(work);
    console.log('POSTMAN_CLI_LAUNCHER='+(cli.batch?'npm .cmd': 'executavel'));
    const version = await invoke(['-v'],work);
    if(version.code!==0) throw new Error('CLI -v falhou');
    const versionNumber = version.output.match(/\b\d+\.\d+\.\d+(?:[-+][\w.-]+)?\b/)?.[0];
    if(versionNumber!=='1.94.0') throw new Error('Versao CLI diferente da revisada (1.94.0)');
    console.log('POSTMAN_CLI_VERSION='+versionNumber);
    let hits=0, unexpected=0;
    server=http.createServer((req,res)=>{
      if(req.method!=='GET'||req.url!=='/api/health'){unexpected++;res.writeHead(404);res.end();return;}
      hits++;
      res.writeHead(200,{'Content-Type':'application/json','Connection':'close'});
      res.end(JSON.stringify({status:'ok',service:'rpg-character-creator-api'}));
    });
    server.listen(0,'127.0.0.1'); await once(server,'listening');
    const url='http://127.0.0.1:'+server.address().port+'/api/health';
    const cases=[{name:'health aprovado',marker:'ADVENTURE_FILES_DISPOSABLE',failure:false,hits:1,exitZero:true},{name:'asserção intencionalmente incorreta',marker:'ADVENTURE_FILES_DISPOSABLE',failure:true,hits:1,exitZero:false},{name:'bloqueio sem marcador',marker:'',failure:false,hits:0,exitZero:null}];
    let passed=0;
    for (let i=0;i<cases.length;i++) {
      const c=cases[i]; const item=JSON.parse(JSON.stringify(originalHealth));
      item.request.url=url;
      for(const e of item.event) e.script.exec=e.script.exec.map(line=>line.replaceAll(originalUrl,url));
      if(c.failure) item.event.find(e=>e.listen==='test').script.exec[0]='pm.test("Falha intencional", () => pm.response.to.have.status(418));';
      const collection={info:{name:'AF03 local CLI compatibility probe',schema:'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'},item:[item]};
      const environment={name:'AF03 synthetic',values:[{key:'local_only',value:c.marker,enabled:true}],_postman_variable_scope:'environment'};
      const f=path.join(work,'probe.json'), e=path.join(work,'env.json');
      fs.writeFileSync(f,JSON.stringify(collection)); fs.writeFileSync(e,JSON.stringify(environment));
      const before=hits, extra=unexpected;
      const report=path.join(work,`report-${i+1}.json`);
      const result=await invoke(['collection','run',f,'--environment',e,'--report-events=false','--ignore-redirects','--no-insecure-file-read','--reporters','json','--reporter-json-structure','newman','--reporter-json-omitAllHeadersAndBody','--reporter-json-export',report],work);
      const delta=hits-before;
      // Success requires a real loopback request and exit 0, intentional failure requires nonzero.
      // Guard check only asserts zero traffic: skipRequest can have different exit semantics.
      let data;
      try { data=JSON.parse(fs.readFileSync(report,'utf8').replace(/^\uFEFF/,'')); } catch { data=null; }
      const run=data?.run;
      const executions=Array.isArray(run?.executions)?run.executions:[];
      const stats=run?.stats?.assertions;
      const entry=executions[0];
      const assertions=Array.isArray(entry?.assertions)?entry.assertions:[];
      const failures=Array.isArray(run?.failures)?run.failures.length:null;
      const actual=typeof entry?.response?.code==='number'?entry.response.code:null;
      const count=(v)=>Number.isInteger(v)?v:null;
      // Print only fixed keys and numeric metadata, never report contents or values.
      console.log('REPORT '+JSON.stringify({case:i+1,hasRun:!!run,executions:executions.length,http:actual,assertions:assertions.length,assertionErrors:assertions.filter(x=>!!x.error).length,assertionSkipped:assertions.filter(x=>!!x.skipped).length,total:count(stats?.total),failed:count(stats?.failed),pending:count(stats?.pending),failures,requestCount:count(run?.stats?.requests?.total),responsePresent:!!entry?.response}));
      const schemaOK=!!run && Array.isArray(run.executions) && Array.isArray(run.failures) && Number.isInteger(stats?.total) && Number.isInteger(stats?.failed);
      const reportOK=i===0 ? (schemaOK && executions.length===1 && actual===200 && assertions.length===2 && stats.total===2 && stats.failed===0 && failures===0 && assertions.every(x=>!x.error&&!x.skipped)) : i===1 ? (schemaOK && executions.length===1 && actual===200 && assertions.length===2 && stats.total===2 && stats.failed>=1 && failures>=1 && assertions.some(x=>!!x.error)) : (schemaOK && !executions.some(x=>!!x.response) && stats.total===0);
      const ok=delta===c.hits && unexpected===extra && (c.exitZero===null || (result.code===0)===c.exitZero) && reportOK;
      console.log(`${ok?'PASS':'FAIL'} ${i+1} ${c.name} | HTTP recebidos=${delta} | exit=${result.code}`);
      if(ok) passed++;
      else console.log('Relatorio ou comportamento divergente; nenhum conteudo bruto sera exibido.');
    }
    console.log(`AF03 REPORT PROBE: ${passed}/3 | alvo simulado local, sem Supabase ou dados reais`);
    if(passed!==3) process.exitCode=1;
  } catch(err) {
    console.error('AF03 PREFLIGHT INTERROMPIDO: '+(err.code==='ENOENT'?'Postman CLI nao localizado pelo script; confira Get-Command postman.cmd no PowerShell.':err.message));process.exitCode=2;
  } finally {
    if(server?.listening) await new Promise(resolve=>server.close(resolve));
    if(work) fs.rmSync(work,{recursive:true,force:true});
  }
}
main();
