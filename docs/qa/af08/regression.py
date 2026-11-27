"""Summarize Vitest JSON without exposing raw test output or credentials."""
import json,pathlib,sys

def evaluate(data,app,rc):
    if rc!=0 or data.get('success') is not True: raise ValueError('TEST_RUN_FAILED')
    rows=data.get('testResults'); assert isinstance(rows,list) and rows
    counts=dict(passed=0,skipped=0)
    skipped_files=[]
    for f in rows:
        name=f['name'].replace('\\','/')
        for t in f['assertionResults']:
            status=t['status']
            if status=='passed': counts['passed']+=1
            elif status in ('pending','skipped','disabled') and app=='api' and name.endswith('/src/integration/characters.local.test.ts'):
                counts['skipped']+=1
                if 'src/integration/characters.local.test.ts' not in skipped_files: skipped_files.append('src/integration/characters.local.test.ts')
            else: raise ValueError('UNEXPECTED_TEST_STATUS')
    if counts['passed']<=0 or data.get('numPassedTests')!=counts['passed'] or data.get('numFailedTests')!=0 or data.get('numPendingTests',0)!=counts['skipped'] or data.get('numTodoTests',0)!=0: raise ValueError('TEST_COUNTS')
    return dict(status='PASSED',app=app,**counts,skipped_files=skipped_files,authenticated_integration=False)
if __name__=='__main__':
    raw,app,rc,out=sys.argv[1:]; r=evaluate(json.loads(pathlib.Path(raw).read_text()),app,int(rc)); pathlib.Path(out).write_text(json.dumps(r,indent=2)+'\n'); print('AF08 unit regression '+json.dumps(r),flush=True)
