"""Publish context drafts with uncertainty/QC visible and old edits preserved."""
import hashlib
import argparse
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_context_r8_20261025'
DEST=ROOT/'frontend/public/annotation/skincare15000-r8'

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--revision',choices=['r8','r9','r10','r11','r12','r13','r14','r15'],default='r15')
    revision=parser.parse_args().revision
    stage='adjudicated' if revision in ['r12','r13','r14','r15'] else 'context'
    source=ROOT/f'data/processed/skincare_15000_{stage}_{revision}_20261025'
    dest=ROOT/f'frontend/public/annotation/skincare15000-{revision}'
    if dest.exists():raise FileExistsError('Preserve published revision')
    rows=[json.loads(l) for l in (source/'context_15000.jsonl').read_text(encoding='utf-8').splitlines()]
    assert len(rows)==15000
    dest.mkdir(parents=True)
    for n,start in enumerate(range(0,len(rows),500),1):
        data=[];draft=[]
        for r in rows[start:start+500]:
            item={k:r[k] for k in ['pilot_id','content','text_hash','product_name','group']}
            if r.get('r12_content_decision',{}).get('redact_annotation_display'):
                item['content']='[Nội dung sao chép không thuộc review; đã ẩn khỏi giao diện. Dữ liệu gốc được giữ trong hồ sơ nội bộ.]'
                item['display_redacted']=True
            data.append({**item,'labels':{},'reviewed':False})
            notes=f'Bản {revision}: gán theo ngữ cảnh; ô chưa rõ giữ Phân xử/-100, chưa phải gold.\n'
            if r['excluded_pending_content_review']:
                notes+='[QC nội dung] Giữ riêng khỏi tập train, cần rà: '+json.dumps(r['content_qc_r8'],ensure_ascii=False)+'\n'
            if r.get('r12_content_decision'):
                notes+='Rà trực tiếp nội dung: '+r['r12_content_decision']['decision']+' — '+r['r12_content_decision']['reason']+'\n'
            notes+='; '.join(a+': '+v['decision'] for a,v in r['r8_evidence'].items() if r['labels'][a]=='uncertain')
            if r.get('partial_mask_reasons'):notes+='\n'+json.dumps(r['partial_mask_reasons'],ensure_ascii=False)
            if r.get('r13_mask_reasons'):notes+='\n'+json.dumps(r['r13_mask_reasons'],ensure_ascii=False)
            evidence='\n'.join(a+': '+'; '.join(h['quote'] for h in v['hits']) for a,v in r['r8_evidence'].items() if v['hits'])
            if r.get('assistant_development_review'):
                evidence+='\nRà trực tiếp của trợ lý: '+r['assistant_development_review']['note']
            for a,v in r.get('r12_cell_decisions',{}).items():
                evidence+='\n'+a+': '+v['reason']+' — '+ '; '.join(v.get('quotes',[v.get('quote','')]))
            if r.get('r13_targeted_cell_review'):
                evidence+='\nRà trực tiếp khía cạnh '+r['r13_targeted_cell_review']['aspect']+': '+r['r13_targeted_cell_review']['note']
            for review in r.get('r14_direct_reviews',[]):
                evidence+='\nR14 — '+review['aspect']+' → '+review['after']+': '+review['note']
            if r.get('r14_content_hold'):
                notes+='\nR14 kiểm tra nội dung: '+r['r14_content_hold']['reason']
            if r.get('r15_queue_pass_complete'):
                notes+='\nR15: Đã xử lý mọi ô trong hàng đợi của câu này. Đề xuất bằng quy tắc có rà mẫu; không phải gold. Ô mơ hồ giữ -100.\n'
            for a,v in r.get('r15_cell_decisions',{}).items():
                notes+='\nR15 '+a+' → '+v['after']+': '+v['reason']
                evidence+='\nR15 '+a+': '+ '; '.join(h['quote'] for h in v.get('evidence_normalized',[]))
                if v.get('audit_note'):evidence+=' — Rà trực tiếp: '+v['audit_note']
            draft.append({**item,'labels':r['labels'],'notes':notes,'evidence':evidence[:19000],
                'label_origin':'ai_draft','draft_id':f'skincare15000-{revision}-20261025','reviewed':False,'reviewer':'',
                'gold':False,'eligible_for_training':False})
        meta={'schema_version':1,'dataset_id':f'skincare15000-{revision}-batch{n:02d}-20261025','taxonomy':'skincare-v1',
            'revision_summary':('r15 · đã xử lý toàn bộ hàng đợi 3.651 câu · nhãn nháp, ô mơ hồ giữ -100' if revision=='r15' else f'{revision} · đã tách nội dung nghi rác · giữ ô mơ hồ, chưa chốt dữ liệu train')}
        for prefix,records in [('data',data),('draft',draft)]:
            (dest/f'{prefix}_{n:02d}.json').write_text(json.dumps({**meta,'records':records},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    (dest/'manifest.json').write_text(json.dumps({'rows':15000,'source':str(source),'files':{
        p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(dest.glob('*.json'))}},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Published {revision}: 30 batches; QC and unknown cells visible; no confirmations.')

if __name__=='__main__':main()
