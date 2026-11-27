"""Review candidate lockfiles without installing or executing dependencies."""
import base64, hashlib, json, pathlib, re, sys, urllib.parse
from audit import evaluate
from advisories import collect
PINS={'eslint':'10.15.0','typescript-eslint':'8.74.0'}

def read(p): return json.loads(pathlib.Path(p).read_bytes())
def dump(p,v): pathlib.Path(p).write_text(json.dumps(v,indent=2,sort_keys=True)+'\n')
def manifest(old):
    import copy
    new=copy.deepcopy(old)
    for k,v in PINS.items():
        if k not in new['devDependencies']: raise ValueError('MISSING_DIRECT_DEPENDENCY')
        new['devDependencies'][k]=v
    return new

def packages(lock):
    if lock.get('lockfileVersion')!=3: raise ValueError('LOCK_VERSION')
    p=lock['packages'];
    for k,v in p.items():
        if k=='': continue
        if not re.fullmatch(r'(?:node_modules/(?:@[\w.-]+/)?[\w.-]+/)*node_modules/(?:@[\w.-]+/)?[\w.-]+',k): raise ValueError('PACKAGE_PATH')
        u=urllib.parse.urlsplit(v.get('resolved',''))
        if u.scheme!='https' or u.netloc!='registry.npmjs.org' or u.query or u.fragment or not u.path.endswith('.tgz') or v.get('link') or v.get('inBundle'): raise ValueError('PACKAGE_SOURCE')
        h=v.get('integrity',''); alg,_,value=h.partition('-')
        if alg!='sha512' or len(base64.b64decode(value,validate=True))!=64: raise ValueError('PACKAGE_INTEGRITY')
    return p

def graph(old,new,oldmanifest,newmanifest):
    if newmanifest!=manifest(oldmanifest): raise ValueError('MANIFEST_SCOPE')
    a,b=packages(old),packages(new)
    for k,v in PINS.items():
        if b[''].get('devDependencies',{}).get(k)!=v or b.get('node_modules/'+k,{}).get('version')!=v: raise ValueError('PIN_MISMATCH')
    if a[''].get('dependencies',{})!=b[''].get('dependencies',{}): raise ValueError('ROOT_RUNTIME_SCOPE')
    prod=lambda p:{k:v for k,v in p.items() if k and v.get('dev') is not True}
    if prod(a)!=prod(b): raise ValueError('RUNTIME_GRAPH_CHANGED')
    mm=[]; changes=[]
    for k in sorted(set(a)|set(b)):
        if not k: continue
        x,y=a.get(k),b.get(k)
        if y and k.endswith('/minimatch'):
            version=y['version']; m=re.fullmatch(r'(\d+)\.(\d+)\.(\d+)',version)
            if not m or tuple(map(int,m.groups()))<(11,0,1): raise ValueError('MINIMATCH_NOT_FIXED')
            mm.append({'path':k,'version':version,'dev':y.get('dev') is True})
        if x!=y:
            changes.append({'path':k,'old':x and x.get('version'),'new':y and y.get('version'),'license':y and y.get('license'),'install_script':bool(y and y.get('hasInstallScript'))})
    if not mm: raise ValueError('MINIMATCH_MISSING')
    return {'production_graph_unchanged':True,'original_packages':len(a)-1,'candidate_packages':len(b)-1,'changes':changes,'minimatch':mm,'direct_pins':PINS}

if __name__=='__main__':
    if sys.argv[1]=='prepare':
        p=pathlib.Path(sys.argv[2]); p.write_text(json.dumps(manifest(read(p)),indent=2)+'\n')
    else:
        oldp,oldl,newp,newl,raw,out,rc=sys.argv[2:]; out=pathlib.Path(out); out.mkdir(exist_ok=True)
        lock=pathlib.Path(newl).read_bytes(); data=read(raw)
        a=evaluate(data,lock,int(rc)); d=collect(data,lock,int(rc)); dump(out/'audit.json',a); dump(out/'advisories.json',d)
        g=graph(read(oldl),read(newl),read(oldp),read(newp)); dump(out/'graph.json',g)
        print('AF08 dependency graph: '+json.dumps({'production_graph_unchanged':True,'changes':len(g['changes']),'minimatch':g['minimatch'],'audit':a['counts']}))
        if a['counts']['total']!=0: raise SystemExit('AF08 candidate requires review: audit findings remain')
