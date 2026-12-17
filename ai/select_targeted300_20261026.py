"""Select 300 short train-only reviews, excluding previous direct audits and holdout hashes."""
import json
import random
import re
from pathlib import Path
from ai.select_focused_train_audit_20261026 import norm

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
OUT=ROOT/'artifacts/targeted300_train_audit_20261026'


def main():
    rows=list(map(json.loads,(DATA/'train.jsonl').read_text(encoding='utf-8').splitlines()))
    aspects=json.loads((DATA/'manifest.json').read_text(encoding='utf-8'))['aspects']
    previous=list(map(json.loads,(ROOT/'artifacts/focused_repair_colab_20261026/delta/audit_192.jsonl').read_text(encoding='utf-8').splitlines()))
    seen={r['id'] for r in previous};seen_hash={r['text_hash'] for r in previous}
    heldout=set()
    for split in ('validation','test'):
        for line in (DATA/f'{split}.jsonl').read_text(encoding='utf-8').splitlines():heldout.add(json.loads(line)['text_hash'])
    rng=random.Random(261026);rng.shuffle(rows)
    blocked_hashes=heldout|seen_hash
    pool=[r for r in rows if r['id'] not in seen and r['text_hash'] not in blocked_hashes and len(r['text'])<=220]
    selected=[]
    def add(r,aspect,family):
        if r['id'] in seen or r['text_hash'] in seen_hash:return False
        selected.append({'index':len(selected),'id':r['id'],'source':r['source'],'aspect':aspect,'family':family,
            'text':r['text'],'text_hash':r['text_hash'],'current_label':r['labels'][aspects.index(aspect)],
            'original_labels':r.get('original_labels')})
        seen.add(r['id']);seen_hash.add(r['text_hash']);return True
    families=[('tolerance',r'\b(khong|ko|k|chua)\b.{0,18}(kich ung|di ung|phan ung phu|len mun|bi gi)'),
        ('adverse',r'\b(xot|cay mat|nong mat|cham chich|ngua|man do|kich ung|di ung)\b'),
        ('not_observed',r'(chua (dung|xai|su dung)|chua biet|hy vong|hi vong|khong biet).*(kich ung|di ung|hop)'),
        ('claim_only',r'\b(lanh tinh|an toan)\b'),
        ('texture',r'\b(nang mat|kho chiu|bi da|bet rit|von cuc|bit tac)\b'),
        ('baseline_effect',r'(da (dau )?mun|phuc hoi|giam mun|ngung dung|tri mun)')]
    for family,pattern in families:
        candidates=[r for r in pool if r['source']=='skincare' and re.search(pattern,norm(r['text']))]
        count=0
        # Round-robin over existing labels reduces selection of only the dominant class.
        buckets={y:[r for r in candidates if r['labels'][aspects.index('skin_reaction')]==y] for y in (-100,0,1,2,3)}
        while count<30 and any(buckets.values()):
            for y in (-100,0,1,2,3):
                if buckets[y] and count<30:
                    if add(buckets[y].pop(),'skin_reaction',family):count+=1
        assert count==30,(family,count)
    service=[r for r in pool if r['source']=='vicloabsa']
    count=0
    for y in (2,1,0,3):
        candidates=[r for r in service if r['labels'][aspects.index('service_combined')]==y]
        for r in candidates[:30]:
            if add(r,'service_combined','service_class_'+str(y)):count+=1
    for r in service:
        if count==120:break
        if add(r,'service_combined','service_fill'):count+=1
    assert len(selected)==300 and count==120
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/'selected.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in selected),encoding='utf-8')
    print('Selected 180 skincare + 120 ViClo train reviews; excluded prior192 and exact heldout hashes.')


if __name__=='__main__':main()
