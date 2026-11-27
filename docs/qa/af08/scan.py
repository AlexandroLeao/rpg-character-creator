#!/usr/bin/env python3
"""Bounded, loopback-only passive ZAP lab. No spider, browser, active scanner or auth."""
import argparse, collections, contextlib, datetime, hashlib, http.client, http.server, json, os, pathlib, re, secrets, signal, subprocess, sys, threading, time, urllib.parse
from html.parser import HTMLParser

BASELINE='d1167db0551160bdb1d29d6bb5500025e04df0fc'
ZAP_VERSION='2.17.0'; PROXY=18708; PROBE=18709; API=18710; WEB=18711
HOST='127.0.0.1'
RISKS={'High','Medium','Low','Informational'}
CONFIDENCES={'False Positive','Low','Medium','High','Confirmed','User Confirmed','Unknown'}
HDRS=('content-type','cache-control','x-content-type-options','x-frame-options','content-security-policy','referrer-policy','permissions-policy','x-robots-tag','access-control-allow-origin','x-powered-by','server','strict-transport-security')
class Gate(Exception): pass
def require(condition, label):
    if not condition: raise Gate(label)
def stamp(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def save(path, obj): path.write_text(json.dumps(obj, indent=2, sort_keys=True)+'\n', encoding='utf-8')
def origin(port): return f'http://{HOST}:{port}'
def checked_url(url, ports):
    try:
        p=urllib.parse.urlsplit(url)
        require(p.scheme=='http' and p.hostname==HOST and p.port in ports and p.username is None and p.password is None and not p.query and not p.fragment and p.netloc==f'{HOST}:{p.port}', 'OUT_OF_SCOPE_URL')
        require(re.fullmatch(r'/[A-Za-z0-9_./-]*',p.path or '/') and '..' not in (p.path or '/').split('/'), 'UNSAFE_PATH')
        return p.port,p.path or '/'
    except ValueError: raise Gate('OUT_OF_SCOPE_URL') from None

def clean_headers(headers):
    # Retain only bounded, relevant values; no cookies, authorization, body or token.
    out={}
    for k,v in headers:
        k=k.lower()
        if k in HDRS:
            require(len(v)<=4096 and '\n' not in v and '\r' not in v,'HEADER_SHAPE')
            out.setdefault(k,[]).append(v)
    return out

def request(port, target, method='GET', headers=None, body=None, cap=20*1024*1024):
    c=http.client.HTTPConnection(HOST,port,timeout=25)
    try:
        c.request(method,target,body=body,headers=headers or {})
        r=c.getresponse(); data=r.read(cap+1)
        require(len(data)<=cap,'RESPONSE_TOO_LARGE')
        return r.status,r.getheaders(),data
    finally: c.close()

def ancestors(paths):
    # ZAP creates temporary site-tree nodes for the host and path prefixes.
    result=set()
    for port,path in paths:
        parts=path.strip('/').split('/')
        result.add((port,'/'))
        for i in range(1,len(parts)):
            result.add((port,'/'+ '/'.join(parts[:i])))
    return result

def tree_gate(urls,ports,planned):
    require(isinstance(urls,list) and 0<len(urls)<=200,'NO_OR_OVERSIZED_ZAP_TREE')
    visited=set(); structural=set(); parents=ancestors(planned)
    for u in urls:
        p,path=checked_url(u,ports)
        if (p,path) in planned: visited.add((p,path))
        elif (p,path) in parents: structural.add((p,path))
        else: raise Gate('UNPLANNED_TREE_PATH')
    require(planned==visited,'MISSING_TREE_PATH')
    return visited,structural

def history_key(message,ports):
    require(isinstance(message,dict),'MESSAGE_SHAPE')
    header=message.get('requestHeader')
    require(isinstance(header,str) and len(header)<=16384,'MESSAGE_HEADER')
    lines=header.splitlines()
    match=re.fullmatch(r'(GET|OPTIONS|PUT|DELETE) (\S+) HTTP/1\.[01]',lines[0] if lines else '')
    require(match is not None,'MESSAGE_REQUEST_LINE')
    method,target=match.groups()
    if target.startswith('/'):
        hosts=[x.split(':',1)[1].strip() for x in lines[1:] if x.lower().startswith('host:')]
        require(len(hosts)==1,'MESSAGE_HOST')
        target='http://'+hosts[0]+target
    port,path=checked_url(target,ports)
    return method,port,path

def message_gate(messages,ports,planned,expected,diagnostic=None):
    # CoreAPI.processHttpMessages omits images. Temporary references are not
    # evidence of traffic, and are accepted only for exact planned ancestors.
    require(isinstance(messages,list) and 0<len(messages)<=100,'MESSAGE_LIST')
    actual=collections.Counter(); raw_counts=collections.Counter(); temporary=0; ids=set()
    for m in messages:
        method,port,path=history_key(m,ports)
        mid=str(m.get('id','')); typ=str(m.get('type',''))
        require(mid.isdigit() and mid not in ids,'MESSAGE_ID'); ids.add(mid)
        raw_counts[port]+=1
        if typ=='0':
            require(method=='GET' and (port,path) in ancestors(planned),'UNPLANNED_TEMPORARY_REFERENCE')
            temporary+=1; continue
        require(typ=='1','UNEXPECTED_MESSAGE_TYPE')
        require((port,path) in planned,'UNPLANNED_REAL_MESSAGE')
        rh=m.get('responseHeader'); require(isinstance(rh,str),'MESSAGE_RESPONSE')
        status=re.match(r'^HTTP/1\.[01] (\d{3})(?: |\r?\n|$)',rh)
        require(status is not None,'MESSAGE_STATUS')
        actual[(method,port,path,int(status.group(1)))]+=1
    if diagnostic is not None:
        # Only planned paths and fixed HTTP methods/status codes are retained.
        def describe(counter):
            return [{'method':m,'url':origin(p)+u,'status':c,'count':n} for (m,p,u,c),n in sorted(counter.items())]
        diagnostic.update(expected_real=describe(expected),observed_real=describe(actual),temporary_references=temporary)
    require(actual==expected,'REAL_MESSAGE_MATRIX_MISMATCH')
    return raw_counts,temporary,len(ids)-temporary

class Zap:
    def __init__(self,key): self.key=key
    def api(self,component,kind,name,**params):
        target=f'/JSON/{component}/{kind}/{name}/?'+urllib.parse.urlencode(params)
        status,_,data=request(PROXY,target,headers={'X-ZAP-API-Key':self.key,'Accept':'application/json'},cap=8*1024*1024)
        require(status==200,'ZAP_API_HTTP')
        try: obj=json.loads(data)
        except ValueError: raise Gate('ZAP_API_JSON') from None
        require(isinstance(obj,dict) and 'code' not in obj,'ZAP_API_ERROR')
        return obj
    def configure(self,ports):
        require(self.api('core','view','version').get('version')==ZAP_VERSION,'ZAP_VERSION')
        self.api('context','action','newContext',contextName='AF08LocalOnly')
        for p in sorted(ports):
            self.api('context','action','includeInContext',contextName='AF08LocalOnly',regex=rf'http://127\.0\.0\.1:{p}(?:/.*)?')
        self.api('context','action','setContextInScope',contextName='AF08LocalOnly',booleanInScope='true')
        self.api('pscan','action','setScanOnlyInScope',onlyInScope='true')
        require(str(self.api('pscan','view','scanOnlyInScope').get('scanOnlyInScope')).lower()=='true','PASSIVE_SCOPE')
        self.api('core','action','setMode',mode='safe')
        require(str(self.api('core','view','mode').get('mode')).lower()=='safe','SAFE_MODE')
    def traffic(self,url,ports,method='GET',headers=None,body=None):
        checked_url(url,ports)
        require(method in {'GET','OPTIONS','PUT','DELETE'},'METHOD_DENIED')
        return request(PROXY,url,method,headers,body)
    def finish(self,ports,expected_counts,allowed_paths,expected_messages,report,phase):
        stable=0; deadline=time.monotonic()+180
        while time.monotonic()<deadline:
            q=int(self.api('pscan','view','recordsToScan')['recordsToScan'])
            require(q>=0,'PASSIVE_QUEUE')
            stable=stable+1 if q==0 else 0
            if stable>=4: break
            time.sleep(1)
        require(stable>=4,'PASSIVE_QUEUE_TIMEOUT')
        require(str(self.api('core','view','mode').get('mode')).lower()=='safe','SAFE_MODE_LOST')
        # The site tree is not a wire history. Cross-check the real message
        # matrix independently, with only image requests excluded per CoreAPI.
        diagnostic={'phase':phase,'tree':'PENDING','message_matrix':'PENDING'}
        try:
            urls=self.api('core','view','urls').get('urls')
            visited,structural=tree_gate(urls,ports,allowed_paths)
            diagnostic.update(tree='PASSED',planned_urls=len(visited),structural_urls=sorted(origin(p)+u for p,u in structural))
            total_messages=int(self.api('core','view','numberOfMessages').get('numberOfMessages'))
            require(0<total_messages<=100,'MESSAGE_COUNT_LIMIT')
            messages=self.api('core','view','messages',start=0,count=100).get('messages')
            require(isinstance(messages,list) and len(messages)==total_messages,'MESSAGE_COUNT_MISMATCH')
            raw_counts,temporary,real_count=message_gate(messages,ports,allowed_paths,expected_messages,diagnostic)
            counts={}
            for p in sorted(ports):
                n=int(self.api('core','view','numberOfMessages',baseurl=origin(p)).get('numberOfMessages'))
                require(n==raw_counts[p],'PER_ORIGIN_MESSAGE_COUNT'); counts[str(p)]=n
            diagnostic.update(message_matrix='PASSED',real_messages=real_count,temporary_references=temporary,expected_http=sum(expected_counts.values()),image_exclusions=sum(expected_counts.values())-sum(expected_messages.values()),raw_message_count=total_messages)
        except Gate as e:
            diagnostic.update(status='BLOCKED',category=str(e)); raise
        finally:
            save(report/(phase+'-history.json'),diagnostic)
        print('AF08 '+phase+' history: '+json.dumps(diagnostic),flush=True)
        alerts=[]; ids=set()
        for offset in range(0,1000,100):
            page=self.api('alert','view','alerts',start=offset,count=100).get('alerts')
            require(isinstance(page,list) and len(page)<=100,'ALERT_PAGE')
            for a in page:
                clean=clean_alert(a,ports,allowed_paths)
                aid=str(a.get('id','')); require(aid.isdigit() and aid not in ids,'ALERT_DUPLICATE'); ids.add(aid); alerts.append(clean)
            if len(page)<100: break
        else: raise Gate('ALERT_LIMIT')
        total=int(self.api('alert','view','numberOfAlerts').get('numberOfAlerts'))
        require(total==len(alerts),'ALERT_COUNT_MISMATCH')
        return {'queue_remaining':0,'mode':'safe','scope_only':True,'message_counts':counts,'history_urls':sorted(origin(p)+u for p,u in visited),'structural_urls':sorted(origin(p)+u for p,u in structural),'real_message_count':real_count,'image_message_exclusions':sum(expected_counts.values())-sum(expected_messages.values()),'alerts':alerts,'alert_instances':len(alerts),'by_risk':{x:sum(a['risk']==x for a in alerts) for x in sorted(RISKS)}}

def clean_alert(a,ports,allowed):
    require(isinstance(a,dict),'ALERT_SHAPE')
    p,path=checked_url(a.get('url',''),ports); require((p,path) in allowed,'ALERT_PATH')
    rid=str(a.get('pluginId','')); ref=str(a.get('alertRef',rid))
    name=a.get('alert') or a.get('name'); risk=a.get('risk'); conf=a.get('confidence'); method=a.get('method')
    require(re.fullmatch(r'\d{1,8}',rid) and re.fullmatch(r'\d{1,8}(?:-\d{1,4})?',ref),'RULE_ID')
    require(isinstance(name,str) and 0<len(name)<=240 and not any(ord(c)<32 for c in name),'ALERT_NAME')
    require(risk in RISKS and conf in CONFIDENCES,'ALERT_CLASSIFICATION')
    require(method in {'GET','OPTIONS','PUT','DELETE'},'ALERT_METHOD')
    return {'rule_id':rid,'alert_ref':ref,'name':name,'risk':risk,'confidence':conf,'method':method,'url':origin(p)+path}

class Assets(HTMLParser):
    def __init__(self): super().__init__(); self.paths=set()
    def handle_starttag(self,tag,attrs):
        d=dict(attrs); v=d.get('src') if tag=='script' else d.get('href') if tag=='link' else None
        if v and re.fullmatch(r'/assets/[A-Za-z0-9_.-]+\.(?:js|css)',v): self.paths.add(v)

def process_env(work):
    return {'PATH':os.environ['PATH'],'HOME':str(work/'home'),'TMPDIR':str(work/'tmp'),'LANG':'C.UTF-8','LC_ALL':'C.UTF-8','NO_PROXY':'127.0.0.1,localhost','no_proxy':'127.0.0.1,localhost','CI':'true','JAVA_TOOL_OPTIONS':'-Djava.awt.headless=true -XX:MaxRAMPercentage=20.0','SUPABASE_URL':'http://127.0.0.1:9','SUPABASE_PUBLISHABLE_KEY':'af08-synthetic-placeholder-not-a-real-key','CORS_ORIGIN':origin(WEB),'VITE_SUPABASE_URL':'http://127.0.0.1:9','VITE_SUPABASE_PUBLISHABLE_KEY':'af08-synthetic-placeholder-not-a-real-key'}

@contextlib.contextmanager
def process(args,work,name,cwd,env):
    with (work/(name+'.log')).open('wb') as log:
        proc=subprocess.Popen(args,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
        try: yield proc
        finally:
            try: os.killpg(proc.pid,signal.SIGTERM)
            except ProcessLookupError: pass
            try: proc.wait(timeout=15)
            except subprocess.TimeoutExpired:
                try: os.killpg(proc.pid,signal.SIGKILL)
                except ProcessLookupError: pass
                proc.wait(timeout=10)
            # Descendants must not survive a parent that has exited.
            try: os.killpg(proc.pid,0)
            except ProcessLookupError: pass
            else:
                os.killpg(proc.pid,signal.SIGKILL)
                time.sleep(.5)
                try: os.killpg(proc.pid,0)
                except ProcessLookupError: pass
                else: raise Gate('PROCESS_GROUP_REMAINS')

def wait(check,proc,label,timeout=120):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        require(proc.poll() is None,label+'_PROCESS_EXIT')
        try:
            if check(): return
        except (OSError, http.client.HTTPException, Gate, ValueError): pass
        time.sleep(1)
    raise Gate(label+'_TIMEOUT')

@contextlib.contextmanager
def daemon(work,installation,env,name,ports):
    home=work/(name+'-home'); home.mkdir(mode=0o700)
    key=secrets.token_hex(32); z=Zap(key)
    args=['bash',str(installation/'zap.sh'),'-daemon','-silent','-dir',str(home),'-host',HOST,'-port',str(PROXY),'-config',f'api.key={key}','-config','api.disablekey=false']
    with process(args,work,name,installation,env) as proc:
        wait(lambda:z.api('core','view','version').get('version')==ZAP_VERSION,proc,'ZAP_START',180)
        z.configure(ports)
        print(f'AF08 {name}: ZAP {ZAP_VERSION}, safe mode, passive scope configured',flush=True)
        try: yield z
        finally:
            try: z.api('core','action','shutdown')
            except Exception: pass

class Probe(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path!='/': self.send_error(404); return
        body=b'<!doctype html><html><head><title>AF08 synthetic probe</title></head><body><h1>Local fixture</h1></body></html>'
        self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8'); self.send_header('Content-Length',str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self,*args): pass

def synthetic(work,installation,env,report):
    server=http.server.ThreadingHTTPServer((HOST,PROBE),Probe)
    t=threading.Thread(target=server.serve_forever,daemon=True); t.start()
    try:
        with daemon(work,installation,env,'probe',{PROBE}) as z:
            code,_,body=z.traffic(origin(PROBE)+'/',{PROBE})
            require(code==200 and b'AF08 synthetic probe' in body,'PROBE_RESPONSE')
            result=z.finish({PROBE},{PROBE:1},{(PROBE,'/')},collections.Counter({('GET',PROBE,'/',200):1}),report,'probe')
            require(any(a['rule_id']=='10020' for a in result['alerts']),'PROBE_EXPECTED_ALERT_MISSING')
            result.update({'status':'PASSED','synthetic':True,'expected_rule':'10020','zap':ZAP_VERSION})
            save(report/'probe.json',result)
            print('AF08 probe PASSED: anti-clickjacking positive control observed; separate session',flush=True)
    finally: server.shutdown(); server.server_close(); t.join(timeout=5)

def application(work,installation,env,repo,report):
    parser=Assets(); parser.feed((repo/'web/dist/index.html').read_text(encoding='utf-8'))
    require(1<=len(parser.paths)<=20,'ASSET_MANIFEST')
    for p in parser.paths: require((repo/'web/dist'/p.lstrip('/')).is_file(),'ASSET_FILE_MISSING')
    api_code=f"import app from './dist/app.js'; app.listen({API}, '{HOST}');"
    ports={WEB,API}; records=[]; planned=set(); count=collections.Counter()
    with process(['node','--input-type=module','-e',api_code],work,'express',repo/'api',env) as ap, process(['node','node_modules/vite/bin/vite.js','preview','--config','af08-preview.config.mjs','--host',HOST,'--port',str(WEB),'--strictPort'],work,'vite-preview',repo/'web',env) as wp:
        wait(lambda: request(API,'/api/health')[0]==200,ap,'EXPRESS_START')
        wait(lambda: request(WEB,'/')[0]==200,wp,'VITE_START')
        print('AF08 real Express and built frontend ready; no Auth/DB service or real credentials',flush=True)
        with daemon(work,installation,env,'application',ports) as z:
            def case(cid,p,path,status,method='GET',headers=None,body=None,expected_json=None,private=False,allowed_origin=None,deny_origin=False,html=False):
                url=origin(p)+path; planned.add((p,path)); count[p]+=1
                code,h,b=z.traffic(url,ports,method,headers,body); hdr=clean_headers(h)
                require(code==status,'STATUS_'+cid)
                if expected_json is not None:
                    try: value=json.loads(b)
                    except ValueError: raise Gate('JSON_'+cid) from None
                    require(value==expected_json,'BODY_'+cid)
                if p==API: require('x-powered-by' not in hdr,'POWERED_BY_'+cid)
                require(hdr.get('x-content-type-options')==['nosniff'],'NOSNIFF_'+cid)
                if p==WEB:
                    require(hdr.get('x-frame-options')==['DENY'],'FRAME_'+cid)
                    require(hdr.get('referrer-policy')==['strict-origin-when-cross-origin'],'REFERRER_'+cid)
                    require(hdr.get('permissions-policy')==['camera=(), microphone=(), geolocation=()'],'PERMISSIONS_'+cid)
                    if path=='/reset-password': require(hdr.get('x-robots-tag')==['noindex, nofollow'],'ROBOTS_'+cid)
                if private: require(hdr.get('cache-control')==['no-store'],'CACHE_'+cid)
                if allowed_origin: require(hdr.get('access-control-allow-origin')==[allowed_origin],'CORS_'+cid)
                if deny_origin: require('access-control-allow-origin' not in hdr,'CORS_DENY_'+cid)
                if html: require(b'Adventure Files' in b and any('text/html' in x for x in hdr.get('content-type',[])),'HTML_'+cid)
                records.append({'id':cid,'method':method,'url':url,'status':code,'headers':hdr,'body_bytes':len(b),'body_sha256':hashlib.sha256(b).hexdigest()})
                print('AF08 '+cid+' HTTP '+str(code)+' PASS',flush=True)
            case('WEB_ROOT',WEB,'/',200,html=True)
            case('WEB_RESET',WEB,'/reset-password',200,html=True)
            case('WEB_ICON',WEB,'/favicon.png',200)
            for n,p in enumerate(sorted(parser.paths),1): case('WEB_ASSET_'+str(n),WEB,p,200)
            case('API_HEALTH',API,'/api/health',200,expected_json={'status':'ok','service':'rpg-character-creator-api'})
            unauthorized={'error':'Unauthorized'}
            case('API_READ_ANON',API,'/api/characters/me',401,expected_json=unauthorized,private=True)
            case('API_PUT_ANON',API,'/api/characters/me',401,method='PUT',headers={'Content-Type':'application/json'},body=b'{}',expected_json=unauthorized,private=True)
            case('API_DELETE_ANON',API,'/api/characters/me',401,method='DELETE',expected_json=unauthorized,private=True)
            case('API_ACCOUNT_ANON',API,'/api/account/me',401,method='DELETE',expected_json=unauthorized,private=True)
            case('API_NOT_FOUND',API,'/api/af08-missing',404,expected_json={'error':'Route not found'})
            case('API_CORS_ALLOW',API,'/api/characters/me',204,method='OPTIONS',headers={'Origin':origin(WEB),'Access-Control-Request-Method':'GET'},private=True,allowed_origin=origin(WEB))
            case('API_CORS_DENY',API,'/api/characters/me',204,method='OPTIONS',headers={'Origin':origin(18719),'Access-Control-Request-Method':'GET'},private=True,deny_origin=True)
            save(report/'http-checks.json',{'status':'PASSED','checks':records,'count':len(records),'baseline':BASELINE,'authenticated':False,'server':'Vite preview with existing Vercel headers emulated + candidate Express, not hosted Vercel'})
            expected_messages=collections.Counter()
            for record in records:
                # CoreAPI explicitly excludes requests/responses identified as images.
                if record['id']=='WEB_ICON':
                    require(any(v.lower().startswith('image/') for v in record['headers'].get('content-type',[])),'ICON_CONTENT_TYPE'); continue
                port,path=checked_url(record['url'],ports)
                expected_messages[(record['method'],port,path,record['status'])]+=1
            result=z.finish(ports,count,planned,expected_messages,report,'application')
            result.update({'status':'COLLECTED_FOR_TRIAGE','zap':ZAP_VERSION,'baseline':BASELINE,'dated_utc':stamp(),'active_scan':False,'spider':False,'authenticated':False,'network_namespace':'loopback-only','http_checks':len(records),'coverage':'Built frontend with existing Vercel headers emulated and candidate Express nosniff; no database or Auth backend'})
            save(report/'passive-report.json',result)
            print('AF08 PASSIVE: '+json.dumps({'http_checks':len(records),'alert_instances':result['alert_instances'],'by_risk':result['by_risk'],'queue_remaining':0,'status':'COLLECTED_FOR_TRIAGE'}),flush=True)

def namespace_gate():
    # Must execute after the shell has created a fresh network namespace and enabled lo.
    links=subprocess.check_output(['ip','-o','link','show'],text=True).splitlines()
    require(len(links)==1 and re.match(r'^\d+: lo:',links[0]),'NETWORK_NAMESPACE_NOT_ISOLATED')
    require(not subprocess.check_output(['ip','route','show','default'],text=True).strip(),'DEFAULT_ROUTE_PRESENT')
    require(not subprocess.check_output(['ip','-6','route','show','default'],text=True).strip(),'IPV6_DEFAULT_ROUTE_PRESENT')

def main():
    p=argparse.ArgumentParser(); p.add_argument('work',type=pathlib.Path); p.add_argument('installation',type=pathlib.Path); p.add_argument('repo',type=pathlib.Path); p.add_argument('report',type=pathlib.Path); p.add_argument('--probe-only',action='store_true'); a=p.parse_args()
    stage='namespace'
    try:
        namespace_gate(); env=process_env(a.work)
        stage='synthetic_probe'; synthetic(a.work,a.installation,env,a.report)
        if not a.probe_only:
            stage='application_passive'; application(a.work,a.installation,env,a.repo,a.report)
        save(a.report/'runtime-status.json',{'status':'PASSED','stage':'complete','network_namespace':'loopback-only','active_scan':False,'probe_only':a.probe_only})
        return 0
    except Gate as e:
        print('AF08 BLOCKED '+stage+' '+str(e),flush=True)
        save(a.report/'runtime-status.json',{'status':'BLOCKED','stage':stage,'category':str(e)})
    except (Exception,KeyboardInterrupt) as e:
        print('AF08 BLOCKED '+stage+' '+type(e).__name__,flush=True)
        save(a.report/'runtime-status.json',{'status':'BLOCKED','stage':stage,'category':type(e).__name__})
    return 1

if __name__=='__main__':
    def stop(*_): raise KeyboardInterrupt
    signal.signal(signal.SIGTERM,stop)
    sys.exit(main())
