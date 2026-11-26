"""AF-07 runner. Requires an exact local container created by run.sh."""
import hashlib, json, os, pathlib, queue, re, statistics, subprocess, sys, threading, uuid

BASELINE = [('characters_rls.test.sql',24), ('characters_six_stage.test.sql',15)]
CHECKS = ['unique-owner','check-name-23514','check-motivation-23514','foreign-key-23503','timestamp-trigger','savepoint-rollback','rls-own-only','rls-update-zero','rls-delete-zero','ownership-42501','rls-insert-42501','anon-select-42501','fk-cascade']
ROOT = pathlib.Path(__file__).resolve().parent
QUERY = "select id,created_at from public.characters where character_class='mage' order by created_at desc,id limit 20"
INDEX = 'af07_experimental_class_created_id_idx'

def require(condition, label):
    if not condition: raise RuntimeError(label)

def parse_tap(output, expected):
    lines = [l.strip() for l in output.splitlines()]
    plans = [l for l in lines if re.match(r'^1\.\.\d+',l)]
    require(plans == [f'1..{expected}'], 'PGTAP_PLAN_MISMATCH')
    require(not any(re.match(r'^(not ok\b|Bail out!)',l,re.I) for l in lines), 'PGTAP_FAILURE')
    passed = [l for l in lines if re.match(r'^ok\s+\d+\b',l)]
    require([int(re.match(r'^ok\s+(\d+)',l)[1]) for l in passed] == list(range(1,expected+1)), 'PGTAP_NUMBER_MISMATCH')
    require(not any(re.search(r'#\s*(skip|todo)\b',l,re.I) for l in passed), 'PGTAP_SKIP_TODO')
    return len(passed)

def parse_markers(output):
    got = [l.strip()[5:] for l in output.splitlines() if l.strip().startswith('AF07:')]
    require(got == CHECKS, 'INTEGRITY_MARKER_MISMATCH')
    return got

def plan_metrics(raw, rows):
    data=json.loads(raw)
    require(isinstance(data,list) and len(data)==1,'PLAN_SHAPE')
    top=data[0]; p=top['Plan']
    require(p['Actual Rows']==rows and p['Actual Loops']==1,'PLAN_ROW_MISMATCH')
    def nodes(x):
        return [x['Node Type']]+[n for child in x.get('Plans',[]) for n in nodes(child)]
    def indexes(x):
        return ([x['Index Name']] if 'Index Name' in x else [])+[n for child in x.get('Plans',[]) for n in indexes(child)]
    m={'execution_ms':top['Execution Time'],'planning_ms':top['Planning Time'],'shared_hit_blocks':p.get('Shared Hit Blocks',0),'shared_read_blocks':p.get('Shared Read Blocks',0),'nodes':nodes(p),'indexes':indexes(p)}
    require(all(isinstance(m[k],(int,float)) and not isinstance(m[k],bool) and 0<=m[k]<float('inf') for k in ('execution_ms','planning_ms','shared_hit_blocks','shared_read_blocks')),'PLAN_METRIC_INVALID')
    return m,data

def sqlstate(stderr):
    # Only return an allowlisted five-character SQLSTATE, never full error output.
    m=re.search(r'ERROR:\s+([0-9A-Z]{5}):',stderr)
    return m[1] if m else 'UNKNOWN'

def report_json(path,data):
    path.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

class DB:
    def __init__(self,container):
        require(os.environ.get('AF07_DISPOSABLE')=='YES_SYNTHETIC_ONLY','LOCAL_GUARD')
        require(re.fullmatch(r'supabase_db_af07-qa-[a-z0-9]{9}',container) is not None,'CONTAINER_GUARD')
        require(os.environ.get('DOCKER_HOST')=='unix:///var/run/docker.sock','DOCKER_GUARD')
        self.cmd=['docker','exec','-i','-e','PGPASSWORD=postgres',container,'psql','-h','127.0.0.1','-U','postgres','-d','postgres','-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose']
    def execute(self,sql,expected=None):
        p=subprocess.run(self.cmd,input="set statement_timeout='90s';\n"+sql+'\n',text=True,capture_output=True,timeout=120)
        if expected:
            require(p.returncode!=0 and sqlstate(p.stderr)==expected,'EXPECTED_SQLSTATE_'+expected+'_GOT_'+sqlstate(p.stderr))
            return expected
        require(p.returncode==0,'PSQL_FAILED_'+sqlstate(p.stderr))
        return p.stdout.strip()
    def session(self): return Session(self.cmd)

