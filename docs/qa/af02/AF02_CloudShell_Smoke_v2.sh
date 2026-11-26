#!/usr/bin/env bash
# Adventure Files AF-02 v2: disposable, real HTTP smoke test; no Docker or hosted credentials.
set -Eeuo pipefail
umask 077
EXPECTED=d1167db0551160bdb1d29d6bb5500025e04df0fc
REPO=https://github.com/AlexandroLeao/rpg-character-creator.git
if [[ ${1:-} != --inner ]]; then
  work=$(mktemp -d /tmp/adventure-files-af02.XXXXXXXX)
  trap 'rm -rf -- "$work"' EXIT
  export AF02_WORK="$work" npm_config_cache="$work/npm-cache"
  cp -- "${BASH_SOURCE[0]}" "$work/run.sh"
  cd "$work"
  echo '=== AF-02 | diagnostico Docker (somente leitura) ==='
  docker system df || true
  docker ps --format 'table {{.Names}}\t{{.Ports}}' || true
  df -h / /tmp
  echo '=== Node 24 oficial temporario (sem instalacao global) ==='
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) echo 'Arquitetura nao suportada; interrompido.'; exit 2 ;;
  esac
  dist=https://nodejs.org/dist/latest-v24.x
  curl --fail --silent --show-error --location --retry 2 "$dist/SHASUMS256.txt" -o SHASUMS256.txt
  awk -v arch="$arch" '$2 ~ ("^node-v24[.][0-9]+[.][0-9]+-linux-" arch "[.]tar[.]xz$") {print $1 "  " $2}' SHASUMS256.txt > node.sha256
  [[ $(wc -l < node.sha256) == 1 ]] || { echo 'Nao foi possivel identificar um unico pacote oficial Node 24.'; exit 2; }
  archive=$(awk '{print $2}' node.sha256)
  curl --fail --silent --show-error --location --retry 2 "$dist/$archive" -o "$archive"
  sha256sum -c node.sha256
  tar -xJf "$archive"
  export PATH="$work/${archive%.tar.xz}/bin:$PATH"
  hash -r
  echo "Node selecionado: $(node --version)"
  echo "npm selecionado: $(npm --version)"
  bash "$work/run.sh" --inner
  exit
fi
[[ ${AF02_WORK:-} == /tmp/adventure-files-af02.* && -d "$AF02_WORK" ]] || exit 2
[[ $(node -p 'process.versions.node.split(".")[0]') == 24 ]] || { echo 'Node 24 indisponivel; interrompido.'; exit 2; }
node --version
npm --version
cd "$AF02_WORK"
git clone --depth 1 --branch main "$REPO" repo
cd repo
actual=$(git rev-parse HEAD)
[[ "$actual" == "$EXPECTED" ]] || { echo "HEAD mudou ($actual); interrompido para revisao."; exit 2; }
echo "BASELINE=$actual"
npm ci --prefix api --no-audit --no-fund
npm run build --prefix api
# All backend settings below are synthetic and loopback. No dotenv or hosted keys are read.
export NODE_ENV=development CORS_ORIGIN=http://127.0.0.1:5173
export SUPABASE_URL=http://127.0.0.1:1 SUPABASE_PUBLISHABLE_KEY=af02-fake-key
unset SUPABASE_SECRET_KEY SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY
cd api
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { once } from 'node:events';
const { default: app } = await import('./dist/app.js');
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
const cases = [
 ['01 Health', 'GET', '/api/health', 200],
 ['02 GET sem token', 'GET', '/api/characters/me', 401],
 ['04 PUT sem token', 'PUT', '/api/characters/me', 401, {name:'AF QA Alpha',characterClass:'mage',ancestry:'elf',background:'scholar',weapon:'staff',artifact:'moon-crystal',personality:'curious',aura:'arcane',companion:'owl',motivation:'knowledge'}],
 ['05 DELETE personagem sem token', 'DELETE', '/api/characters/me', 401],
 ['06 DELETE conta sem token', 'DELETE', '/api/account/me', 401, {password:'fictional-placeholder',confirmation:'DELETE'}],
];
let passed=0;
try {
 for (const [name,method,path,status,body] of cases) {
  try {
   const r=await fetch(base+path,{method,redirect:'error',signal:AbortSignal.timeout(10000),...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
   assert.equal(r.status,status);
   const j=await r.json();
   if(status===200) assert.deepEqual(j,{status:'ok',service:'rpg-character-creator-api'});
   else {assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(j.error,'Unauthorized');}
   passed++; console.log(`PASS ${name} | HTTP ${r.status}`);
  } catch(e) { console.log(`FAIL ${name} | ${e.name}`); }
 }
 console.log(`RESULTADO AF-02 SMOKE HTTP: ${passed}/${cases.length} | commit ${process.env.AF02_WORK ? 'd1167db' : 'desconhecido'}`);
 console.log('Escopo: HTTP real Express sem autenticacao. Nao e uma execucao da colecao Postman; sem Supabase, JWT real ou RLS.');
 if(passed!==cases.length) process.exitCode=1;
} finally { await new Promise(resolve=>server.close(resolve)); }
JS
