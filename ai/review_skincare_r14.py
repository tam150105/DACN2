"""Versioned assistant development review, never automatic gold confirmation.

Directly reviewed targets are recorded separately from narrow pending-efficacy
proposals. Unknown cells outside supported cases remain masked.
"""
import hashlib
import argparse
import json
import random
import re
import unicodedata
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_adjudicated_r13_20261025'
AUDIT=ROOT/'artifacts/skincare_r14_review_20261025'
OUT=ROOT/'data/processed/skincare_15000_adjudicated_r14_20261025'
CLASSES=['not_mentioned','negative','neutral','positive']

def read(path):
    return [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines()]

def write(path,rows):
    path.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')

def pending_effect_proposal(text):
    """Requires explicit pending EFFECT, not generic praise or not-yet-used alone."""
    s=unicodedata.normalize('NFC',text.lower())
    if len(s)>400:return None
    if re.search(r'lần trước|loại (?:cũ|khác)|phiên bản cũ|trước đây|hồi trước|dùng chung|kết hợp|nhưng|tuy nhiên',s):return None
    # Avoid propagating a future/past or polarity conflict into neutral.
    if re.search(r'(?:hiệu quả|tác dụng).{0,12}(?:tốt|rất tốt|tuyệt|kém)|(?:không|ko|k|chả) (?:có )?(?:tác dụng|hiệu quả)|(?:giảm|đỡ|bớt|mờ|cải thiện).{0,12}(?:mụn|thâm|nám|da|rõ)|(?:dưỡng|cấp|giữ) ẩm (?:tốt|ổn)|da (?:sáng|mịn|căng).{0,8}(?:hơn|rõ)',s):return None
    # Never connect "Dành cho da:chưa biết" through a smell field to purpose.
    s=re.sub(r'\s+(?=(?:mùi hương|hương thơm|dành cho da|công dụng|lợi ích|làm đẹp|bao bì|hiệu quả dưỡng ẩm|khả năng thẩm thấu):)','\n',s)
    match=re.search(r'(?:chưa|chx) (?:biết|rõ|thấy rõ).{0,22}(?:hiệu quả|tác dụng|công dụng)|(?:hiệu quả|tác dụng|công dụng).{0,12}(?:chưa|chx) (?:biết|rõ)|(?:chưa|chx) (?:test|thử|đánh giá).{0,18}(?:hiệu quả|tác dụng)|(?:hiệu quả|tác dụng).{0,10}(?:chưa|chx) (?:test|thử|đánh giá)',s)
    if match:return {'label':'neutral','quote':match[0],'reason':'explicit_pending_effect_without_detected_conflicting_result'}
    return None

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--preview',action='store_true');args=parser.parse_args()
    if OUT.exists():raise FileExistsError('Preserve earlier generated revision')
    rows=read(SOURCE/'context_15000.jsonl');by_id={r['pilot_id']:r for r in rows}
    decisions=json.loads((AUDIT/'direct_decisions.json').read_text(encoding='utf-8'))
    direct=[];auto=[]

    def apply(row,aspect,label,note,method,number):
        assert label in CLASSES+['uncertain']
        event={'pilot_id':row['pilot_id'],'text_hash':row['text_hash'],'aspect':aspect,
               'before':row['labels'][aspect],'after':label,'note':note,'method':method,
               'review_number':number,'independent_human_gold':False}
        direct.append(event);row['labels'][aspect]=label
        row.setdefault('r14_direct_reviews',[]).append(event)

    queue=read(AUDIT/'direct_queue_120.jsonl')
    assert len(queue)==len(decisions['queue_codes_in_unknown_aspect_order'])==120
    for n,(original,codes) in enumerate(zip(queue,decisions['queue_codes_in_unknown_aspect_order']),1):
        row=by_id[original['pilot_id']];assert row['content']==original['content'] and row['text_hash']==original['text_hash']
        unknown=[a for a,v in original['labels'].items() if v=='uncertain']
        assert len(codes)==len(unknown),(n,unknown,codes)
        for a,code in zip(unknown,codes):
            apply(row,a,decisions['codebook'][code],decisions['queue_notes'].get(str(n),'Full review read; resolve only this uncertain aspect according to skincare-v1.'),'assistant_direct_unknown_cell_review',n)

    # Reproduce the exact 60 full-text effectiveness sample read in this session.
    remaining=read(SOURCE/'cell_review_queue.jsonl')[120:]
    pool=[r for r in remaining if r['labels']['skincare_effectiveness']=='uncertain']
    eff_sample=random.Random(1426).sample(pool,60)
    eff_codes=[3,3,2,3,0,2,2,1,0,3,2,3,0,3,0,0,0,0,4,0,0,3,0,2,0,0,3,1,2,0,4,2,3,2,0,2,2,0,0,2,2,4,2,4,0,4,2,4,0,0,2,0,2,3,1,3,2,4,0,0]
    eff_notes={5:'Smooth feel after applying is texture; night-cream category is not a concrete efficacy claim.',
        11:'Anti-aging stated as purpose; thin/smooth texture praise is not evidence of anti-aging.',
        16:'Fake-product accusation without efficacy evaluation; no effectiveness sentiment inferred.',
        19:'Past variant and current gift purchase cannot be merged into target efficacy.',
        31:'Gold and pink variants compared; preserve aggregate efficacy ambiguity.',
        42:'Climate-conditional mixed performance; keep masked.',
        44:'Good recovery and insufficient moisture within same head; mixed, keep masked.',
        46:'Gift cleanser and sunscreen tone-up referents unclear.',
        48:'Làm đẹp:dep is too vague; no concrete efficacy inferred.',
        54:'Explicit liked improved even tone/fading marks; delayed melasma effect is pending rather than adverse.',
        57:'No tone-up is a descriptive feature here, no dissatisfaction expressed.',
        58:'Oil control/moisture and absent tone-up differ; aggregate head remains masked.',
        60:'Concern about bubbles/texture/authenticity, not a concrete effect on skin.'}
    write(AUDIT/'effectiveness_direct_60.jsonl',[{'review_number':n,**r} for n,r in enumerate(eff_sample,1)])
    for n,(original,code) in enumerate(zip(eff_sample,eff_codes),1):
        apply(by_id[original['pilot_id']],'skincare_effectiveness',CLASSES[code] if code<4 else 'uncertain',eff_notes.get(n,'Full text read; distinguish stated purpose, observed result and general product praise.'),'assistant_direct_effectiveness_review',n)

    known=read(AUDIT/'known_label_audit_64.jsonl')
    assert len(known)==len(decisions['known_audit_target_codes'])==64
    for n,(original,code) in enumerate(zip(known,decisions['known_audit_target_codes']),1):
        row=by_id[original['pilot_id']];assert row['text_hash']==original['text_hash']
        apply(row,original['aspect'],CLASSES[code] if code<4 else 'uncertain',decisions['known_audit_notes'].get(str(n),'Target aspect checked against full review and skincare-v1; existing label supported.'),'assistant_stratified_known_label_audit',n)

    stratified=read(AUDIT/'stratified_unknown_120.jsonl')
    stratified_decisions=json.loads((AUDIT/'stratified_unknown_decisions.json').read_text(encoding='utf-8'))
    assert len(stratified)==len(stratified_decisions['target_codes'])==120
    for n,(original,code) in enumerate(zip(stratified,stratified_decisions['target_codes']),1):
        row=by_id[original['pilot_id']]
        assert row['content']==original['content'] and row['text_hash']==original['text_hash']
        assert row['labels'][original['aspect']]=='uncertain'
        apply(row,original['aspect'],CLASSES[code] if code<4 else 'uncertain',stratified_decisions['notes'].get(str(n),'Full text read for this target aspect; no polarity transferred from other heads.'),'assistant_stratified_unknown_cell_review',n)
    for pid,note in stratified_decisions['additional_content_holds'].items():
        row=by_id[pid];row['excluded_pending_content_review']=True
        row['content_qc_r8']={**row.get('content_qc_r8',{}),'r14_content_review':note}
        row['r14_content_hold']={'reason':note,'method':'assistant_direct_content_review','independent_human_gold':False}

    direct_ids={d['pilot_id'] for d in direct}
    for row in rows:
        if row['excluded_pending_content_review'] or row['pilot_id'] in direct_ids:continue
        if row['labels']['skincare_effectiveness']=='uncertain':
            proposal=pending_effect_proposal(row['content'])
            if proposal:
                event={'pilot_id':row['pilot_id'],'text_hash':row['text_hash'],'aspect':'skincare_effectiveness',
                    'before':'uncertain','after':proposal['label'],**proposal,
                    'method':'narrow_pending_effect_rule_proposal_not_direct_review','independent_human_gold':False}
                auto.append(event);row['labels']['skincare_effectiveness']=proposal['label'];row['r14_pending_effect_proposal']=event

    # A fresh post-rule sample is reviewed separately; no claimed accuracy on the
    # development cases from which the rules were written.
    write(AUDIT/'pending_rule_proposals.jsonl',auto)
    logged_sample=AUDIT/'pending_rule_full_review_11.jsonl'
    fresh=read(logged_sample) if logged_sample.exists() else random.Random(141414).sample(auto,min(24,len(auto)))
    write(AUDIT/'pending_rule_fresh_sample.jsonl',[{'audit_number':n,**r,'content':by_id[r['pilot_id']]['content']} for n,r in enumerate(fresh,1)])
    if args.preview:
        print(json.dumps({'direct_target_cells':len(direct),'pending_rule_proposals':len(auto),'fresh_audit_rows':len(fresh)}))
        return
    # Optional final decisions supplied after reading the fresh texts.
    audit_file=AUDIT/'pending_rule_fresh_decisions.json'
    if audit_file.exists():
        fresh_decisions=json.loads(audit_file.read_text(encoding='utf-8'))
        assert len(fresh)==len(fresh_decisions['target_codes'])
        for n,(original,code) in enumerate(zip(fresh,fresh_decisions['target_codes']),1):
            apply(by_id[original['pilot_id']],'skincare_effectiveness',CLASSES[code] if code<4 else 'uncertain',fresh_decisions.get('notes',{}).get(str(n),'Fresh full-text target review after rule freeze; development correction, not human gold.'),'assistant_post_rule_target_audit',n)

    OUT.mkdir(parents=True)
    for row in rows:
        row['inspection_codes']={a:CLASSES.index(v) if v!='uncertain' and not row['excluded_pending_content_review'] else -100 for a,v in row['labels'].items()}
        row['reviewed']=False;row['gold']=False;row['eligible_for_training']=False
        row['status']='r14_partial_labels_pending_quality_review'
    active=[r for r in rows if not r['excluded_pending_content_review']]
    queue=[r for r in active if 'uncertain' in r['labels'].values()]
    write(OUT/'context_15000.jsonl',rows);write(OUT/'non_quarantined_candidates.jsonl',active)
    write(OUT/'content_quarantine.jsonl',[r for r in rows if r['excluded_pending_content_review']])
    write(OUT/'cell_review_queue.jsonl',queue);write(OUT/'direct_cell_reviews.jsonl',direct)
    write(OUT/'pending_effect_proposals.jsonl',auto)
    write(OUT/'masked_labels_inspection.jsonl',[{'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],'labels':r['inspection_codes'],'excluded':r['excluded_pending_content_review'],'eligible_for_training':False} for r in rows])
    (OUT/'content_decisions_497.jsonl').write_bytes((SOURCE/'content_decisions_497.jsonl').read_bytes())
    prior={r['pilot_id']:r for r in read(SOURCE/'context_15000.jsonl')}
    transitions=Counter((prior[r['pilot_id']]['labels'][a],v) for r in rows for a,v in r['labels'].items() if prior[r['pilot_id']]['labels'][a]!=v)
    audit=[r for r in direct if r['method']=='assistant_stratified_known_label_audit']
    report={'revision':'r14','total_reviews_preserved':len(rows),'non_quarantined_candidates':len(active),
        'content_hold_rows':len(rows)-len(active),'directly_read_unknown_queue_reviews':120,'direct_effectiveness_supplement_reviews':60,
        'known_label_target_cells_audited':len(audit),'known_label_pre_correction_disagreements':sum(x['before']!=x['after'] for x in audit),
        'stratified_unknown_target_cells_directly_read':len(stratified),
        'distinct_reviews_directly_read':len({d['pilot_id'] for d in direct}),
        'new_content_holds':len(stratified_decisions['additional_content_holds']),
        'fresh_post_rule_target_cells_audited':len(fresh) if audit_file.exists() else 0,
        'pending_rule_proposals':len(auto),'pending_rule_proposals_directly_audited':len({r['pilot_id'] for r in fresh}&{r['pilot_id'] for r in auto}) if audit_file.exists() else 0,
        'remaining_rows_with_unknown_cells':len(queue),'remaining_unknown_cells':sum(v=='uncertain' for r in active for v in r['labels'].values()),
        'remaining_unknown_by_aspect':dict(Counter(a for r in active for a,v in r['labels'].items() if v=='uncertain')),
        'changed_cells':sum(transitions.values()),'label_transitions':{a+' -> '+b:n for (a,b),n in transitions.items()},
        'training_started':False,'snapshot_20000_frozen':False,'new_raw_replacements':0,'independent_human_gold':False,
        'quality_gate':'NOT_READY_FOR_FULL_EXPANSION_TRAIN',
        'source_sha256':hashlib.sha256((SOURCE/'context_15000.jsonl').read_bytes()).hexdigest(),
        'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'limitations':['Direct review is limited to logged texts/target aspects; not all 3865 reviews manually read.',
            'Known-label audit is stratified development inspection, not population accuracy or independent gold.',
            'Rules only propose explicit pending-effect neutral; unknowns elsewhere remain masked.',
            'No user edits, validation/test, checkpoint or train snapshot changed.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