class Session:
    def __init__(self,cmd):
        self.p=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,bufsize=1)
        self.q=queue.Queue()
        def read():
            for line in self.p.stdout: self.q.put(line.strip())
            self.q.put(None)
        self.t=threading.Thread(target=read,daemon=True); self.t.start()
    def send(self,sql,marker):
        require(self.p.poll() is None,'SESSION_CLOSED')
        self.p.stdin.write(sql+'\n\\echo '+marker+'\n'); self.p.stdin.flush()
        # No raw output emitted. A failed psql command exits before its marker.
        while True:
            try: line=self.q.get(timeout=30)
            except queue.Empty: raise RuntimeError('SESSION_MARKER_TIMEOUT') from None
            require(line is not None,'SESSION_EXIT_BEFORE_MARKER')
            if line==marker: return
            require(not line.startswith('ERROR:'),'SESSION_SQL_ERROR_'+sqlstate(line))
    def close(self):
        try:
            if self.p.poll() is None:
                self.p.stdin.write('rollback;\n\\q\n'); self.p.stdin.flush()
                self.p.wait(timeout=10)
        except (BrokenPipeError,subprocess.TimeoutExpired):
            self.p.kill(); self.p.wait(timeout=5)
        finally:
            self.p.stdin.close(); self.p.stdout.close(); self.t.join(timeout=2)

def insert(n):
    require(n in (10001,10002),'CONCURRENCY_FIXTURE_GUARD')
    return f"insert into public.characters(user_id,name,character_class,ancestry,background,weapon,artifact,personality,aura,companion,motivation) values(md5('af07-user-{n}')::uuid,'AF07 Concurrent','mage','elf','scholar','staff','arcane-seal','curious','arcane','owl','protection');"

def as_owner(n):
    return f"set local role authenticated; set local request.jwt.claim.sub = '{uuid.UUID(hashlib.md5(f'af07-user-{n}'.encode()).hexdigest())}';"

def concurrency(db):
    result=[]
    for n,action in [(10001,'commit'),(10002,'rollback')]:
        a=db.session()
        try:
            a.send("set statement_timeout='60s'; set idle_in_transaction_session_timeout='90s'; begin; "+as_owner(n)+insert(n),'AF07_A_READY')
            # A is uncommitted. A separate session cannot see its row.
            require(db.execute(f"select count(*) from public.characters where user_id=md5('af07-user-{n}')::uuid;")=='0','UNCOMMITTED_VISIBLE')
            result.append({'case':n,'check':'uncommitted_invisible','status':'passed'})
            b="begin; set local lock_timeout='1500ms'; "+as_owner(n)+insert(n)
            db.execute(b,expected='55P03')
            result.append({'case':n,'check':'concurrent_insert_lock_timeout','sqlstate':'55P03','status':'passed'})
            a.send(action+';','AF07_A_FINISHED')
            if action=='commit':
                db.execute('begin; '+as_owner(n)+insert(n),expected='23505')
                result.append({'case':n,'check':'duplicate_after_commit','sqlstate':'23505','status':'passed'})
            else:
                db.execute('begin; '+as_owner(n)+insert(n)+'commit;')
                result.append({'case':n,'check':'insert_after_rollback','status':'passed'})
            require(db.execute(f"select count(*) from public.characters where user_id=md5('af07-user-{n}')::uuid;")=='1','CONCURRENCY_COUNT_MISMATCH')
            result.append({'case':n,'check':'one_committed_character','status':'passed'})
        finally: a.close()
    db.execute("delete from public.characters where user_id in (md5('af07-user-10001')::uuid,md5('af07-user-10002')::uuid);")
    require(db.execute('select count(*) from public.characters;')=='10000','CONCURRENCY_CLEANUP_MISMATCH')
    return result

def benchmark(db,report):
    owner="select * from public.characters where user_id=md5('af07-user-1')::uuid"
    raw=db.execute('explain (analyze,buffers,format json) '+owner+';')
    owner_metrics,owner_plan=plan_metrics(raw,1)
    report_json(report/'owner-plan.json',owner_plan)
    fingerprint="select md5(string_agg(id::text,',' order by created_at desc,id)) from ("+QUERY+") q;"
    before_hash=db.execute(fingerprint)
    require(re.fullmatch(r'[a-f0-9]{32}',before_hash) is not None,'QUERY_FINGERPRINT')
    stages={}
    for phase in ('before','after'):
        if phase=='after':
            db.execute(f'create index {INDEX} on public.characters(character_class,created_at desc,id); analyze public.characters;')
        db.execute('explain (analyze,buffers,format json) '+QUERY+';') # warm-up, not counted
        metrics=[]; plans=[]
        for _ in range(3):
            m,p=plan_metrics(db.execute('explain (analyze,buffers,format json) '+QUERY+';'),20)
            metrics.append(m); plans.append(p)
        report_json(report/f'plans-{phase}.json',plans)
        stages[phase]={'samples':metrics,'median_execution_ms':statistics.median(x['execution_ms'] for x in metrics),'median_shared_blocks':statistics.median(x['shared_hit_blocks']+x['shared_read_blocks'] for x in metrics)}
    after_hash=db.execute(fingerprint)
    require(before_hash==after_hash,'INDEX_RESULT_CHANGED')
    size=int(db.execute(f"select pg_relation_size('public.{INDEX}'::regclass);"))
    require(size>0,'INDEX_SIZE_INVALID')
    db.execute(f'drop index public.{INDEX};')
    require(db.execute(f"select to_regclass('public.{INDEX}') is null;")=='t','INDEX_DROP_FAILED')
    return {'query':'class feed (experimental workload, not implemented app endpoint)','rows':20,'samples_per_phase':3,'results_identical':True,'index_bytes':size,'index_removed':True,'owner_lookup':owner_metrics,**stages}

