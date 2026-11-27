"""Collect downloaded Maven artifact hashes and declared license metadata; never execute jars."""
import hashlib, json, pathlib, sys, xml.etree.ElementTree as ET

root = pathlib.Path(sys.argv[1]).resolve()
out = pathlib.Path(sys.argv[2])
ns = {'m': 'http://maven.apache.org/POM/4.0.0'}

def digest(p):
    with p.open('rb') as f: return hashlib.file_digest(f, 'sha256').hexdigest()

parse_errors = {}

def metadata(p, seen=None):
    seen = set() if seen is None else seen
    if p in seen or not p.is_file(): return []
    seen.add(p)
    try:
        el = ET.parse(p).getroot()
    except ET.ParseError as exc:
        parse_errors[p.relative_to(root).as_posix()] = str(exc)
        return []
    licenses = [{'name': (n.findtext('m:name', '', ns)).strip(), 'url': (n.findtext('m:url', '', ns)).strip()} for n in el.findall('m:licenses/m:license', ns)]
    if licenses: return licenses
    parent = el.find('m:parent', ns)
    if parent is None: return []
    group, artifact, version = (parent.findtext('m:'+k, '', ns) for k in ('groupId','artifactId','version'))
    import re
    if not all(re.fullmatch(r'[A-Za-z0-9_.+\-]+', x) and '..' not in x for x in (group,artifact,version)): return []
    return metadata(root / group.replace('.', '/') / artifact / version / f'{artifact}-{version}.pom', seen)

files = []
for p in sorted(root.rglob('*')):
    if p.is_symlink(): raise SystemExit('Unexpected symlink in repository')
    if p.is_file() and p.suffix in ('.pom','.jar'):
        rel = p.relative_to(root).as_posix()
        if any(part.endswith('-SNAPSHOT') for part in p.relative_to(root).parts): raise SystemExit('Snapshot artifact')
        files.append({'path':rel,'bytes':p.stat().st_size,'sha256':digest(p),**({'declared_licenses':metadata(p)} if p.suffix=='.pom' else {})})
if not files or not any(x['path'].endswith('.jar') for x in files): raise SystemExit('No artifacts resolved')
out.write_text(json.dumps({'files':files,'pom_parse_errors':parse_errors,'jar_count':sum(x['path'].endswith('.jar') for x in files),'pom_count':sum(x['path'].endswith('.pom') for x in files),'missing_license_count':sum(x['path'].endswith('.pom') and not x['declared_licenses'] for x in files)},indent=2)+'\n')
print('AF09 Maven inventory:',len(files),'artifacts; license/advisory review pending')
