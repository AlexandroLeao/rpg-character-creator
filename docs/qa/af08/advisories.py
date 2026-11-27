"""Collect exact registry advisory identifiers and dependency paths, not raw reports."""
import json,pathlib,re,sys,urllib.parse
from audit import evaluate

def collect(data,lock,rc):
    base=evaluate(data,lock,rc); packages=json.loads(lock)['packages']; out=[]
    for name,v in sorted(data['vulnerabilities'].items()):
        via=[]
        for a in v.get('via',[]):
            if isinstance(a,str):
                if not re.fullmatch(r'(?:@[A-Za-z0-9_.-]+/)?[A-Za-z0-9_.-]+',a): raise ValueError('VIA')
                via.append({'dependency':a}); continue
            if not isinstance(a,dict): raise ValueError('ADVISORY')
            url=a.get('url',''); u=urllib.parse.urlsplit(url)
            # Preserve public advisory URL only, never arbitrary report text.
            safe_url=url if u.scheme=='https' and u.netloc in ('github.com','www.npmjs.com','nvd.nist.gov','osv.dev') and re.fullmatch(r'/[A-Za-z0-9_./-]+',u.path) and not u.query and not u.fragment else None
            source=a.get('source'); rng=a.get('range','')
            if type(source)!=int or not isinstance(rng,str) or len(rng)>200 or not re.fullmatch(r'[0-9A-Za-z.*+<>=~^| -]+',rng): raise ValueError('ADVISORY_FIELDS')
            via.append({'source':source,'url':safe_url,'range':rng,'severity':a.get('severity')})
        nodes=[]
        for p in v.get('nodes',[]):
            if p not in packages or not re.fullmatch(r'[A-Za-z0-9_@./-]+',p): raise ValueError('NODE')
            entry=packages[p]; nodes.append({'path':p,'version':entry['version'],'dev':entry.get('dev') is True})
        out.append({'package':name,'severity':v['severity'],'via':via,'nodes':nodes})
    return {'lock_sha256':base['lock_sha256'],'findings':out}
if __name__=='__main__':
    raw,lock,report,rc=sys.argv[1:]; result=collect(json.loads(pathlib.Path(raw).read_text()),pathlib.Path(lock).read_bytes(),int(rc)); pathlib.Path(report).write_text(json.dumps(result,indent=2)+'\n')
