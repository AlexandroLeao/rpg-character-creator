"""Apply only the reviewed local candidate and stage preview adapter."""
import pathlib,sys,json,hashlib

def patch_api(s):
    anchor="app.disable('x-powered-by')\n"
    if s.count(anchor)!=1 or 'X-Content-Type-Options' in s: raise ValueError('API_PATCH_ANCHOR')
    return s.replace(anchor,anchor+"\n// Prevent MIME sniffing on all API responses, including errors.\napp.use((_req, res, next) => {\n  res.set('X-Content-Type-Options', 'nosniff')\n  next()\n})\n",1)

def git_blob(b): return hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()
def apply(repo,bundle,report):
    api=repo/'api/src/app.ts'; raw=api.read_bytes()
    if git_blob(raw)!='88ba4ee16dcf1e20ce67a1a3872f2a990910924f': raise ValueError('API_BASELINE')
    conf=repo/'web/vercel.json'
    if git_blob(conf.read_bytes())!='b7eb3fa157a99fe81ded9450adff320dc6cad39e': raise ValueError('VERCEL_BASELINE')
    patched=patch_api(raw.decode()).encode(); api.write_bytes(patched)
    preview=repo/'web/af08-preview.config.mjs'
    if preview.exists(): raise ValueError('PREVIEW_EXISTS')
    preview.write_bytes((bundle/'preview.config.mjs').read_bytes())
    (report/'candidate.json').write_text(json.dumps({'api_original_blob':git_blob(raw),'api_candidate_blob':git_blob(patched),'vercel_original_blob':git_blob(conf.read_bytes()),'preview_adapter_sha256':hashlib.sha256(preview.read_bytes()).hexdigest(),'scope':'temporary checkout only; Vercel header emulation, no rewrites'},indent=2)+'\n')
if __name__=='__main__':
    apply(*(pathlib.Path(x) for x in sys.argv[1:]))
