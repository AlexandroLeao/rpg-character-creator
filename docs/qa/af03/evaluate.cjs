const expectedCounts=[2,3,3,3,3,3,2,2,3,3,3,3,4,4,3,3,3,3,3,3,3,3];
const codes=[200,401,401,401,401,401,200,200,404,201,404,200,400,400,200,201,200,400,204,404,200,204];
function evaluate(collection, summary, exitCode, commit) {
 const run=summary?.run;
 if(!Array.isArray(run?.executions)||!Array.isArray(run?.failures)||!run?.stats?.assertions||!run?.stats?.requests) throw Error('Relatorio invalido');
 const numbers=[run.stats.assertions.total,run.stats.assertions.failed,run.stats.assertions.pending,run.stats.requests.total];
 if(!numbers.every(x=>Number.isSafeInteger(x)&&x>=0)) throw Error('Estatisticas invalidas');
 const actual=new Map(run.executions.filter(e=>typeof e?.response?.code==='number').map(e=>[e.item?.name,e.response.code]));
 const executions=summary.run.executions||[];
 const stats=summary.run.stats.assertions;
 const failures=summary.run.failures?.length??0;
 const cases=collection.item.map((item,i)=>{
  const matches=executions.filter(x=>x.item?.name===item.name);
  const e=matches[0], assertions=e?.assertions||[], code=actual.get(item.name);
  const passed=matches.length===1 && code===codes[i] && assertions.length===expectedCounts[i] && assertions.every(a=>!a.error&&!a.skipped) && !e?.requestError;
  return {case:i+1,expectedStatus:codes[i],actualStatus:code??null,expectedAssertions:expectedCounts[i],assertions:assertions.length,passed};
 });
 const passed=cases.filter(x=>x.passed).length;
 const ok=exitCode===0 && run.stats.requests.total===22 && collection.item.length===22 && passed===22 && actual.size===22 && executions.length===22 && stats.total===65 && failures===0 && stats.failed===0 && (stats.pending??0)===0;
 return {schema:1,commit,runner:'postman-cli@1.94.0',cliExit:exitCode,scope:'disposable local integration',cases,passed,requests:actual.size,assertions:stats.total,failedAssertions:stats.failed,skipped:stats.pending??0,failures,ok};
}
module.exports={evaluate};
