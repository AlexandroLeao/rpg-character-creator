const expected=['validates name boundaries and creates with real persistence','cancels an edit then persists a deliberate update','shows a stubbed validation error without saving the draft'];
function evaluate(r){
 const cases=expected.map((title,i)=>{const matches=(r?.runs??[]).flatMap(x=>x.tests??[]).filter(t=>Array.isArray(t.title)&&t.title.length===2&&t.title[0]==='AF06 complementary UI'&&t.title[1]===title);const t=matches[0];return {id:i+1,title,status:matches.length===1&&t.state==='passed'&&t.attempts?.length===1&&t.attempts[0].state==='passed'?'passed':'failed_or_missing',kind:i===2?'stubbed_write_real_read':'real_persistence'};});
 const ok=r?.cypressVersion==='16.3.0'&&r.browserName==='electron'&&typeof r.browserVersion==='string'&&/^\d+(\.\d+){1,3}$/.test(r.browserVersion)&&r.totalTests===3&&r.totalPassed===3&&r.totalFailed===0&&r.totalPending===0&&r.totalSkipped===0&&r.runs?.length===1&&r.runs[0].tests?.length===3&&cases.every(x=>x.status==='passed');
 return {ok:!!ok,cypress:'16.3.0',browser:'electron',browserVersion:typeof r?.browserVersion==='string'&&/^\d+(\.\d+){1,3}$/.test(r.browserVersion)?r.browserVersion:null,tests:cases};
}
module.exports={evaluate,expected};
