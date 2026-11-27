"""Validate and stage the exact reviewed lockfiles, never resolve new versions."""
import hashlib,json,pathlib,sys
from review import graph,read,dump
HASHES={
'api':{'package.json':'4134c564e900b149ed5d1e5348c23e1743289e7381203713c42f9ebcb95d88d8','package-lock.json':'421f561973360849a9e3d8212d27e5387f93e701f41250e2975125f65cf4fa95'},
'web':{'package.json':'7ceb950b2bb96722e0df044bf21520f91a6502881db8042a4b2b11203119a566','package-lock.json':'d3ff9021bc9c248ef5217de3cddcebf5127497e32ee47768b1ab01c1461d4167'}}
def verify(repo,bundle,report,stage):
    for app,hashes in HASHES.items():
        src=bundle/'evidence/dependency-review'/app; dst=repo/app
        for n,h in hashes.items():
            if hashlib.sha256((src/n).read_bytes()).hexdigest()!=h: raise ValueError('CANDIDATE_HASH')
        if stage:
            g=graph(read(dst/'package-lock.json'),read(src/'package-lock.json'),read(dst/'package.json'),read(src/'package.json'))
            if g!=read(src/'graph.json'): raise ValueError('GRAPH_MISMATCH')
            if any(c['license'] not in ('MIT','ISC','Apache-2.0','BlueOak-1.0.0') or c['install_script'] for c in g['changes']): raise ValueError('CHANGE_METADATA')
            dump(report/(app+'-graph.json'),g)
            for n in hashes: (dst/n).write_bytes((src/n).read_bytes())
        for n,h in hashes.items():
            if hashlib.sha256((dst/n).read_bytes()).hexdigest()!=h: raise ValueError('STAGED_HASH')
    print('AF08 exact candidate lockfiles and manifests: PASS',flush=True)
if __name__=='__main__':
    verify(*(pathlib.Path(v) for v in sys.argv[1:4]),sys.argv[4]=='stage')
