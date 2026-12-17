"""Lock a random training-candidate audit plus a separate rare-class supplement."""
import hashlib
import json
import random
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_resolved_r7_20261025/resolved_15000.jsonl'
OUT=ROOT/'artifacts/skincare_r7_semantic_audit_20261025'

def main():
    if OUT.exists():raise FileExistsError('Preserve locked audit selection')
    rows=[json.loads(l) for l in SOURCE.read_text(encoding='utf-8').splitlines()]
    rng=random.Random(20261025)
    random_rows=rng.sample(rows,300)
    seen={r['pilot_id'] for r in random_rows};extra=[]
    # Three independently sampled examples per aspect/class where available.
    # Keep this supplement separate from the random sample in every statistic.
    for aspect in rows[0]['labels']:
        for value in ['negative','neutral']:
            pool=[r for r in rows if r['labels'][aspect]==value and r['pilot_id'] not in seen]
            for r in rng.sample(pool,min(3,len(pool))):
                seen.add(r['pilot_id']);extra.append({**r,'audit_target':f'{aspect}:{value}'})
    OUT.mkdir(parents=True)
    selected=[{**r,'audit_part':'random300'} for r in random_rows]+[{**r,'audit_part':'rare_supplement'} for r in extra]
    for i,r in enumerate(selected,1):r['audit_number']=i
    (OUT/'selection.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in selected),encoding='utf-8')
    meta={'seed':20261025,'random_rows':300,'rare_supplement_rows':len(extra),'source_sha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
        'classes':['not_mentioned','negative','neutral','positive'],'aspect_order':list(rows[0]['labels']),
        'limitations':'Assistant semantic inspection of assistant-generated training labels, not independent human gold or model evaluation.'}
    (OUT/'selection_manifest.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(meta,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
