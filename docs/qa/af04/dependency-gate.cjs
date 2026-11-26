'use strict';
// Review the frozen dependency graph and a fresh npm audit before execution.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const LOCK_SHA = '3be741bd579634effad92131aa4b61a3c0bf52e427312123bc266a71f5e97a9e';
function assess(lockBytes, audit) {
  if (createHash('sha256').update(lockBytes).digest('hex') !== LOCK_SHA) throw Error('Unreviewed lockfile bytes');
  const lock = JSON.parse(lockBytes.toString('utf8'));
  const pins = { '@cucumber/cucumber': '13.3.0', '@playwright/test': '1.65.0' };
  const root = lock.packages?.[''];
  if (lock.lockfileVersion !== 3 || root?.name !== 'adventure-files-af04-bdd' || root.version !== '0.1.0' || root.engines?.node !== '24.x' || Object.keys(root.devDependencies ?? {}).length !== 2) throw Error('Unexpected package root');
  for (const [name, version] of Object.entries(pins)) {
    if (root.devDependencies[name] !== version || lock.packages['node_modules/'+name]?.version !== version) throw Error('Unexpected direct dependency');
  }
  const packages = Object.entries(lock.packages).filter(([path]) => path !== '');
  if (packages.length !== 90) throw Error('Unexpected package count');
  for (const [path, p] of packages) {
    if (!path.startsWith('node_modules/') || p.link || p.hasInstallScript || p.deprecated || new URL(p.resolved).origin !== 'https://registry.npmjs.org' || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(p.integrity) || Buffer.from(p.integrity.slice(7),'base64').length !== 64) throw Error('Unreviewed package metadata');
  }
  const v = audit?.metadata?.vulnerabilities;
  if (audit?.auditReportVersion !== 2 || audit.error || !v || !audit.vulnerabilities || Array.isArray(audit.vulnerabilities) || typeof audit.vulnerabilities !== 'object' || !['info','low','moderate','high','critical','total'].every(k=>v[k]===0) || Object.keys(audit.vulnerabilities).length!==0 || audit.metadata?.dependencies?.total !== 90) throw Error('Audit is incomplete, inconsistent, or not clean');
  return {packages:packages.length, lockSha256:LOCK_SHA, vulnerabilities:0, ok:true};
}
if (require.main===module) {
  try { if(process.argv.length!==4) throw Error('Usage: node dependency-gate.cjs LOCKFILE AUDIT_JSON'); console.log(JSON.stringify(assess(fs.readFileSync(process.argv[2]),JSON.parse(fs.readFileSync(process.argv[3],'utf8').replace(/^\uFEFF/,''))))); }
  catch (e) { console.error('Dependency gate blocked: '+e.message); process.exitCode=1; }
}
module.exports={assess};
