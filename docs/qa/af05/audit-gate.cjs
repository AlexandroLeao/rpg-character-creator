const fs=require('node:fs');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
function validate(lockBytes,audit){
  const sha=createHash('sha1').update(`blob ${lockBytes.length}\0`).update(lockBytes).digest('hex');
  assert.equal(sha,'446f0b1e26b214c22e04c088660096c42141d23d','Baseline lock mismatch');
  const lock=JSON.parse(lockBytes); const names=['@playwright/test','playwright','playwright-core'];
  assert.equal(lock.lockfileVersion,3); assert.equal(Object.keys(lock.packages).length,4);
  assert.equal(lock.packages[''].devDependencies['@playwright/test'],'1.65.0');
  for(const name of names){const x=lock.packages['node_modules/'+name]; assert.equal(x.version,'1.65.0'); assert.equal(new URL(x.resolved).origin,'https://registry.npmjs.org'); assert.match(x.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/); assert.ok(!x.link&&!x.hasInstallScript&&!x.deprecated);}
  assert.equal(audit.auditReportVersion,2); assert.ok(!audit.error); assert.deepEqual(audit.vulnerabilities,{});
  for(const k of ['info','low','moderate','high','critical','total']) assert.equal(audit.metadata.vulnerabilities[k],0);
  assert.equal(audit.metadata.dependencies.total,3);
  return {playwright:'1.65.0',packages:3,vulnerabilities:0,lockGitBlob:sha,lockSha256:createHash('sha256').update(lockBytes).digest('hex')};
}
module.exports={validate};
if(require.main===module){try{console.log(JSON.stringify(validate(fs.readFileSync(process.argv[2]),JSON.parse(fs.readFileSync(process.argv[3],'utf8').replace(/^\uFEFF/,'')))))}catch{console.error('Dependency gate failed; review lock and audit.');process.exitCode=1}}
