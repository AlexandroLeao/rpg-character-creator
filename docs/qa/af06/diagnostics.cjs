// Export fixed labels and bounded numeric counts only; never export raw errors.
const checkpoints=['hook-start','fixture-loaded','account-request','account-created','page-visited','start-clicked','locale-selected','login-form','login-complete','case-start','stage-1','stage-2','stage-3','stage-4','stage-5','stage-6','real-save-start','real-save-complete','stub-save-start','stub-error-visible','read-spy-ready','read-reloaded','read-empty-dashboard','read-404-confirmed','read-no-completed-response','read-http-404','read-http-200','read-http-304','read-http-401','read-http-403','read-http-5xx','read-http-other'];
const {expected}=require('./evaluate.cjs');
function classify(error){
 const s=typeof error==='string'?error:[error?.name,error?.message,error?.stack].filter(x=>typeof x==='string').join('\n');
 if(!s)return 'NO_ERROR_DETAIL';
 for(const [label,re] of [['ACCOUNT_TASK',/local account operation failed|missing local account ID|cy\.task|newLocalAccount/i],['CONFIG_OR_SPEC',/configFile|configuration file|setupNodeEvents|no spec files|webpack compilation|module not found|cannot find module/i],['INTERCEPT_TIMEOUT',/cy\.wait|no request ever occurred|waiting for the .*request|timed out waiting.*response/i],['VISIT_OR_NETWORK',/cy\.visit|ECONNREFUSED|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|network error|failed to fetch/i],['CYPRESS_COMMAND_QUEUE',/returned a promise|returned a different value|mixing up async and sync|invoked.*cy commands/i],['BROWSER_ORIGIN',/cross.origin|cy\.origin|different origin/i],['LOCATOR_OR_ACTION',/expected to find|never found|cy\.contains|cy\.get|cy\.click|cy\.type|cy\.clear|not visible|covered by another element/i],['ASSERTION',/assertionerror|expected .* to |timed out retrying/i],['BROWSER_RUNTIME',/browser.*crash|renderer.*crash|Xvfb|display server/i]])if(re.test(s))return label;
 return 'OTHER_ERROR';
}
function diagnostics(r,trace='',exception){
 const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=10000?x:null;
 const runs=Array.isArray(r?.runs)?r.runs:[];
 const tests=runs.flatMap(x=>Array.isArray(x.tests)?x.tests:[]);
 const states=['passed','failed','pending','skipped'];
 return {counts:{tests:count(r?.totalTests),passed:count(r?.totalPassed),failed:count(r?.totalFailed),pending:count(r?.totalPending),skipped:count(r?.totalSkipped),runs:count(runs.length),runnerFailures:count(r?.failures)},runnerError:classify(exception||r?.message||runs.find(x=>x.error)?.error),cases:expected.map((title,i)=>{const m=tests.filter(t=>Array.isArray(t.title)&&t.title.includes(title));const t=m[0];return {id:i+1,matches:count(m.length),state:states.includes(t?.state)?t.state:'unknown',attempts:Array.isArray(t?.attempts)?count(t.attempts.length):null,error:classify(t?.displayError||t?.attempts?.find(a=>a.error)?.error||t?.error)};}),checkpoints:trace.split(/\r?\n/).filter(x=>checkpoints.includes(x)).slice(0,200)};
}
module.exports={checkpoints,diagnostics,classify};
