const test=require('node:test');
const assert=require('node:assert/strict');
const {evaluate}=require('./evaluate.cjs');
const collection=require('./collection.json');
const codes=[200,401,401,401,401,401,200,200,404,201,404,200,400,400,200,201,200,400,204,404,200,204];
const counts=[2,3,3,3,3,3,2,2,3,3,3,3,4,4,3,3,3,3,3,3,3,3];
function fixture(){return {summary:{run:{executions:collection.item.map((x,i)=>({item:{name:x.name},response:{code:codes[i]},assertions:Array.from({length:counts[i]},()=>({assertion:'fixture',secret:'SENSITIVE_FIXTURE'}))})),stats:{requests:{total:22},assertions:{total:65,failed:0,pending:0}},failures:[]}},actual:new Map(collection.item.map((x,i)=>[x.name,codes[i]]))};}
function check(mutate, expected){const f=fixture();mutate(f);const r=evaluate(collection,f.summary,f.exitCode??0,'a'.repeat(40));assert.equal(r.ok,expected);assert.ok(!JSON.stringify(r).includes('SENSITIVE_FIXTURE'));}
test('all cases pass and report excludes raw assertion fields',()=>check(()=>{},true));
test('wrong HTTP code fails',()=>check(f=>f.summary.run.executions[0].response.code=500,false));
test('missing response fails',()=>check(f=>delete f.summary.run.executions[0].response,false));
test('failed assertion fails',()=>check(f=>{f.summary.run.executions[0].assertions[0].error={message:'fixture'};f.summary.run.stats.assertions.failed=1;},false));
test('skipped assertion fails',()=>check(f=>{f.summary.run.executions[0].assertions[0].skipped=true;f.summary.run.stats.assertions.pending=1;},false));
test('incorrect assertion count fails',()=>check(f=>f.summary.run.executions[0].assertions.pop(),false));
test('general failure fails',()=>check(f=>f.summary.run.failures.push({error:'fixture'}),false));
test('duplicate execution fails',()=>check(f=>f.summary.run.executions.push(f.summary.run.executions[0]),false));

test('nonzero CLI exit fails',()=>check(f=>f.exitCode=1,false));
test('request count mismatch fails',()=>check(f=>f.summary.run.stats.requests.total=21,false));
test('invalid report fails closed',()=>assert.throws(()=>evaluate(collection,{run:{}},0,'a'.repeat(40))));
