"""Preserve direct-review uncertainty and apply the explicit 40-cell audit.

Reject unsupported absence proposals when a nonempty relevant form field or
unresolved product-condition cue exists. No new raw rows or train activation.
"""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
R11=ROOT/'data/processed/skincare_15000_context_r11_20261025'
R12=ROOT/'data/processed/skincare_15000_adjudicated_r12_20261025'
AUDIT=ROOT/'artifacts/skincare_r12_adjudication_20261025'
OUT=ROOT/'data/processed/skincare_15000_adjudicated_r13_20261025'

def read(path):return [json.loads(l) for l in path.read_text(encoding='utf-8').splitlines()]

def absence_needs_review(row,aspect):
    fields=row.get('r8_fields',[])
    relevant={
        'skincare_effectiveness':{'công dụng','lợi ích','dưỡng ẩm','hiệu quả dưỡng ẩm','làm dịu','làm sáng da','làm đẹp','nâng tone','nâng tông'},
        'skincare_texture':{'kết cấu','khả năng thẩm thấu','thấm nhanh','thẩm thấu'},
        'smell':{'mùi hương','mùi thơm','hương thơm'},
    }
    if any(k in relevant.get(aspect,set()) and v.strip() for k,v in fields):return True
    text=row['content'].lower()
    if aspect=='skin_suitability' and re.search(r'(?:rcm|recommend|khuyên).{0,20}?(?:da dầu|da khô|da nhạy cảm)',text):return True
    if aspect=='price' and re.search(r'flash\s*sale|giảm giá|mã giảm',text):return True
    if aspect=='packing' and re.search(r'nắp.{0,25}?(?:mảng bám|dơ|khui|bị mở)',text):return True
    return False

def main():
    if OUT.exists():raise FileExistsError('Preserve revisions')
    rows=read(R12/'context_15000.jsonl');old={r['pilot_id']:r for r in read(R11/'context_15000.jsonl')}
    sample=read(AUDIT/'fresh_cell_audit_40.jsonl');decisions=json.loads((AUDIT/'fresh_cell_audit_decisions.json').read_text(encoding='utf-8'))
    assert len(sample)==len(decisions['target_codes'])==40
    audits={r['pilot_id']:(r,decisions['codebook'][c]) for r,c in zip(sample,decisions['target_codes'])}
    guards=[];manual=[]
    for row in rows:
        prior=old[row['pilot_id']]
        for a,v in row['labels'].items():
            if prior['labels'][a]!='uncertain' or v=='uncertain':continue
            reason=None
            if prior.get('assistant_development_review') and not prior['excluded_pending_content_review']:
                reason='preserve_prior_direct_review_uncertainty'
            elif v=='not_mentioned' and absence_needs_review(row,a):reason='relevant_field_or_context_prevents_proven_absence'
            if reason:
                guards.append({'pilot_id':row['pilot_id'],'aspect':a,'before':v,'after':'uncertain','reason':reason})
                row['labels'][a]='uncertain'
                row.setdefault('r13_mask_reasons',{})[a]=reason
        if row['pilot_id'] in audits:
            audit,label=audits[row['pilot_id']];a=audit['aspect'];number=audit['audit_number']
            assert row['text_hash']==audit['text_hash'] and row['content']==audit['content']
            manual.append({'pilot_id':row['pilot_id'],'aspect':a,'before':row['labels'][a],'after':label,
                'note':decisions['notes'].get(str(number),'Assistant read complete review and adjudicated this target aspect.'),'independent_human_gold':False})
            row['labels'][a]=label
            row['r13_targeted_cell_review']=manual[-1]
        row['inspection_codes']={a:(['not_mentioned','negative','neutral','positive'].index(v) if v!='uncertain' and not row['excluded_pending_content_review'] else -100) for a,v in row['labels'].items()}
        row['reviewed']=False;row['gold']=False;row['eligible_for_training']=False;row['status']='r13_partial_labels_not_training_ready'
    OUT.mkdir(parents=True)
    def save(name,data):(OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in data),encoding='utf-8')
    save('context_15000.jsonl',rows);save('mask_guards.jsonl',guards);save('targeted_cell_reviews_40.jsonl',manual)
    active=[r for r in rows if not r['excluded_pending_content_review']]
    save('non_quarantined_candidates.jsonl',active)
    save('content_quarantine.jsonl',[r for r in rows if r['excluded_pending_content_review']])
    save('cell_review_queue.jsonl',[r for r in active if 'uncertain' in r['labels'].values()])
    save('masked_labels_inspection.jsonl',[{'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],'labels':r['inspection_codes'],'excluded':r['excluded_pending_content_review'],'eligible_for_training':False} for r in rows])
    (OUT/'content_decisions_497.jsonl').write_bytes((R12/'content_decisions_497.jsonl').read_bytes())
    resolved_old=sum(prior['labels'][a]=='uncertain' and r['labels'][a]!='uncertain' for r in rows if not (prior:=old[r['pilot_id']])['excluded_pending_content_review'] for a in r['labels'])
    report={'revision':'r13','total_reviews_preserved':15000,'qc_reviews_directly_inspected':497,
        'qc_dispositions':dict(Counter(r['r12_content_decision']['decision'] for r in rows if r.get('r12_content_decision'))),
        'prior_non_qc_queue_rows_processed':4999,'prior_non_qc_unknown_cells':6141,
        'net_unknown_cells_resolved_in_prior_non_qc':resolved_old,
        'target_aspects_directly_reviewed_in_new_sample':len(manual),'independent_human_gold':False,
        'non_quarantined_candidates':len(active),'remaining_content_hold_rows':15000-len(active),
        'remaining_non_qc_rows_with_unknown_cells':sum('uncertain' in r['labels'].values() for r in active),
        'remaining_non_qc_unknown_cells':sum(v=='uncertain' for r in active for v in r['labels'].values()),
        'mask_guard_reasons':dict(Counter(r['reason'] for r in guards)),
        'training_started':False,'snapshot_20000_frozen':False,'new_raw_replacements':0,
        'quality_gate':'NOT_READY_FOR_FULL_20000_TRAIN','source_sha256':hashlib.sha256((R12/'context_15000.jsonl').read_bytes()).hexdigest(),
        'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'limitations':['QC dispositions are direct assistant content decisions; this is not independent human gold.',
          'The 4999-row cell pass uses scoped rules and 40 directly reviewed target cells, not manual eight-aspect review of all 4999 texts.',
          'Pre-correction disagreements in the 40-cell supplement remain documented; corrected sample is development data, not a post-correction accuracy claim.',
          'Ambiguous/reference/mixed cells remain -100; accepted known labels and user edits are preserved.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
