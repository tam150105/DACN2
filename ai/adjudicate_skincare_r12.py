"""Apply explicit QC review and resolve only evidence-supported unknown cells.

Every source review is retained. No fresh raw replacements or automatic gold
confirmation. A full-QC disposition is distinct from a sentiment annotation.
"""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

from ai.skincare_r12_context_engine import repair,normal,ASPECTS,SCOPES

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_context_r11_20261025'
AUDIT=ROOT/'artifacts/skincare_r12_adjudication_20261025'
OUT=ROOT/'data/processed/skincare_15000_adjudicated_r12_20261025'

def read(path):return [json.loads(l) for l in path.read_text(encoding='utf-8').splitlines()]

def qc_decisions():
    rows=read(AUDIT/'qc_review_order_497.jsonl')
    data=json.loads((AUDIT/'qc_direct_decisions.json').read_text(encoding='utf-8'))
    result={}
    for b in data['batches']:
        for n in range(b['start'],b['end']+1):
            assert n not in result
            status='keep' if n in b['keep'] else 'language_hold' if n in b['language_hold'] else 'needs_context' if n in b['needs_context'] else b['default_for_remaining']
            r=rows[n-1];assert r['qc_review_number']==n
            result[r['pilot_id']]={'number':n,'decision':status,'text_hash':r['text_hash'],
                'reason':data['notes'].get(str(n),'Assistant read entire text: retain an actual product/transaction review.' if status=='keep' else 'Assistant read entire text: body is unrelated/copied/non-review, or outside the Vietnamese skincare review task.'),
                'redact_annotation_display':n in data.get('sensitive_display_numbers',[]),
                'independent_human_gold':False}
    assert len(result)==497
    return result

def resolve_cell(row,proposed,a):
    """No majority vote, softmax confidence or unknown->absent default."""
    text=normal(row['content']);body=proposed['r8_body'];value=proposed['labels'][a]
    details=proposed['r8_evidence'][a]
    if value=='uncertain':return None
    if details['decision'] in ['multiple_product_reference','mixed_use_timeline','mixed_polarity']:return None
    if a=='skincare_effectiveness':
        pending=re.search(r'\bchưa (?:dùng|xài|sử dụng|thử|sd)\b|chưa sử sụng|chưa khui|chưa bóc',text)
        observed=re.search(r'đã (?:sử dụng|dùng|xài).{0,25}?(?:thấy|hiệu quả)|da (?:sáng hơn|mịn hơn|cải thiện)|dùng (?:một|1) tháng',body)
        if pending and not observed:
            return 'neutral',{'reason':'explicit_not_used_pending_effect','quote':pending[0]}
    if value in ['positive','negative']:
        support=[h for h in details['hits'] if h['class']==value and len(h['quote'])<=70]
        opposite=[h for h in details['hits'] if h['class'] in ['positive','negative'] and h['class']!=value]
        if support and not opposite:
            # Context with a different product or time cannot be safely accepted
            # merely because one short phrase has the desired polarity.
            if re.search(r'(?:lần trước|loại trước|sản phẩm khác|loại khác|quảng cáo|nghe review)',body) and a in ASPECTS[:4]:return None
            return value,{'reason':'explicit_scoped_predicate_no_conflicting_polarity','quotes':list(dict.fromkeys(h['quote'] for h in support))[:4]}
    if value=='neutral':
        evidence=[h for h in details['hits'] if h['class']=='neutral']
        if evidence:return 'neutral',{'reason':'explicit_description_or_uncertainty','quotes':list(dict.fromkeys(h['quote'] for h in evidence))[:4]}
    if value=='not_mentioned':
        # Absence accepted only after checking both body and field values and
        # masking homographs. A scope cue keeps the cell pending.
        scope=body+' '+' '.join(v for k,v in proposed['r8_fields'])
        if a=='skin_suitability':scope=re.sub(r'hỗn hợp|kết hợp|trường hợp|hợp lý|hợp lí|phù hợp với giá tiền',' ',scope)
        if a=='price':scope=re.sub(r'đánh giá|buôn may bán đắt',' ',scope)
        if a=='packing':scope=re.sub(r'mụn bọc',' ',scope)
        if re.search(r'\b(?:'+SCOPES[a]+r')\b',scope):return None
        if a=='skincare_effectiveness' and re.search(r'chưa|hy vọng|hi vọng|mong|nếu.{0,10}?(?:dùng|xài)|lần đầu|lão hoá|lão hóa',scope):return None
        return 'not_mentioned',{'reason':'no_scope_after_body_and_field_check','quote':''}
    return None

