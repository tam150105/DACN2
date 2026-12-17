"""Verify downloaded inference chunks and publish isolated annotation drafts."""
import argparse
import hashlib
import json
import random
import shutil
import zipfile
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'artifacts/skincare35k_delta_20261108'
OUT=BASE/'teacher_selected_epoch2_pass1'
WEB=ROOT/'frontend/public/annotation/skincare35teacher-20261108'
ASPECTS=['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction','smell','price','packing','shipping']
VALUES=['not_mentioned','negative','neutral','positive','uncertain']

def sha(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2),encoding='utf-8')

def main(bundle):
    if OUT.exists():raise FileExistsError('Preserve imported inference evidence')
    source=[json.loads(s) for s in (BASE/'weak_drafts_10650.jsonl').read_text(encoding='utf-8').splitlines()]
    with zipfile.ZipFile(bundle) as z:
        names=z.namelist()
        assert all('/' not in n and '\\' not in n and n.endswith('.json') for n in names)
        provenance=json.loads(z.read('provenance.json'));contract=provenance['contract']
        signature=hashlib.sha256(json.dumps(contract,sort_keys=True).encode()).hexdigest()
        assert signature==provenance['signature']
        assert contract['input_sha256']==sha(BASE/'weak_drafts_10650.jsonl')
        assert contract['checkpoint'].endswith('/low_lr3e6_e3_retry2_v4_seed42/checkpoints/epoch_002')
        result=[]
        for name in sorted(n for n in names if n.startswith('chunk_')):
            chunk=json.loads(z.read(name));assert chunk['signature']==signature
            rows=chunk['records']
            assert chunk['identities']==[[r['pilot_id'],r['text_hash']] for r in rows]
            assert hashlib.sha256(json.dumps(rows,ensure_ascii=False,sort_keys=True).encode()).hexdigest()==chunk['records_sha256']
            result.extend(rows)
        summary=json.loads(z.read('summary.json'))
    assert len(result)==len(source)==summary['candidate_rows']==10650
    for before,after in zip(source,result):
        assert all(before[k]==after[k] for k in ('pilot_id','content','text_hash','group','product_name'))
        assert set(after['labels'])==set(ASPECTS)
        assert all(v in VALUES for v in after['labels'].values())
        assert all(after[k] is False for k in ('reviewed','gold','eligible_for_training'))
    OUT.mkdir();WEB.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(bundle,OUT/'review_bundle_10650.zip')
    for name in ('provenance.json','summary.json','review_sample_100.json'):
        with zipfile.ZipFile(bundle) as z:(OUT/name).write_bytes(z.read(name))
    (OUT/'teacher_results_10650.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in result),encoding='utf-8')
    for n,start in enumerate(range(0,len(result),500),1):
        rows=result[start:start+500];base={'schema_version':1,'dataset_id':f'skincare35teacher-{n:02d}-20261108','taxonomy':'skincare-v1'}
        data=[{k:r[k] for k in ('pilot_id','content','text_hash','product_name','group')} for r in rows]
        drafts=[{**r,'label_origin':'ai_draft','reviewed':False,'reviewer':'',
            'rule_evidence':r['evidence'],'evidence':json.dumps(r['evidence'],ensure_ascii=False)[:19000],
            'notes':'Nháp checkpoint epoch002 + quy tắc. Phân xử chưa được tự coi là không đề cập.'} for r in rows]
        for kind,records in [('data',data),('draft',drafts)]:write(WEB/f'{kind}_{n:02d}.json',{**base,'records':records})
    sample=random.Random(42).sample(result,100)
    write(OUT/'manual_full_review_sample_100.json',{'records':sample})
    analysis={'rows':10650,'fully_proposed_rows':sum('uncertain' not in r['labels'].values() for r in result),
        'rows_with_uncertain':sum('uncertain' in r['labels'].values() for r in result),
        'uncertain_cells':sum(v=='uncertain' for r in result for v in r['labels'].values()),
        'by_aspect':{a:dict(Counter(r['labels'][a] for r in result)) for a in ASPECTS},
        'review_reason_counts':dict(Counter(reason for r in result for reason in r['review_reasons'])),
        'provenance_verified':True,'classifier_sha256':contract['classifier_sha256'],
        'all_unreviewed':True,'training_started':False,'not_independent_accuracy':True,
        'bundle_sha256':sha(bundle)}
    write(OUT/'analysis.json',analysis)
    print(json.dumps({k:v for k,v in analysis.items() if k not in ('by_aspect','review_reason_counts')},indent=2))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('bundle',type=Path);main(p.parse_args().bundle)
