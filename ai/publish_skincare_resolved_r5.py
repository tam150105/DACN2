"""Publish resolved/replacement drafts with migration metadata and no confirmations."""
import hashlib
import argparse
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_resolved_r5_20261025'
DEST=ROOT/'frontend/public/annotation/skincare15000-r5'

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--revision',choices=['r5','r6','r7'],default='r5')
    revision=parser.parse_args().revision
    source=ROOT/f'data/processed/skincare_15000_resolved_{revision}_20261025'
    dest=ROOT/f'frontend/public/annotation/skincare15000-{revision}'
    if dest.exists():raise FileExistsError('Preserve revisions')
    rows=[json.loads(l) for l in (source/'resolved_15000.jsonl').read_text(encoding='utf-8').splitlines()]
    assert len(rows)==15000 and all('uncertain' not in r['labels'].values() for r in rows)
    dest.mkdir(parents=True)
    for n,start in enumerate(range(0,15000,500),1):
        meta={'schema_version':1,'dataset_id':f'skincare15000-{revision}-batch{n:02d}-20261025','taxonomy':'skincare-v1',
            'revision_summary':f'Bản {revision} · đã xử lý phân xử và thay câu khó từ raw · nhãn trợ lý, chưa phải gold'}
        data=[];draft=[]
        for r in rows[start:start+500]:
            item={k:r[k] for k in ['pilot_id','text_hash','content','product_name','group']}
            data.append({**item,'labels':{},'reviewed':False})
            decisions=r.get('r5_decisions',{})
            evidence=[]
            for a,e in r.get('rule_evidence_v2',{}).items():
                if e.get('normalized_quotes'):evidence.append(a+': '+'; '.join(e['normalized_quotes']))
                if e.get('explanation'):evidence.append(a+': '+e['explanation'])
            for a,e in decisions.items():
                evidence.append(a+': '+e['decision']+ (' — '+'; '.join(e.get('normalized_quotes',[])) if e.get('normalized_quotes') else ''))
            notes='Trợ lý đã xử lý bằng quy tắc theo ngữ cảnh; không phải xác nhận của người gán độc lập.\n'
            if r.get('replaces_id'):
                notes+=f"Thay {r['replaces_id']} (câu gốc giữ riêng), raw dòng {r['raw_provenance']['raw_row']}; cùng nhóm sản phẩm.\n"
            else:notes+='Giữ nội dung gốc; chỉ sửa các ô phân xử.\n'
            if r.get('assistant_targeted_review'):notes+=r['assistant_targeted_review']['reason']+'\n'
            notes+='Chưa train, chưa gán gold.'
            draft.append({**item,'labels':r['labels'],'notes':notes,'evidence':'\n'.join(evidence),
                'label_origin':'ai_draft','draft_id':f'skincare15000-{revision}-20261025','reviewed':False,'reviewer':'',
                'gold':False,'eligible_for_training':False})
        for prefix,records in [('data',data),('draft',draft)]:
            (dest/f'{prefix}_{n:02d}.json').write_text(json.dumps({**meta,'records':records},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    manifest={'source':str(source),'rows':15000,'batches':30,
        'files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(dest.glob('*.json'))}}
    (dest/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Published {revision}: 30 x 500; prior revisions untouched.')

if __name__=='__main__':main()
