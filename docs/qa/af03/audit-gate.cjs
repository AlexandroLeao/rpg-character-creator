'use strict';
const fs = require('node:fs');
function assess(report) {
  const v = report?.metadata?.vulnerabilities;
  const keys = ['info','low','moderate','high','critical'];
  if (report?.auditReportVersion !== 2 || report.error || !v || !report.vulnerabilities || Array.isArray(report.vulnerabilities) || !keys.every(k=>Number.isSafeInteger(v[k]) && v[k]>=0) || !Number.isSafeInteger(v.total) || keys.reduce((n,k)=>n+v[k],0)!==v.total || Object.keys(report.vulnerabilities).length!==v.total) throw new Error('Relatorio npm audit incompleto ou inconsistente');
  for(const k of keys) if(Object.values(report.vulnerabilities).filter(x=>x?.severity===k).length!==v[k]) throw new Error('Severidades inconsistentes');
  return {info:v.info,low:v.low,moderate:v.moderate,high:v.high,critical:v.critical,total:v.total,ok:v.total===0};
}
if(require.main===module) { try { const result=assess(JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''))); console.log(JSON.stringify(result)); process.exitCode=result.ok?0:1; } catch { console.error('Auditoria ausente, invalida ou incompleta; execucao bloqueada.'); process.exitCode=2; } }
module.exports={assess};
