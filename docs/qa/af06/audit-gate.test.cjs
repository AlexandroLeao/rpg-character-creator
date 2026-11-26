const {test}=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path'); const {validate}=require('./audit-gate.cjs');
const lock=fs.readFileSync(path.join(__dirname,'package-lock.json'));
const audit=JSON.parse(fs.readFileSync(path.join(__dirname,'evidence/audit-af06.json'),'utf8').replace(/^\uFEFF/,''));
test('original lock and audit',()=>assert.equal(validate(lock,audit).packages,171));
test('changed lock rejected',()=>assert.throws(()=>validate(Buffer.concat([lock,Buffer.from(' ')]),audit)));
test('audit finding rejected',()=>{const a=structuredClone(audit);a.metadata.vulnerabilities.high=1;assert.throws(()=>validate(lock,a));});
test('audit error rejected',()=>assert.throws(()=>validate(lock,{...audit,error:{code:'E'}})));
test('wrong graph rejected',()=>{const a=structuredClone(audit);a.metadata.dependencies.total=170;assert.throws(()=>validate(lock,a));});
