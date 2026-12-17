"""Safer partial-label candidate revision, not a frozen 20k train snapshot."""
import hashlib
import json
import random
import re
from collections import Counter
from pathlib import Path
from ai.repair_skincare_r8 import ASPECTS,SCOPES,normal

ROOT=Path(__file__).resolve().parents[1]
R9=ROOT/'data/processed/skincare_15000_context_r9_20261025'
OUT=ROOT/'data/processed/skincare_15000_context_r10_20261025'

def lines(path):return [json.loads(l) for l in path.read_text(encoding='utf-8').splitlines()]

def main():
    if OUT.exists():raise FileExistsError('Preserve prior revisions')
    rows=lines(R9/'context_15000.jsonl')
    old={r['pilot_id']:r for r in lines(ROOT/'data/processed/skincare_15000_resolved_r7_20261025/resolved_15000.jsonl')}
    sample=lines(R9/'fresh_audit_50.jsonl');decisions=json.loads((R9/'fresh_audit_decisions.json').read_text(encoding='utf-8'))
    assert len(sample)==len(decisions['codes'])==50
    direct={}
    for n,(r,code) in enumerate(zip(sample,decisions['codes']),1):
        direct[r['pilot_id']]={'labels':dict(zip(ASPECTS,[decisions['codebook'][c] for c in code])),
            'note':decisions['notes'].get(str(n),'Assistant directly read complete r9 fresh-sample text. Not independent human gold.')}
    output=[]
    for r in rows:
        new={**r,'labels':dict(r['labels']),'partial_mask_reasons':{}}
        if r['pilot_id'] in direct:
            new['labels']=direct[r['pilot_id']]['labels']
            new['assistant_development_review']={'note':direct[r['pilot_id']]['note'],'independent_human_gold':False}
        elif not r.get('assistant_development_review') and not r['excluded_pending_content_review']:
            text=normal(r['r8_body']+' '+' '.join(v for k,v in r['r8_fields']))
            for a in ASPECTS:
                value=new['labels'][a]
                if value=='uncertain':continue
                reason=None
                scope=text
                if a=='skin_suitability':scope=re.sub(r'hỗn hợp|kết hợp|trường hợp|hợp lý|hợp lí|phù hợp với giá tiền',' ',scope)
                if a=='price':scope=re.sub(r'đánh giá|dánh giá|buôn may bán đắt',' ',scope)
                if a=='packing':scope=re.sub(r'mụn bọc',' ',scope)
                if value!=old[r['pilot_id']]['labels'][a]:reason='revision_disagreement_not_independently_adjudicated'
                if value=='not_mentioned' and re.search(r'\b(?:'+SCOPES[a]+r')\b',scope):
                    reason='scope_present_absence_not_proven'
                if a=='skincare_effectiveness' and value=='not_mentioned' and re.search(r'chưa|hy vọng|hi vọng|mong|nếu.{0,8}?(?:xài|dùng)|mới dùng|lần đầu|lão hoá|lão hóa',scope):
                    reason='use_or_effect_context_needs_review'
                if value in ['positive','negative']:
                    support=[h for h in r['r8_evidence'][a]['hits'] if h['class']==value]
                    if not support:reason='sentiment_without_saved_scoped_evidence'
                if reason:
                    new['labels'][a]='uncertain';new['partial_mask_reasons'][a]=reason
        new['inspection_codes']={a:(['not_mentioned','negative','neutral','positive'].index(v) if v!='uncertain' and not new['excluded_pending_content_review'] else -100) for a,v in new['labels'].items()}
        new['eligible_for_training']=False;new['gold']=False;new['reviewed']=False
        new['status']='r10_partial_labels_not_accepted_for_training'
        output.append(new)
    OUT.mkdir(parents=True)
    def save(name,records):(OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in records),encoding='utf-8')
    save('context_15000.jsonl',output)
    excluded=[r for r in output if r['excluded_pending_content_review']]
    save('content_quarantine.jsonl',excluded)
    active=[r for r in output if not r['excluded_pending_content_review']]
    save('non_quarantined_candidates.jsonl',active)
    save('cell_review_queue.jsonl',[r for r in active if 'uncertain' in r['labels'].values()])
    save('masked_labels_inspection.jsonl',[{'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],'labels':r['inspection_codes'],'excluded':r['excluded_pending_content_review'],'eligible_for_training':False} for r in output])
    dev_ids={r['pilot_id'] for r in output if r.get('assistant_development_review')}
    final_sample=random.Random(20261028).sample([r for r in active if r['pilot_id'] not in dev_ids],25)
    for i,r in enumerate(final_sample,1):r['final_audit_number']=i
    save('final_fresh_audit_25.jsonl',final_sample)
    report={'revision':'r10','rows':15000,'content_quarantine_rows':len(excluded),'non_quarantined_rows':len(active),
        'non_quarantined_rows_with_masked_cells':sum('uncertain' in r['labels'].values() for r in active),
        'masked_cells_non_quarantined':sum(v=='uncertain' for r in active for v in r['labels'].values()),
        'assistant_development_reviewed_rows':len(dev_ids),'independent_human_gold':False,
        'new_replacements_selected':0,'training_started':False,'snapshot_20000_frozen':False,
        'quality_gate':'NOT_READY_TO_FREEZE_20000','source_sha256':hashlib.sha256((R9/'context_15000.jsonl').read_bytes()).hexdigest(),
        'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'limitations':['Agreement across revisions is a screening condition, not measured accuracy or gold confirmation.',
          'Unknown cells retain -100; quarantined rows have all inspection cells masked.',
          'No public validation/test labels were used or changed. Candidate identities/texts are retained.',
          'Same-assistant direct review is explicitly distinguished from independent human gold.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
