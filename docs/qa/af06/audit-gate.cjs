const fs = require('node:fs');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const expected = 'a6b367701800d0d66b0a0839d78edca8bbc0397bc7c3110288ac6fcd6507b77f';
function validate(bytes, audit) {
  const sha = createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha, expected, 'Frozen lock changed');
  const lock = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  assert.equal(lock.lockfileVersion, 3);
  assert.deepEqual(lock.packages[''].devDependencies, {cypress:'16.3.0'});
  const entries = Object.entries(lock.packages).filter(([name]) => name !== '');
  assert.equal(entries.length, 171);
  assert.equal(lock.packages['node_modules/cypress'].version, '16.3.0');
  for (const [name, p] of entries) {
    const u = new URL(p.resolved);
    assert.equal(u.origin, 'https://registry.npmjs.org');
    assert.ok(!u.username && !u.password && !u.search && !u.hash);
    assert.match(p.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/);
    assert.ok(!p.link && !p.inBundle && !p.deprecated);
    assert.equal(Boolean(p.hasInstallScript), name === 'node_modules/cypress');
    assert.equal(p.dev, true);
  }
  assert.equal(audit.auditReportVersion, 2);
  assert.ok(!audit.error);
  assert.deepEqual(audit.vulnerabilities, {});
  for (const k of ['info','low','moderate','high','critical','total']) assert.equal(audit.metadata.vulnerabilities[k],0);
  assert.equal(audit.metadata.dependencies.total,171);
  return {cypress:'16.3.0',packages:171,vulnerabilities:0,lockSha256:sha};
}
module.exports = {validate};
if (require.main === module) {
  try {console.log(JSON.stringify(validate(fs.readFileSync(process.argv[2]),JSON.parse(fs.readFileSync(process.argv[3],'utf8').replace(/^\uFEFF/,'')))))}
  catch (e) {console.error('Dependency gate failed: '+e.message.split('\n')[0]); process.exitCode=1;}
}
