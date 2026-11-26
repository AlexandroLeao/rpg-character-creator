'use strict';
// Strictly allowlisted diagnostic metadata. Never persist raw errors, attachments,
// HTTP headers, request/response bodies, browser state, or account information.
const cases = [
 ['Review a six-stage draft and save explicitly',5],
 ['Cancel an edit and then save a deliberate update',5],
 ['Delete only after confirmation and keep the account',5],
 ["Separate accounts cannot see each other's characters",3],
 ['Reject unauthorized character access',3],
];
const statuses = new Set(['UNKNOWN','PASSED','SKIPPED','PENDING','UNDEFINED','AMBIGUOUS','FAILED']);
function errorMetadata(result={}) {
 const ex=result.exception??{};
 const content=[result.message,ex.message,ex.stackTrace,ex.type].filter(x=>typeof x==='string').join('\n').slice(0,100000);
 const categories=[['AMBIGUOUS_BINDING',/multiple step definitions|ambiguous/i],['UNDEFINED_BINDING',/undefined step|step definition not found/i],['LOCATOR_STRICT_MODE',/strict mode violation/i],['LOCATOR_TIMEOUT',/locator\.[a-z]+:.*timeout|waiting for (?:getBy|locator)|locator resolved to 0 elements/i],['EXPECTATION_TIMEOUT',/expect\([\s\S]{0,120}?\)\.[a-z]+|expect\.to[a-z]+|expect\(locator\)/i],['TIMEOUT',/timeout|timed out|time limit/i],['HTTP_ASSERTION',/local account (?:POST|DELETE) failed: HTTP|\bHTTP (?:[1-5]\d\d)\b/i],['NETWORK_ERROR',/fetch failed|ECONNREFUSED|ENOTFOUND|ERR_CONNECTION|ERR_ABORTED/i],['ASSERTION',/AssertionError|Expected values to be strictly equal|expected .* to be/i],['TYPE_ERROR',/TypeError|ReferenceError/i]];
 const category=categories.find(([,re])=>re.test(content))?.[0]??'UNCLASSIFIED';
 const matcher=content.match(/\b(toBeVisible|toHaveCount|toHaveValue|toBeEnabled|toHaveText|toContainText|toBeHidden|toHaveAttribute)\b/)?.[1]??null;
 const sourceLines=[...new Set([...content.matchAll(/(?:^|[\\/])steps\.mjs:(\d{1,4}):\d{1,4}/gm)].map(m=>Number(m[1])).filter(n=>n>0&&n<=300))].slice(0,8);
 // Return only fixed codes and bounded source line numbers. No arbitrary strings.
 return {category,matcher,sourceLines};
}
function diagnose(raw, exitCode){
 const report={schema:1,mode:'real',exitCode:Number.isInteger(exitCode)?exitCode:null,complete:false,counts:{},scenarios:[],issues:[]};
 let messages;try{messages=raw.trim().split(/\r?\n/).filter(Boolean).map(JSON.parse)}catch{report.issues.push('INVALID_MESSAGE_STREAM');return report;}
 const all=k=>messages.flatMap(m=>m[k]?[m[k]]:[]);
 const pickles=new Map(all('pickle').map(p=>[p.id,p])), testCases=new Map(all('testCase').map(c=>[c.id,c]));
 const starts=all('testCaseStarted'), ends=all('testCaseFinished'), results=all('testStepFinished');
 for(const r of results){const s=r.testStepResult?.status;const status=statuses.has(s)?s:'UNKNOWN';report.counts[status]=(report.counts[status]??0)+1;}
 const occurrences={};
 for(const start of starts){
  const tc=testCases.get(start.testCaseId), p=pickles.get(tc?.pickleId), which=cases.findIndex(([name])=>name===p?.name);
  if(which<0||!Array.isArray(tc?.testSteps)||!Array.isArray(p?.steps)){report.issues.push('UNRECOGNIZED_CASE');continue;}
  const occurrence=(occurrences[which]??0)+1;occurrences[which]=occurrence;
  const id=which===4?`API-${occurrence}`:`UI-${which+1}`;
  const row={id,title:cases[which][0],items:[]};
  const rr=results.filter(r=>r.testCaseStartedId===start.id), byId=new Map(rr.map(r=>[r.testStepId,r.testStepResult]));
  let ordinal=0;
  for(const step of tc.testSteps){
   const result=byId.get(step.id), status=statuses.has(result?.status)?result.status:'UNKNOWN';
   const label=step.pickleStepId?`step-${++ordinal}`:step.hookId?(ordinal===0?'before-hook':'after-hook'):'unknown-item';
   const item={item:label,status};
   if(!['PASSED','SKIPPED'].includes(status)) Object.assign(item,errorMetadata(result));
   row.items.push(item);
  }
  row.status=row.items.every(x=>x.status==='PASSED')?'PASSED':row.items.some(x=>!['PASSED','SKIPPED'].includes(x.status))?'FAILED':'INCOMPLETE';
  if(ordinal!==cases[which][1]||row.items.length!==ordinal+2||rr.length!==row.items.length||byId.size!==rr.length)report.issues.push('CASE_COUNT_MISMATCH');
  report.scenarios.push(row);
 }
 report.complete=starts.length===6&&ends.length===6&&results.length===36&&report.scenarios.length===6&&report.issues.length===0&&Object.keys(occurrences).length===5&&occurrences[4]===2&&all('testRunFinished').length===1;
 return report;
}
module.exports={diagnose,errorMetadata};
