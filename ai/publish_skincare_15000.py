"""Publish isolated review batches; preserve all existing browser dataset IDs."""
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_rule_revision_v4_20261025'
DEST=ROOT/'frontend/public/annotation/skincare15000-r4'

def main():
    if DEST.exists():raise FileExistsError('Preserve published revisions')
    rows=[json.loads(line) for line in (SOURCE/'revised_15000.jsonl').read_text(encoding='utf-8').splitlines()]
    assert len(rows)==15000
    DEST.mkdir(parents=True)
    for n,start in enumerate(range(0,15000,500),1):
        dataset_id=f'skincare15000-r4-batch{n:02d}-20261025'
        data=[];draft=[]
        for r in rows[start:start+500]:
            base={k:r[k] for k in ['pilot_id','text_hash','content','product_name','group']}
            data.append({**base,'labels':{},'reviewed':False})
            evidence=[]
            for a,e in r['rule_evidence_v2'].items():
                if e['normalized_quotes']:evidence.append(a+': '+'; '.join(e['normalized_quotes']))
                if e.get('explanation'):evidence.append(a+': '+e['explanation'])
            notes='Nháp tự động theo bằng chứng, chưa được người xác nhận.\n'
            if r['content_qc_flags']:notes+='[QC nội dung] '+', '.join(r['content_qc_flags'])+'\n'
            notes+='; '.join(r['review_reasons'])
            if r['teacher_conflicts']:notes+='\nKhác teacher ở: '+', '.join(r['teacher_conflicts'])
            draft.append({**base,'labels':r['labels'],'notes':notes,'evidence':'\n'.join(evidence),
                'label_origin':'ai_draft','draft_id':'skincare15000-r4-20261025','reviewed':False,
                'reviewer':'','gold':False,'eligible_for_training':False})
        meta={'schema_version':1,'dataset_id':dataset_id,'taxonomy':'skincare-v1',
            'revision_summary':'15.000 review mới · nháp tự động chưa duyệt · không phải dữ liệu train đã chốt'}
        for prefix,records in [('data',data),('draft',draft)]:
            (DEST/f'{prefix}_{n:02d}.json').write_text(json.dumps({**meta,'records':records},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    manifest={'source':str(SOURCE),'rows':15000,'batches':30,'records_per_batch':500,
        'files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(DEST.glob('*.json'))}}
    (DEST/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Published {len(rows)} proposals in 30 isolated batches: {DEST}')

if __name__=='__main__':main()
