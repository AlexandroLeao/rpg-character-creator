const fs=require('node:fs');
const titles=['six stages, safe retry, persistence, edit and both PNG downloads','separate browser sessions keep two real accounts isolated','language switch, invalid login and real mobile login'];
const engines=['chromium','firefox','webkit'];
const statuses=['passed','failed','timedOut','skipped','interrupted'];
function safeError(errors){const msg=(errors||[]).map(e=>String(e.message||'')).join('\n');return /timeout|timed out/i.test(msg)?'TIMEOUT':/download/i.test(msg)?'DOWNLOAD':/expect\(|expect\./i.test(msg)?'ASSERTION':/browserType\.launch|missing dependencies/i.test(msg)?'BROWSER_LAUNCH':'OTHER';}
class Reporter{
 onBegin(config,suite){this.engine=process.env.AF05_ENGINE;this.rows=[];this.expected=suite.allTests().length;this.unknown=0;}
 onTestEnd(test,result){const id=titles.indexOf(test.title);if(id<0||test.parent.project()?.name!==this.engine){this.unknown++;return;}const row={id:id+1,status:statuses.includes(result.status)?result.status:'unknown',expectedStatus:test.expectedStatus==='passed'?'passed':'other',retry:result.retry};if(result.status!=='passed')row.category=safeError(result.errors);this.rows.push(row);}
 onEnd(result){const report={engine:engines.includes(this.engine)?this.engine:'unknown',discovered:this.expected,unknown:this.unknown,status:['passed','failed','timedout','interrupted'].includes(result.status)?result.status:'unknown',tests:this.rows.sort((a,b)=>a.id-b.id)};fs.writeFileSync(process.env.AF05_REPORT,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});}
}
module.exports=Reporter;
