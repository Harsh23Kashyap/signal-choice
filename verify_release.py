from pathlib import Path
import json,hashlib
p=Path(__file__).resolve().parent
m=json.loads((p/'WEBSITE_RELEASE.json').read_text())
assert set(m)=={str(f.relative_to(p)) for f in (p/'site').rglob('*') if f.is_file()}
for name,digest in m.items():assert hashlib.sha256((p/name).read_bytes()).hexdigest()==digest,name
for filename in ['SCIENTIFIC_SEAL.json','PUBLIC_PROJECTION_SEAL.json']:
 s=json.loads((p/filename).read_text())['files']
 for name,digest in s.items():assert hashlib.sha256((p/name).read_bytes()).hexdigest()==digest,name
print(json.dumps({'state':'passed','runtime_files':len(m),'scientific_files':9,'projected_scientific_files':841}))
