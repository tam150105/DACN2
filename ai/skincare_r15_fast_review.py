"""Risk triage of cached R15 proposals; no automatic label acceptance."""
import hashlib
import json
import random
import re
from collections import Counter
from pathlib import Path


def risks(c):
    t=c['content'].lower()
    flags=[]
    if c.get('teacher_input_truncated'): flags.append('truncated')
    if c['score']<.9 or c['margin']<.2: flags.append('low_score_or_margin')
    if re.search(r'chưa|chua|hy vọng|hi vọng|mong|không biết|k biết',t): flags.append('expectation_or_negation')
    if re.search(r'nhưng|tuy nhiên|còn loại|loại khác|trước.*dùng',t): flags.append('mixed_or_multiple_targets')
    if c['aspect']=='skincare_effectiveness' and re.search(r'thấm|thẩm thấu|kích ứng|hợp da',t): flags.append('effectiveness_boundary')
    if c['aspect']=='skin_suitability' and re.search(r'dành cho da|loại da|kích ứng',t): flags.append('suitability_boundary')
    if c['aspect']=='skin_reaction' and re.search(r'mụn|rát|ngứa|châm chích|dị ứng|kích ứng',t): flags.append('reaction_context')
    if c['aspect']=='packing' and re.search(r'bao bì|thiết kế|nhỏ gọn|sang trọng',t): flags.append('design_vs_protection')
    if c['aspect']=='shipping' and re.search(r'quà|gift|tặng|móp',t): flags.append('gift_or_damage_context')
    if re.search(r'toeic|flashcard|lời bài hát|tuyển dụng|liên hệ.*\d{8}',t): flags.append('possible_nonreview')
    return flags


def run(source, output, seed=20261101):
    source,output=Path(source),Path(output)
    raw=source.read_bytes()
    rows=[json.loads(s) for s in raw.decode('utf-8').splitlines() if s.strip()]
    if len({(r['pilot_id'],r['aspect']) for r in rows})!=len(rows): raise ValueError('Duplicate cells')
    if output.exists(): raise FileExistsError('Use a new PASS_ID; preserve previous review')
    result=[]
    for c in rows:
        if c['label']!='uncertain' or c['inspection_code']!=-100: raise ValueError('Expected pending cells')
        if c['r15_proposal'] not in ['not_mentioned','negative','neutral','positive']: raise ValueError('Invalid R15 label')
        flags=risks(c)
        result.append({**c,'risk_flags':flags,'triage':'needs_context_review' if flags else 'sample_check_pool',
            'label_source':'r15_cached_proposal_unaccepted','assistant_full_text_read':False,
            'reviewed':False,'gold':False,'eligible_for_training':False})
    output.mkdir(parents=True)
    def save(name,objects):
        (output/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in objects),encoding='utf-8')
    save('all_proposals.jsonl',result)
    save('flagged.jsonl',[r for r in result if r['risk_flags']])
    rng=random.Random(seed);sample=[]
    # Random checks in each aspect/class/triage group, not just low-confidence cases.
    for aspect in sorted({r['aspect'] for r in result}):
        for label in ['not_mentioned','negative','neutral','positive']:
            for triage in ['needs_context_review','sample_check_pool']:
                group=[r for r in result if (r['aspect'],r['r15_proposal'],r['triage'])==(aspect,label,triage)]
                sample.extend(rng.sample(group,min(5,len(group))))
    save('stratified_audit_sample.jsonl',sample)
    for aspect in sorted({r['aspect'] for r in result}):
        save(aspect+'_review.jsonl',sorted([r for r in result if r['aspect']==aspect],key=lambda r:(not bool(r['risk_flags']),r['margin'])))
    report={'cells_scanned':len(rows),'unique_reviews':len({r['pilot_id'] for r in rows}),
        'flagged_cells':sum(bool(r['risk_flags']) for r in result),'sample_cells':len(sample),
        'risk_counts':dict(Counter(f for r in result for f in r['risk_flags'])),
        'source_sha256':hashlib.sha256(raw).hexdigest(),'labels_accepted':0,
        'full_text_assistant_review_completed':False,'training_started':False,
        'warning':'Rule screening is not semantic review. Unflagged does not mean correct. All unknown labels stay -100.'}
    (output/'summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    return report
