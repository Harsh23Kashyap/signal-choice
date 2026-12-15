import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parent
original=json.loads((ROOT/'first-run/results.json').read_text())
validation=json.loads((ROOT/'first-run/independent-validation.json').read_text())
index=json.loads((ROOT/'site/index.json').read_text())
assert index['summary']==original['summary'] and len(index['cases'])==840
assert index['channels']==json.loads((ROOT/'PROTOCOL.json').read_text())['channels']
certs={(r['case_id'],r['signal']):r for r in validation['full_and_subset_dual_certificates']}
signals=0
for saved,row in zip(original['cases'],index['cases']):
    body=(ROOT/'site'/row['file']).read_bytes()
    assert hashlib.sha256(body).hexdigest()==row['sha256']
    projected=json.loads(body)
    for signal in projected['signals']:
        certificate=signal.pop('certificate')
        assert certificate==certs[(projected['id'],signal['signal'])]
        signals+=1
    assert projected==saved
    for name in ['id','prior_indices','channel','safe_utility','retention','primary_delta']:assert row[name]==saved[name]
seal=json.loads((ROOT/'SCIENTIFIC_SEAL.json').read_text())['files']
for name,digest in seal.items():assert hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==digest
print(json.dumps({'state':'passed','cases_exact':840,'signal_certificates_exact':signals,'original_scientific_seals_unchanged':len(seal)}))
