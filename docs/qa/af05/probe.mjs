import {chromium,firefox,webkit} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const [engine,out]=process.argv.slice(2);
const types={chromium,firefox,webkit};
assert.ok(Object.hasOwn(types,engine));
let browser,stage='launch';
const report={engine,status:'FAILED',desktop:false,narrowViewport:false,mobileEmulation:engine!=='firefox'};
try{
 browser=await types[engine].launch({headless:true,timeout:30000});
 const version=browser.version(); assert.match(version,/^[\d.]+$/); report.version=version;
 for(const narrow of [false,true]){
  stage=narrow?'narrow_context':'desktop_context';
  const viewport=narrow?{width:390,height:844}:{width:1280,height:720};
  const context=await browser.newContext({viewport,isMobile:narrow&&engine!=='firefox',hasTouch:narrow,serviceWorkers:'block',acceptDownloads:true,reducedMotion:'reduce'});
  try{
   await context.route('**/*',route=>route.abort());
   const page=await context.newPage();
   await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><button>Probe</button><canvas width="2" height="2"></canvas>');
   await page.getByRole('button',{name:'Probe',exact:true}).click({timeout:10000});
   assert.equal(await page.evaluate(()=>window.innerWidth),viewport.width);
   assert.equal(await page.locator('canvas').evaluate(c=>c.toDataURL('image/png').startsWith('data:image/png;base64,')),true);
   report[narrow?'narrowViewport':'desktop']=true;
  }finally{await context.close()}
 }
 stage='close';await browser.close();browser=undefined;report.status='PASSED';
}catch(e){
 const m=String(e?.message||''); report.stage=stage;
 report.category=/missing dependencies|host system is missing|error while loading shared libraries|cannot open shared object file/i.test(m)?'SYSTEM_LIBRARY':/timeout/i.test(m)?'TIMEOUT':/isMobile/i.test(m)?'MOBILE_OPTION':'ENGINE_OR_PROBE';
 // Emit only library basenames and exact fixed category, never raw messages.
 report.libraryNames=[...new Set(m.match(/\b(?:lib|ld-linux)[A-Za-z0-9_+.-]{1,100}\.so(?:\.[0-9]+)*\b/g)||[])].sort().slice(0,100);
 process.exitCode=1;
}finally{if(browser)try{await browser.close()}catch{report.status='FAILED';report.stage='close';process.exitCode=1}fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(JSON.stringify(report));}