def run(container,repo,report):
    db=DB(container)
    version=db.execute('show server_version;'); require(version.startswith('17.'),'POSTGRES_VERSION_MISMATCH')
    require(db.execute("select count(*) from auth.users;")=='0' and db.execute('select count(*) from public.characters;')=='0','NONEMPTY_DATABASE')
    require(db.execute("select string_agg(version,',' order by version) from supabase_migrations.schema_migrations;")=='20261028000000,20261031000000','MIGRATION_MISMATCH')
    base=[]
    for file,n in BASELINE:
        output=db.execute("set search_path=public,extensions;\n"+(repo/'supabase/tests'/file).read_text())
        base.append({'file':file,'passed':parse_tap(output,n),'planned':n})
    report_json(report/'baseline-tests.json',base); print('AF07 baseline pgTAP: 39/39',flush=True)
    require(db.execute('select count(*) from auth.users;')=='0' and db.execute('select count(*) from public.characters;')=='0','BASELINE_ROLLBACK_MISMATCH')
    db.execute((ROOT/'seed.sql').read_text())
    a=json.loads(db.execute((ROOT/'analysis.sql').read_text()))
    require(a['accounts']==12000 and a['characters']==10000 and a['accounts_without_character']==2000 and a['latest_per_class']==8,'ANALYTICS_COUNTS')
    require({c['character_class'] for c in a['classes']}=={'warrior','paladin','mage','rogue','ranger','druid','cleric','bard'} and len(a['classes'])==8 and all(c['characters']==1250 and c['class_rank']==1 and c['share_percent']==12.5 for c in a['classes']),'ANALYTICS_DISTRIBUTION')
    report_json(report/'analytics.json',a); print('AF07 synthetic volume: 12000 accounts / 10000 characters; analytics passed',flush=True)
    checks=parse_markers(db.execute((ROOT/'integrity.sql').read_text()))
    require(db.execute("select count(*) from public.characters where name in ('AF07 1','AF07 2');")=='2','OUTER_ROLLBACK_FAILED')
    checks.append('outer-rollback')
    report_json(report/'integrity.json',[{'check':c,'status':'passed'} for c in checks]); print(f'AF07 integrity/transaction/RLS: {len(checks)}/{len(checks)}',flush=True)
    b=benchmark(db,report); report_json(report/'benchmark.json',b); print('AF07 benchmark:',json.dumps({'before_ms':b['before']['median_execution_ms'],'after_ms':b['after']['median_execution_ms'],'index_bytes':b['index_bytes'],'results_identical':True}),flush=True)
    c=concurrency(db); report_json(report/'concurrency.json',c); print(f'AF07 concurrency: {len(c)}/{len(c)}',flush=True)
    # Remove only synthetic accounts; FK cascade cleans the entire dataset.
    db.execute("delete from auth.users where email like 'af07-%@example.test';")
    require(db.execute('select count(*) from auth.users;')=='0' and db.execute('select count(*) from public.characters;')=='0','SYNTHETIC_CLEANUP_FAILED')
    summary={'status':'PASSED','postgres':version,'baseline_pgtap':39,'integrity_transaction_rls':len(checks),'concurrency':len(c),'accounts':12000,'characters':10000,'benchmark_result_identical':True,'index_removed':True,'synthetic_rows_remaining':0}
    report_json(report/'summary.json',summary); print('AF07 RESULT:',json.dumps(summary),flush=True)

if __name__=='__main__':
    try:
        require(len(sys.argv)==4,'USAGE')
        run(sys.argv[1],pathlib.Path(sys.argv[2]),pathlib.Path(sys.argv[3]))
    except Exception as e:
        # Explicit fixed errors and SQLSTATE labels only; no traceback, SQL data or credentials.
        label=str(e) if isinstance(e,RuntimeError) and re.fullmatch(r'[A-Z0-9_]+',str(e)) else type(e).__name__
        print('AF07 BLOCKED:',label,file=sys.stderr); sys.exit(1)
