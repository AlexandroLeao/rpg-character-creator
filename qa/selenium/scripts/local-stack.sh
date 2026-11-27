#!/usr/bin/env bash
# AF09: reuse disposable local stack for functional tests.
java_work=$1
java_report=$2
set -Eeuo pipefail
umask 077
work=${AF09_APP_WORKSPACE:?Set AF09_APP_WORKSPACE}
[[ "$work" =~ ^/tmp/adventure-af09-local\.[A-Za-z0-9]{8}$ && -d "$work" && ! -L "$work" ]] || { echo 'Invalid prepared workspace'; exit 2; }
app="$work/app"
nodebin="$work/node-v24.22.3-linux-x64/bin"
suffix=${work##*.}
project=af09-${suffix,,}
network=$project-loopback
cfg="$app/supabase/config.toml"
[[ -d "$work" && -x "$nodebin/node" && -x "$work/bin/supabase" && -f "$app/api/dist/app.js" && -f "$cfg" ]] || { echo 'Prepared workspace unavailable; stop.'; exit 2; }
[[ ! -L "$work" && ! -L "$cfg" ]] || exit 2
clean(){ env -i HOME="$work/home" TMPDIR="$work/tmp" PATH="$nodebin:$work/bin:/usr/bin:/bin" LC_ALL=C.UTF-8 "$@"; }
[[ $(clean node --version) == v24.22.3 ]] || exit 2
cd "$app"
# No existing Docker resources that could be mistaken for our stack.
[[ -z $(clean docker ps -aq) && -z $(clean docker volume ls -q) ]] || { echo 'Existing containers/volumes detected; no action taken.'; exit 2; }
if clean docker network inspect "$network" >/dev/null 2>&1; then echo 'Network name already exists; stop.'; exit 2; fi
[[ $(clean docker images -q | sort -u | wc -l) -eq 7 ]] || { echo 'Expected seven cached Docker images; stop for review.'; exit 2; }
[[ $(df -Pk /tmp | awk 'NR==2{print $4}') -ge 3145728 ]] || { echo 'Less than 3 GiB free after Java/browser preparation; review required.'; exit 2; }
if ss -H -ltn | awk '{print $4}' | grep -Eq ':(3000|5173|54321|54322|54323|54324|54325|54326|54327|54328|54329|8083)$'; then echo 'Port conflict; stop.'; exit 2; fi
# Confirm the exact baseline config before touching disposable CLI metadata.
[[ ! -L "$app/supabase" ]] || exit 2
[[ $(git hash-object -- "$cfg") == 2934319733523abba9844d45a3d47ec325b62d91 ]] || { echo 'Original Supabase config mismatch; stop.'; exit 2; }
state="$app/supabase/.temp"
if [[ -e "$state" || -L "$state" ]]; then
  [[ -d "$state" && ! -L "$state" ]] || { echo 'Unexpected CLI state; stop.'; exit 2; }
  for marker in project-ref linked-project.json; do
    [[ ! -e "$state/$marker" && ! -L "$state/$marker" ]] || { echo 'Possible hosted project link; stop.'; exit 2; }
  done
  backup=$(mktemp -d "$work/cli-state-backup.XXXXXXXX")
  mv -- "$state" "$backup/cli-temp"
  echo 'Supabase CLI temporary state preserved'
fi
[[ $(clean supabase start --help) == *--network-id* ]] || { echo 'CLI lacks required network-id option.'; exit 2; }
stop_help=$(clean supabase stop --help)
[[ "$stop_help" == *--no-backup* && "$stop_help" == *--project-id* ]] || { echo "CLI lacks explicit project-scoped stop; stop."; exit 2; }
private=$(mktemp -d "$work/stack-smoke.XXXXXXXX")
cp "$cfg" "$private/original-config.toml"
stage=setup; ownnet=0; attempted=0; start_pid=; api_pid=; web_pid=; cleanup_ok=1
cleanup(){
  rc=$?; trap - EXIT; set +e
  for pid in "$api_pid" "$web_pid" "$start_pid"; do
    if [[ -n "$pid" ]]; then kill -TERM -- "-$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  done
  if ((attempted)); then
    clean timeout 120 supabase stop --project-id "$project" --no-backup > "$private/stop.log" 2>&1 || cleanup_ok=0
  fi
  if ((ownnet)); then clean docker network rm "$network" >/dev/null 2>&1 || cleanup_ok=0; fi
  cp "$private/original-config.toml" "$cfg" || cleanup_ok=0
  remaining_containers=$(clean docker ps -aq) || cleanup_ok=0
  remaining_volumes=$(clean docker volume ls -q) || cleanup_ok=0
  [[ -z "$remaining_containers" && -z "$remaining_volumes" ]] || cleanup_ok=0
  # Remove only private logs and credentials from this invocation; retain prepared app.
  if ((cleanup_ok)); then rm -rf -- "$private"; else echo "Cleanup incomplete; private logs retained locally (do not share raw): $private"; fi
  printf 'stage=%s\nexit_code=%s\ncleanup_ok=%s\n' "$stage" "$rc" "$cleanup_ok" > "$java_report/local-stack-status.txt"
  echo "AF09 local stack: stage=$stage exit=$rc cleanup_ok=$cleanup_ok"
  clean docker ps -a --format '{{.Names}} {{.Status}}' || true
  clean docker volume ls --format '{{.Name}}' || true
  clean docker system df || true
  df -h /tmp "$HOME"
  ((cleanup_ok)) || exit 3
  exit "$rc"
}
trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
python3 - "$cfg" "$project" <<'PY'
import pathlib, re, sys
p=pathlib.Path(sys.argv[1]); s=p.read_text()
if len(re.findall(r'^project_id\s*=\s*"rpg-character-creator"\s*$',s,re.M))!=1: raise SystemExit('Unexpected local config')
s=re.sub(r'^project_id\s*=\s*"rpg-character-creator"\s*$',f'project_id = "{sys.argv[2]}"\n',s, count=1,flags=re.M)
p.write_text(s)
PY
clean docker network create --driver bridge --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 "$network" >/dev/null
ownnet=1
stage=supabase_start
attempted=1
# Keep mail capture and storage to satisfy normal local migrations; exclude unrelated services.
# Start only the disposable project, capture CLI output privately (contains local keys).
setsid env -i HOME="$work/home" TMPDIR="$work/tmp" PATH="$nodebin:$work/bin:/usr/bin:/bin" LC_ALL=C.UTF-8 timeout 900 supabase start --network-id "$network" -x studio,imgproxy,realtime,edge-runtime,logflare,vector,postgres-meta,supavisor > "$private/start.log" 2>&1 &
start_pid=$!
while kill -0 "$start_pid" 2>/dev/null; do
  if [[ $(df -Pk /tmp | awk 'NR==2{print $4}') -lt 2097152 ]]; then echo 'Disk reserve below 2 GiB; stopping.'; exit 2; fi
  sleep 5
done
if ! wait "$start_pid"; then
  start_pid=
  # No raw CLI logs: may contain local credentials.
  python3 - "$private/start.log" <<'PY'
import pathlib,sys
s=pathlib.Path(sys.argv[1]).read_text(errors='replace').lower()
for label, terms in [('disk space',('no space left','disk quota')),('image pull/network',('failed to pull','pull access denied','i/o timeout','no such host','temporary failure')),('port binding',('address already in use','port is already allocated')),('migration',('migration failed','failed to apply migration')),('health check',('unhealthy','health check failed')),('invalid CLI option',('unknown flag','invalid argument'))]:
    if any(t in s for t in terms): print('Possible cause:',label)
print('Supabase start failed or timed out; raw output withheld to protect credentials.')
PY
  exit 2
fi
start_pid=
# Verify all new containers publish only loopback host addresses; do not expose raw inspect.
stage=local_bindings
clean python3 - "$network" <<'PY'
import json,subprocess,sys
ids=subprocess.check_output(['docker','ps','-q'],text=True).split()
if not ids: raise SystemExit('No running containers')
containers=json.loads(subprocess.check_output(['docker','inspect',*ids],text=True))
for c in containers:
    if sys.argv[1] not in c['NetworkSettings']['Networks']: raise SystemExit('Unexpected container network')
    for bindings in (c['NetworkSettings']['Ports'] or {}).values():
        for b in bindings or []:
            if b['HostIp'] not in ('127.0.0.1','::1'): raise SystemExit('Non-loopback port binding')
print('Docker network and published ports: PASS')
PY
stage=local_health
clean supabase status -o env > "$private/status.env" 2> "$private/status.log"
# Read CLI local keys without sourcing shell text; launch app with exact local URLs.
clean python3 - "$work" "$private" "$java_work" "$java_report" <<'PY'
import json,os,pathlib,re,subprocess,sys,time,urllib.request,urllib.error
w,p=map(pathlib.Path,sys.argv[1:3]); a=w/'app'; nb=w/'node-v24.22.3-linux-x64/bin'
vals={}
for line in (p/'status.env').read_text().splitlines():
    m=re.fullmatch(r'([A-Z][A-Z0-9_]*)=(.*)',line.strip())
    if m: vals[m[1]]=m[2].strip('"\'')
url='http://127.0.0.1:54321'; web='http://127.0.0.1:5173'; api='http://127.0.0.1:3000'
if vals.get('API_URL')!=url or not vals.get('ANON_KEY') or not vals.get('SERVICE_ROLE_KEY'): raise SystemExit('Local API URL or local keys unavailable')
base={'HOME':str(w/'home'),'TMPDIR':str(w/'tmp'),'PATH':f'{nb}:{w}/bin:/usr/bin:/bin','LC_ALL':'C.UTF-8','NODE_ENV':'development','PORT':'3000','CORS_ORIGIN':web,'SUPABASE_URL':url,'SUPABASE_PUBLISHABLE_KEY':vals['ANON_KEY']}
front={k:base[k] for k in ('HOME','TMPDIR','PATH','LC_ALL','NODE_ENV')};front.update(VITE_SUPABASE_URL=url,VITE_SUPABASE_PUBLISHABLE_KEY=vals['ANON_KEY'],VITE_AUTH_REDIRECT_ORIGIN=web,VITE_TURNSTILE_SITE_KEY='')
# Block redirects and proxies; request only known loopback endpoints.
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
op=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
def check(endpoint, expected=200,headers=None):
    for _ in range(45):
        try:
            with op.open(urllib.request.Request(endpoint,headers=headers or {}),timeout=2) as r:
                if r.status==expected:return r.read(1048576)
        except urllib.error.HTTPError as e:
            if e.code==expected:return b''
        except (OSError,urllib.error.URLError):pass
        time.sleep(1)
    raise RuntimeError('Readiness failed: '+endpoint)
procs=[]
try:
    check(url+'/auth/v1/health',headers={'apikey':vals['ANON_KEY']});print('Supabase Auth: PASS',flush=True)
    check(url+'/rest/v1/',headers={'apikey':vals['ANON_KEY'],'Authorization':'Bearer '+vals['ANON_KEY']});print('Supabase REST: PASS',flush=True)
    for name,cmd,cwd,env in [('api',[str(nb/'node'),'--input-type=module','-e',"import app from './dist/app.js'; app.listen(3000,'127.0.0.1')"],a/'api',base),('web',[str(nb/'node'),str(a/'web/node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5173','--strictPort'],a/'web',front)]:
        with (p/f'{name}.log').open('w') as log:procs.append(subprocess.Popen(cmd,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True))
    assert json.loads(check(api+'/api/health'))['status']=='ok'; print('Express health: PASS',flush=True)
    check(api+'/api/characters/me',401); print('Unauthenticated character request rejected: PASS',flush=True)
    assert b'<html' in check(web+'/').lower(); print('Vite frontend: PASS',flush=True)
    assert json.loads(check(web+'/api/health'))['status']=='ok'; print('Vite API proxy: PASS',flush=True)
    # Only the local admin API provisions disposable synthetic accounts. No values are logged.
    import asyncio, importlib.util, uuid, shutil, xml.etree.ElementTree as ET
    j=pathlib.Path(sys.argv[3]); report=pathlib.Path(sys.argv[4]); owned=[]
    admin=vals['SERVICE_ROLE_KEY']; auth_url=url+'/auth/v1/admin/users'
    def admin_request(method, suffix='', data=None):
        req=urllib.request.Request(auth_url+suffix,method=method,headers={'apikey':admin,'Authorization':'Bearer '+admin,'Content-Type':'application/json'},data=json.dumps(data).encode() if data is not None else None)
        with op.open(req,timeout=15) as r:
            raw=r.read(1048576)
            return json.loads(raw) if raw else {}
    try:
        rows=[]
        for _ in range(4):
            email='af09-'+str(uuid.uuid4())+'@example.com'; password='LocalOnly-'+str(uuid.uuid4())+'-Aa1!'
            result=admin_request('POST',data={'email':email,'password':password,'email_confirm':True})
            ident=result.get('id') or result.get('user',{}).get('id')
            owned.append(str(uuid.UUID(ident))); rows.append(email+'\t'+password)
        print('Synthetic local accounts created: 4',flush=True)
        accounts=p/'accounts.tsv'; accounts.write_text('\n'.join(rows)+'\n');accounts.chmod(0o600)
        spec=importlib.util.spec_from_file_location('bridge',j/'bridge.py'); bridge=importlib.util.module_from_spec(spec);spec.loader.exec_module(bridge)
        async def run_tests():
            servers=[]; child=None
            try:
                for port in bridge.PORTS:
                    async def connect(port=port):return await asyncio.open_connection('127.0.0.1',port)
                    async def handler(r,w,c=connect):await bridge.handle(r,w,c)
                    servers.append(await asyncio.start_unix_server(handler,str(p/f'p{port}.sock')))
                print('Restricted bridge: frontend and local Supabase only',flush=True)
                with (p/'functional-private.log').open('w') as log:
                    child=await asyncio.create_subprocess_exec('bash',str(j/'run-functional.sh'),str(p),str(report),stdout=log,stderr=asyncio.subprocess.STDOUT,start_new_session=True)
                    while child.returncode is None:
                        if shutil.disk_usage('/tmp').free<2*1024**3:
                            raise RuntimeError('Disk reserve below 2 GiB')
                        try:await asyncio.wait_for(child.wait(),timeout=3)
                        except asyncio.TimeoutError:pass
                return child.returncode
            finally:
                if child is not None and child.returncode is None:
                    import signal
                    try:os.killpg(child.pid,signal.SIGTERM)
                    except ProcessLookupError:pass
                    try:await asyncio.wait_for(child.wait(),10)
                    except asyncio.TimeoutError:
                        os.killpg(child.pid,signal.SIGKILL);await child.wait()
                for s in servers:s.close()
                for s in servers:await s.wait_closed()
        rc=asyncio.run(run_tests())
        stagefile=report/'functional-stages.txt'
        if stagefile.is_file():print(stagefile.read_text(),end='',flush=True)
        xml=j/'module/target/surefire-reports/TEST-adventure.qa.FunctionalTest.xml'
        if not xml.is_file():raise RuntimeError('Functional JUnit report missing; private raw log not shared')
        root=ET.parse(xml).getroot()
        result={k:root.get(k) for k in ('tests','failures','errors','skipped','time')}
        result['cases']=[{'name':e.get('name'),'time':e.get('time'),'outcome':next((tag for tag in ('failure','error','skipped') if e.find(tag) is not None),'passed')} for e in root.findall('testcase')]
        (report/'functional-junit-summary.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2),flush=True)
        safe=ET.Element('testsuite',{k:root.get(k,'') for k in ('name','tests','failures','errors','skipped','time')})
        for e in root.findall('testcase'):
            case=ET.SubElement(safe,'testcase',{k:e.get(k,'') for k in ('name','classname','time')})
            for tag in ('failure','error','skipped'):
                if e.find(tag) is not None: ET.SubElement(case,tag)
        ET.ElementTree(safe).write(report/'functional-junit-sanitized.xml',encoding='utf-8',xml_declaration=True)
        if rc!=0 or result['tests']!='3' or any(result[k]!='0' for k in ('failures','errors','skipped')):raise RuntimeError('Functional tests failed; inspect sanitized summary and stages')
    finally:
        if (p/'accounts.tsv').exists():(p/'accounts.tsv').unlink()
        failed=0
        for ident in owned:
            try:admin_request('DELETE','/'+ident)
            except Exception:failed+=1
        (report/'account-cleanup.json').write_text(json.dumps({'created':len(owned),'deleted':len(owned)-failed,'failed':failed})+'\n')
        print(f'Synthetic account cleanup: {len(owned)-failed}/{len(owned)}',flush=True)
        if failed:raise RuntimeError('Synthetic account cleanup failed')
finally:
    import signal
    for proc in reversed(procs):
        try:os.killpg(proc.pid,signal.SIGTERM)
        except ProcessLookupError:pass
        try:proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid,signal.SIGKILL);proc.wait()
PY
stage=complete
echo 'AF09 functional scenarios and local stack: PASS'
