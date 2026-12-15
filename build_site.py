"""Project exact finite games and their independently checked dual witnesses."""
import copy
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parent
SITE=ROOT/'site'
(SITE/'cases').mkdir(exist_ok=True,parents=True)
original=json.loads((ROOT/'first-run/results.json').read_text())
validation=json.loads((ROOT/'first-run/independent-validation.json').read_text())
assert validation['state']=='passed'
proofs={(x['case_id'],x['signal']):x for x in validation['full_and_subset_dual_certificates']}
index=[]
for saved in original['cases']:
    record=copy.deepcopy(saved)
    for signal in record['signals']:
        signal['certificate']=proofs[(record['id'],signal['signal'])]
    body=(json.dumps(record,separators=(',',':'))+'\n').encode()
    file=SITE/'cases'/f"{record['id']}.json";file.write_bytes(body)
    index.append({k:record[k] for k in ['id','prior_indices','channel','safe_utility','retention','primary_delta']} | {'sha256':hashlib.sha256(body).hexdigest(),'file':str(file.relative_to(SITE))})
metadata={'cases':index,'summary':original['summary'],'controls':json.loads((ROOT/'CONTROL_SUMMARY.json').read_text()),
          'channels':json.loads((ROOT/'PROTOCOL.json').read_text())['channels'],
          'protocol_sha256':original['protocol_sha256'],'examples':{'first_gain':'0060','largest_gain':'0200','perfect_reveal':'0016','safe_menu':'0063'},
          'scope':'Authored finite utility menus; not universal rational fairness, a learned classifier, or operational decisions for actual people.'}
(SITE/'index.json').write_text(json.dumps(metadata,separators=(',',':'))+'\n')
shell=(ROOT/'templates/page.html').read_text().rsplit('</main>',1)[0]+'</main>\n'
(SITE/'index.html').write_text(shell+(ROOT/'templates/editor.html').read_text()+'<script type="module" src="app.js"></script></body></html>\n')
(SITE/'.nojekyll').write_text('')
print(json.dumps({'cases':len(index),'signal_certificates':len(proofs)}))
