"""One complete, conservative weak-label pass. Not a human semantic audit."""
import copy
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

CLASSES=['not_mentioned','negative','neutral','positive']
RULES={
 'packing':{
  'positive':r'(?:đóng gói|gói hàng|bọc hàng|bọc|gói)[^.!?\n]{0,25}(?:cẩn thận|chắc chắn|kỹ|kĩ|chống sốc)',
  'negative':r'(?:đóng gói|gói hàng|bọc hàng|hộp)[^.!?\n]{0,25}(?:sơ sài|ẩu|rách|móp|bẩn|tệ)'},
 'shipping':{
  'positive':r'(?:giao hàng|ship|giao|nhận hàng)[^.!?\n]{0,18}(?:nhanh|đủ hàng|đúng mẫu)',
  'negative':r'(?:giao hàng|ship|giao|chuẩn bị hàng)[^.!?\n]{0,18}(?:lâu|chậm|thiếu hàng|sai mẫu)'},
 'price':{
  'positive':r'(?:giá|giá cả)[^.!?\n]{0,15}(?:rẻ|hời|hợp lý|hợp lí|phải chăng|bình dân)|(?:đáng tiền|hợp túi tiền)',
  'negative':r'(?:giá|giá cả)[^.!?\n]{0,15}(?:cao|đắt|chát)|(?:phí tiền|phí xiền|không đáng tiền)'},
 'smell':{
  'positive':r'(?:mùi|hương)[^.!?\n]{0,15}(?:thơm|dễ chịu)|thơm lắm',
  'negative':r'(?:mùi|hương)[^.!?\n]{0,15}(?:khó chịu|khó ngửi|kinh|hôi|không thích|k thơm)',
  'neutral':r'(?:không|ko|k) (?:có )?mùi|mùi hương\s*:\s*(?:không|ko|bình thường|nhẹ)'},
 'skincare_texture':{
  'positive':r'(?:thấm|thẩm thấu|tán)[^.!?\n]{0,12}(?:nhanh|tốt|dễ)|(?:không|ko|k) (?:bết dính|bết rít|nhờn rít)',
  'negative':r'(?:thấm|thẩm thấu)[^.!?\n]{0,12}(?:lâu|chậm)|(?:bị|rất|siêu|hơi) (?:bết dính|bết rít|vón cục|bí da)'},
 'skin_reaction':{
  'positive':r'(?:không|ko|k) (?:bị |gây )?(?:kích ứng|dị ứng|cay mắt|lên mụn)',
  'negative':r'(?:bị|gây|hơi) (?:kích ứng|dị ứng|cay mắt|ngứa|rát|châm chích)'},
 'skin_suitability':{
  'positive':r'(?:rất |khá |thấy )?hợp (?:với )?da (?:mình|tui|tôi)|(?:mình|tui|tôi)[^.!?\n]{0,18}(?:dùng|xài)[^.!?\n]{0,12}(?:thấy hợp|rất hợp)',
  'negative':r'(?:không|ko|k) (?:phù )?hợp (?:với )?da (?:mình|tui|tôi)'},
 'skincare_effectiveness':{
  'positive':r'(?:dưỡng ẩm|kiềm dầu|cấp ẩm|chống nắng)[^.!?\n]{0,12}(?:tốt|hiệu quả)|(?:dùng|xài)[^.!?\n]{0,30}(?:giảm mụn|mờ thâm|da sáng hơn|đỡ khô)',
  'negative':r'(?:không|ko|k) (?:thấy )?(?:hiệu quả|kiềm dầu|cải thiện|sáng da)'}
}


def support(cell):
    text=cell['content'];hits=[]
    for label,pattern in RULES[cell['aspect']].items():
        for m in re.finditer(pattern,text,re.I):
            prefix=text[max(0,m.start()-24):m.start()].lower()
            if re.search(r'hi vọng|hy vọng|mong|nghe|nếu|chưa|không|ko |k |chẳng',prefix):continue
            hits.append((label,text[m.start():m.end()]))
    labels={h[0] for h in hits}
    if len(labels)!=1:return None
    label=next(iter(labels))
    if label!=cell['r15_proposal']:return None
    return next(h[1] for h in hits if h[0]==label)


def run(root,output):
    root,output=Path(root),Path(output)
    if output.exists():raise FileExistsError('Preserve previous silver version')
    def read(p):return [json.loads(s) for s in p.read_text(encoding='utf-8').splitlines() if s.strip()]
    prev=root/'r15_silver_v1'
    rows=read(prev/'silver_review_snapshot.jsonl');rowmap={r['pilot_id']:r for r in rows}
    old=read(prev/'cell_ledger.jsonl')
    pending={(r['pilot_id'],r['aspect']) for r in old if r['after']=='uncertain'}
    if len(pending)!=17992:raise ValueError('Unexpected remaining cell version')
    cells=read(root/'r15_fast_review_v1/all_proposals.jsonl')
    decisions=[]
    hard={'truncated','mixed_or_multiple_targets','possible_nonreview','design_vs_protection','gift_or_damage_context'}
    for c in cells:
        key=(c['pilot_id'],c['aspect'])
        if key not in pending:continue
        r=rowmap[c['pilot_id']];reason='no_unambiguous_matching_evidence';quote=None
        if r.get('content_disposition')!='candidate':reason='content_excluded_or_pending'
        elif c['score']<.9 or c['margin']<.2:reason='score_or_margin_below_policy'
        elif hard.intersection(c['risk_flags']):reason='context_risk'
        else:quote=support(c)
        value='uncertain'
        if quote:
            value=c['r15_proposal'];reason='r15_agrees_with_explicit_phrase_weak_silver'
            r['labels'][c['aspect']]=value
            r['inspection_codes'][c['aspect']]=CLASSES.index(value)
            r['cell_weights'][c['aspect']]=.1
            r['label_sources'][c['aspect']]='r15_rule_supported_weak_silver'
            r['eligible_for_silver_experiment']=True
        decisions.append({'pilot_id':c['pilot_id'],'aspect':c['aspect'],'text_hash':c['text_hash'],
            'r15_proposal':c['r15_proposal'],'after':value,'reason':reason,'evidence':quote or '',
            'assistant_individually_read':False,'gold':False,'weight':.1 if quote else 0})
    if len(decisions)!=len(pending):raise ValueError('Incomplete one-pass coverage')
    output.mkdir(parents=True)
    def save(name,rr):(output/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rr),encoding='utf-8')
    save('silver_review_snapshot.jsonl',rows);save('fullpass_cell_ledger.jsonl',decisions)
    save('silver_experiment_candidates.jsonl',[r for r in rows if r['eligible_for_silver_experiment']])
    report={'requested_pending_cells':len(pending),'processed_cells':len(decisions),
        'new_weak_silver_cells':sum(d['after']!='uncertain' for d in decisions),
        'still_masked_input_cells':sum(d['after']=='uncertain' for d in decisions),
        'reasons':dict(Counter(d['reason'] for d in decisions)),
        'rows_with_any_new_labels_including_v1':sum(r['eligible_for_silver_experiment'] for r in rows),
        'training_started':False,'fullpass_is_automated_not_manual':True,
        'warning':'Rule agreement and teacher confidence do not establish correctness. Experimental weak silver weight .1; validation/test and original labels unchanged.',
        'previous_snapshot_sha256':hashlib.sha256((prev/'silver_review_snapshot.jsonl').read_bytes()).hexdigest()}
    (output/'summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    return report
