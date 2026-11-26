'use strict';
// Validate Cucumber messages, not just a successful exit or summary string.
const fs = require('node:fs');
function evaluate(raw, mode, code) {
 const required = mode==='dry'?'SKIPPED':'PASSED';
 if (!['dry','real'].includes(mode)) throw Error('Invalid evaluation mode');
 const messages=raw.trim().split(/\r?\n/).map(line=>JSON.parse(line));
 const all=k=>messages.flatMap(m=>m[k]?[m[k]]:[]);
 const pickles=all('pickle'), cases=all('testCase'), starts=all('testCaseStarted'), finishes=all('testCaseFinished'), results=all('testStepFinished'), end=all('testRunFinished');
 if(code!==0||pickles.length!==6||cases.length!==6||starts.length!==6||finishes.length!==6||end.length!==1||end[0].success!==true) throw Error('Unexpected run counts or failure');
 const unique=(list,key)=>{const m=new Map(list.map(v=>[v[key],v]));if(m.size!==list.length||m.has(undefined))throw Error('Duplicate or missing identifiers');return m};
 const pm=unique(pickles,'id'), cm=unique(cases,'id'), sm=unique(starts,'id'), fm=unique(finishes,'testCaseStartedId');
 let steps=0,hooks=0;const rows=[], seen=new Set();
 const titles=['Review a six-stage draft and save explicitly','Cancel an edit and then save a deliberate update','Delete only after confirmation and keep the account','Separate accounts cannot see each other\'s characters','Reject unauthorized character access'];
 for(const s of starts){
  const tc=cm.get(s.testCaseId), p=pm.get(tc?.pickleId), f=fm.get(s.id);
  if(!tc||!p||!f||f.willBeRetried!==false||s.attempt!==0||seen.has(p.id)||!titles.includes(p.name))throw Error('Unexpected scenario or retry');seen.add(p.id);
  const found=results.filter(r=>r.testCaseStartedId===s.id), m=unique(found,'testStepId');
  if(found.length!==tc.testSteps.length)throw Error('Missing or extra step result');
  let n=0,h=0;for(const step of tc.testSteps){const result=m.get(step.id)?.testStepResult;if(!result||result.status!==required)throw Error('Unexpected step/hook status');if(step.pickleStepId){if(step.stepDefinitionIds?.length!==1||!p.steps.some(x=>x.id===step.pickleStepId))throw Error('Missing or ambiguous step binding');n++;}else if(step.hookId)h++;else throw Error('Unknown test step');}
  if(n!==p.steps.length||h!==2)throw Error('Scenario step or hook count mismatch');steps+=n;hooks+=h;rows.push({scenario:p.name,steps:n,hooks:h,status:required});
 }
 if(steps!==24||hooks!==12||results.length!==36||titles.some(t=>rows.filter(r=>r.scenario===t).length!==(t===titles[4]?2:1)))throw Error('Unexpected final counts');
 return {mode,scenarios:6,gherkinSteps:steps,hooks,total:steps+hooks,status:required,failed:0,undefined:0,ambiguous:0,exitCode:code,ok:true,results:rows};
}
if(require.main===module){try{const result=evaluate(fs.readFileSync(process.argv[2],'utf8'),process.argv[3],Number(process.argv[4]));fs.writeFileSync(process.argv[5],JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(`AF04 ${result.mode.toUpperCase()}: 6 scenarios | 24 Gherkin steps | 12 hooks | ${result.status} | exit 0`);}catch(e){console.error('AF04 report rejected: '+e.message);process.exitCode=1;}}
module.exports={evaluate};
