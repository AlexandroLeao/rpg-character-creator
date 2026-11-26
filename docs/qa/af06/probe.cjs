const http=require('node:http'); const fs=require('node:fs'); const assert=require('node:assert/strict');
const cypress=require('cypress');
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><button id="load">Load fixture</button><p id="name"></p><script>document.querySelector("#load").onclick=async()=>{const r=await fetch("/api/probe");document.querySelector("#name").textContent=(await r.json()).name}</script>';
const server=http.createServer((req,res)=>{if(req.url==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html)}else{res.writeHead(404);res.end()}});
(async()=>{try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18706,'127.0.0.1',resolve)});
  const r=await cypress.run({project:__dirname,configFile:'cypress.config.cjs',browser:'electron',headless:true,record:false});
  assert.equal(r.cypressVersion,'16.3.0'); assert.equal(r.browserName,'electron');
  assert.equal(r.totalTests,1);assert.equal(r.totalPassed,1);assert.equal(r.totalFailed,0);assert.equal(r.totalPending,0);assert.equal(r.totalSkipped,0);
  assert.equal(r.runs.length,1);const t=r.runs[0].tests;assert.equal(t.length,1);assert.equal(t[0].state,'passed');assert.equal(t[0].attempts.length,1);assert.deepEqual(t[0].title,['AF06 synthetic preflight','renders a local fixture and validates the UI']);
  const result={status:'PASSED',cypress:r.cypressVersion,browser:r.browserName,browserVersion:r.browserVersion,tests:1,passed:1,failed:0,skipped:0,synthetic:true,record:false};
  fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}catch(e){console.error('Synthetic probe failed:',e.message);process.exitCode=1}finally{server.closeAllConnections();server.close()}})();
