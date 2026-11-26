const {test}=require('node:test');const assert=require('node:assert/strict');const {assess}=require('./audit-gate.cjs');
function report(severity){const v={info:0,low:0,moderate:0,high:0,critical:0,total:0};const vulnerabilities={};if(severity){v[severity]=1;v.total=1;vulnerabilities.example={severity};}return {auditReportVersion:2,metadata:{vulnerabilities:v},vulnerabilities};}
test('clean audit passes',()=>assert.equal(assess(report()).ok,true));
for(const severity of ['moderate','high','critical'])test(`${severity} blocks`,()=>assert.equal(assess(report(severity)).ok,false));
test('invalid report blocks',()=>assert.throws(()=>assess({})));
test('inconsistent counts block',()=>{const r=report('high');r.metadata.vulnerabilities.high=0;assert.throws(()=>assess(r));});
test('audit error blocks',()=>{const r=report();r.error={code:'ENET'};assert.throws(()=>assess(r));});
