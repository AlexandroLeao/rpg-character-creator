const fs=require('node:fs');
try {
 const l=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const packages=Object.entries(l.packages||{}).filter(([k])=>k);
 if(l.lockfileVersion!==3||l.packages?.['']?.dependencies?.['postman-cli']!=='1.94.0'||l.packages?.['node_modules/postman-cli']?.version!=='1.94.0'||!packages.some(([k])=>/^node_modules\/@postman\/pm-bin-linux-(x64|arm64)$/.test(k))) throw Error();
 for(const [k,v] of packages){if(!/^node_modules\/(postman-cli|@postman\/pm-bin-[a-z0-9-]+)$/.test(k)||v.version!=='1.94.0'||!/^sha512-[A-Za-z0-9+/]+={0,2}$/.test(v.integrity)||new URL(v.resolved).origin!=='https://registry.npmjs.org') throw Error();}
 console.log('CLI lockfile: '+packages.length+' entradas oficiais com integridade registrada');
} catch {console.error('Lockfile CLI inesperado: interrompido antes da instalacao.');process.exitCode=2;}
