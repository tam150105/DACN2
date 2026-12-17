"""Select train-only examples by error family; this does not assign labels."""
import json
import re
import unicodedata
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/focused_train_audit_20261026'
DATA=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'


def norm(text):
    return ''.join(c for c in unicodedata.normalize('NFD',text.lower().replace('đ','d')) if unicodedata.category(c)!='Mn')


def main(additional=False):
    rows=[json.loads(x) for x in (DATA/'train.jsonl').read_text(encoding='utf-8').splitlines()]
    aspects=json.loads((DATA/'manifest.json').read_text(encoding='utf-8'))['aspects']
    families=[
        ('lipstick','shipping','received',r'(moi|da) nhan (duoc )?hang'),
        ('lipstick','shipping','correct_complete',r'giao (du|dung)|ship (du|dung)'),
        ('lipstick','shipping','delay_acceptance',r'(lau|cham).*(khong sao|ko sao|thong cam|chap nhan|thoi)'),
        ('lipstick','shipping','shipping_mixed',r'(lau|cham).*(shipper|shipper|nhiet tinh|de thuong)|giao.*nhanh.*(mop|meo|vo)'),
        ('lipstick','shipping','missing_speed',r'(giao hang nhanh|giao nhanh|ve nhanh)'),
        ('lipstick','shipping','shortage_wrong',r'giao (thieu|nham)|ship (thieu|nham)'),
        ('skincare','skin_reaction','explicit_no_reaction',r'(khong|ko|k|chua).{0,25}(kich ung|di ung|phan ung phu|day mun)'),
        ('skincare','skin_reaction','adverse_sensation',r'(xot|cay mat|nong mat|nong rat|bi rat|cham chich)'),
        ('skincare','skin_reaction','not_observed',r'(chua (dung|xai|su dung)|chua biet|hy vong|hi vong).*(kich ung|di ung)'),
        ('skincare','skin_reaction','generic_mild',r'(lanh tinh|an toan)'),
        ('skincare','skin_reaction','texture_confusion',r'(nang mat|kho chiu|bet rit|bi da|bi mat)'),
        ('skincare','skin_reaction','baseline_effect',r'(da (dau )?mun|da bi kich ung|phuc hoi|giam mun|ngung dung)'),
    ]
    selected=[];seen=set()
    if additional:
        seen={r['id'] for r in map(json.loads,(OUT/'selected_train_cases.jsonl').read_text(encoding='utf-8').splitlines())}
    for source,aspect,family,pattern in families:
        i=aspects.index(aspect)
        candidates=[r for r in rows if r['source']==source and r['id'] not in seen and re.search(pattern,norm(r['text']))]
        # Inspect label-diverse examples; avoid selecting only already-correct frequent classes.
        buckets={y:[r for r in candidates if r['labels'][i]==y] for y in (-100,0,1,2,3)}
        take=[]
        while len(take)<8 and any(buckets.values()):
            for y in (-100,0,1,2,3):
                if buckets[y] and len(take)<8:take.append(buckets[y].pop(0))
        for r in take:
            seen.add(r['id'])
            selected.append({'index':len(selected),'id':r['id'],'source':source,'aspect':aspect,'family':family,
                'text_hash':r['text_hash'],'text':r['text'],'current_label':r['labels'][i]})
    OUT.mkdir(exist_ok=True,parents=True)
    (OUT/('selected_additional_cases.jsonl' if additional else 'selected_train_cases.jsonl')).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in selected),encoding='utf-8')
    print('Selected',len(selected),'train reviews; no labels assigned.')


if __name__=='__main__':main()
