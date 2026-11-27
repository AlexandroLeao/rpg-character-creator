"""Validate npm audit v2; retain only package/severity and counts, no raw report."""
import hashlib,json,pathlib,sys,re

def evaluate(data,lock,exit_code):
    if not isinstance(data,dict) or data.get('auditReportVersion')!=2 or 'error' in data: raise ValueError('AUDIT_UNAVAILABLE')
    counts=data.get('metadata',{}).get('vulnerabilities',{})
    levels=('info','low','moderate','high','critical','total')
    if set(counts)!=set(levels) or any(type(counts[k])!=int or counts[k]<0 for k in levels): raise ValueError('AUDIT_COUNTS')
    if sum(counts[k] for k in levels[:-1])!=counts['total']: raise ValueError('AUDIT_TOTAL')
    findings=data.get('vulnerabilities')
    if not isinstance(findings,dict) or len(findings)!=counts['total']: raise ValueError('AUDIT_FINDINGS')
    out=[]
    for name,v in sorted(findings.items()):
        if not re.fullmatch(r'(?:@[a-zA-Z0-9_.-]+/)?[a-zA-Z0-9_.-]+',name) or v.get('severity') not in levels[:-1]: raise ValueError('AUDIT_ITEM')
        out.append({'package':name,'severity':v['severity']})
    for level in levels[:-1]:
        if sum(v['severity']==level for v in out)!=counts[level]: raise ValueError('AUDIT_SEVERITY_COUNTS')
    if exit_code not in (0,1) or (exit_code==0 and counts['total']!=0) or (exit_code==1 and counts['total']==0): raise ValueError('AUDIT_EXIT')
    return {'lock_sha256':hashlib.sha256(lock).hexdigest(),'counts':counts,'findings':out,'gate':'BLOCKED_HIGH_CRITICAL' if counts['high'] or counts['critical'] else 'PASS_FOR_LOCAL_TESTING'}
if __name__=='__main__':
    try:
        raw,lock,report,rc=sys.argv[1:]; result=evaluate(json.loads(pathlib.Path(raw).read_text()),pathlib.Path(lock).read_bytes(),int(rc))
        pathlib.Path(report).write_text(json.dumps(result,indent=2)+'\n'); print('AF08 audit '+json.dumps(result),flush=True)
        sys.exit(0 if result['gate']=='PASS_FOR_LOCAL_TESTING' else 2)
    except (ValueError,KeyError,TypeError,OSError) as e:
        print('AF08 audit blocked: invalid or unavailable report',flush=True); sys.exit(2)
