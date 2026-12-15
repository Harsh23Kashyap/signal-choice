import hashlib
import json
from pathlib import Path
import sys

root=Path(__file__).resolve().parent
fresh=root/(sys.argv[1] if len(sys.argv)>1 else 'ci-fresh')
comparisons=[]
for filename in ['results.json','independent-validation.json']:
    saved=(root/'first-run'/filename).read_bytes()
    actual=(fresh/filename).read_bytes()
    comparisons.append({'file':filename,'equal':saved==actual,'saved_sha256':hashlib.sha256(saved).hexdigest(),'fresh_sha256':hashlib.sha256(actual).hexdigest()})
receipt={'state':'passed' if all(x['equal'] for x in comparisons) else 'requires_investigation','files':comparisons,'scope':'Exact finite cohort and certificate equality, not universal fairness or real-data validation.'}
(fresh/'comparison.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(receipt))
if receipt['state']!='passed':raise SystemExit(1)