def main():
    if OUT.exists():raise FileExistsError('Preserve revisions')
    rows=read(SOURCE/'context_15000.jsonl');qc=qc_decisions();results=[];cell_actions=[]
    qc_actions=[]
    for row in rows:
        new={**row,'labels':dict(row['labels']),'r12_cell_decisions':{}}
        disposition=qc.get(row['pilot_id'])
        if disposition:
            assert disposition['text_hash']==row['text_hash']
            new['r12_content_decision']=disposition;qc_actions.append({'pilot_id':row['pilot_id'],**disposition})
            new['excluded_pending_content_review']=disposition['decision']!='keep'
            new['content_qc_r8']={} if disposition['decision']=='keep' else {'r12_content_review':disposition['decision']}
        if not new['excluded_pending_content_review']:
            proposed=repair(row,content_review='keep' if disposition else None)
            for a,value in row['labels'].items():
                if value!='uncertain':continue
                decision=resolve_cell(row,proposed,a)
                if decision is None:continue
                label,evidence=decision
                new['labels'][a]=label;new['r12_cell_decisions'][a]={'label':label,**evidence}
                cell_actions.append({'pilot_id':row['pilot_id'],'text_hash':row['text_hash'],'aspect':a,'before':'uncertain','after':label,**evidence,'method':'assistant_authored_context_rules_not_direct_human_review'})
            new['r12_context_proposal']={a:proposed['labels'][a] for a in ASPECTS if new['labels'][a]=='uncertain'}
        new['inspection_codes']={a:(['not_mentioned','negative','neutral','positive'].index(v) if v!='uncertain' and not new['excluded_pending_content_review'] else -100) for a,v in new['labels'].items()}
        new['reviewed']=False;new['gold']=False;new['eligible_for_training']=False
        new['status']='r12_adjudication_pending_training_quality_gate'
        results.append(new)
    OUT.mkdir(parents=True)
    def save(name,data):(OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in data),encoding='utf-8')
    save('context_15000.jsonl',results);save('content_decisions_497.jsonl',qc_actions);save('cell_resolution_log.jsonl',cell_actions)
    active=[r for r in results if not r['excluded_pending_content_review']]
    save('non_quarantined_candidates.jsonl',active)
    save('content_quarantine.jsonl',[r for r in results if r['excluded_pending_content_review']])
    save('cell_review_queue.jsonl',[r for r in active if 'uncertain' in r['labels'].values()])
    save('masked_labels_inspection.jsonl',[{'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],'labels':r['inspection_codes'],'excluded':r['excluded_pending_content_review'],'eligible_for_training':False} for r in results])
    report={'revision':'r12','total_reviews_preserved':15000,'qc_reviews_directly_read_and_dispositioned':len(qc_actions),
        'qc_dispositions':dict(Counter(r['decision'] for r in qc_actions)),
        'prior_non_qc_queue_rows_processed':4999,'original_non_qc_unknown_cells':6141,
        'unknown_cells_resolved_by_context_rules':len(cell_actions),
        'resolved_cells_from_prior_non_qc':sum(a['pilot_id'] not in qc for a in cell_actions),
        'restored_review_cells_resolved':sum(a['pilot_id'] in qc for a in cell_actions),
        'non_quarantined_candidates':len(active),'remaining_content_hold_rows':15000-len(active),
        'remaining_non_qc_rows_with_unknown_cells':sum('uncertain' in r['labels'].values() for r in active),
        'remaining_non_qc_unknown_cells':sum(v=='uncertain' for r in active for v in r['labels'].values()),
        'new_raw_replacements':0,'independent_human_gold':False,'training_started':False,'snapshot_20000_frozen':False,
        'quality_gate':'PENDING_NEW_SAMPLE_NOT_TRAINING_READY',
        'source_sha256':hashlib.sha256((SOURCE/'context_15000.jsonl').read_bytes()).hexdigest(),
        'qc_decisions_sha256':hashlib.sha256((AUDIT/'qc_direct_decisions.json').read_bytes()).hexdigest(),
        'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'limitations':['497 content dispositions are direct assistant inspections, not independent human gold or eight-aspect confirmation.',
          'Cell resolutions on the 4999-row queue are automatic evidence-scoped proposals, not manual inspection of every full review.',
          'Hard/mixed/reference-ambiguous cells remain -100. Prior accepted known proposals are not automatically overwritten.',
          'No replacement reviews or public validation/test labels are used in this pass.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
