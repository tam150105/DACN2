"""Resolve evidence-supported abstentions, retain difficult originals, select replacements.

This is assistant-authored automatic annotation, never independent human gold.
Hard reviews are not classified as spam merely because the rules cannot label them.
"""
import copy
import argparse
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

from ai import revise_skincare_15000 as base
from ai.draft_skincare_4220 import content_flags
from ai.prepare_skincare_evaluation import PrefixNearIndex, jsonlines
from ai.prepare_skincare_pilot import tokens

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_rule_revision_v4_20261025'
OUT=ROOT/'data/processed/skincare_15000_resolved_r5_20261025'
RAW_QC=ROOT/'data/raw/skincare_15000_deferred_r5_20261025'
CACHE=ROOT/'data/processed/skincare_20000_work_20261025'
BASE=ROOT/'data/processed/bamibert_skincare_coverage_v4_20261024'
ASPECTS=base.ASPECTS

# Extend only the new resolver process. The r4 files remain immutable.
base.RULES=copy.deepcopy(base.RULES)
ADDITIONS={
 'skincare_texture':{
  'positive':[r'(?:kết cấu|chất kem|thẩm thấu|thấm thấu)\s*:\s*(?:ok\w*|tốt|ổn|9/10|10/10)',r'không (?:để lại|có|bị|gây|quá).{0,15}?(?:nhờn rít|bết|vón|nặng mặt)',r'(?:nhanh|dễ) (?:thấm|thẩm thấu)',r'thẩm thấu (?:ok\w*|tốt)',r'(?:chất kem|kết cấu|kem).{0,8}?(?:mềm mịn|ẩm mịn|mỏng nhẹ)',r'(?:tán|thấm) (?:dễ|tốt|ổn|ok\w*)'],
  'negative':[r'(?:chất kem|kem).{0,8}?(?:bết|bí|dính)',r'(?:khó|chậm) (?:tán|thấm|thẩm thấu)',r'thẩm thấu\s*:\s*(?:ít|kém)',r'(?:hơi|rất|quá) (?:dính|nhờn|bết|bí)'],
  'neutral':[r'(?:chất kem|kết cấu|dạng)\s*:\s*(?:nước|sữa|gel|kem|lỏng|đặc|thạch)',r'(?:chất kem|kem) (?:hơi |khá )?(?:đặc|lỏng)',r'(?:finish|kết cấu) (?:mỏng|nhẹ)',r'chất (?:lỏng|đặc)'],
 },
 'skincare_effectiveness':{
  'positive':[r'(?:sử dụng|xài|dùng) (?:rất |khá )?hiệu quả',r'(?:rất|khá) hiệu quả',r'(?:da|mặt).{0,10}?(?:cải thiện|căng mượt|mướt|sáng mịn)',r'(?:hiệu quả|công dụng|dưỡng ẩm|cấp ẩm)\s*:?\s*(?:tạm ổn|ok\w*|ổn áp|khá tốt)',r'(?:kem chống nắng|chống nắng) dùng (?:rất )?(?:ưng|thích|tốt)',r'(?:nâng tone|nâng tông) (?:ổn|đẹp)',r'kiềm dầu (?:tốt|ổn|ok\w*)',r'cải thiện da (?:được|đc|rõ|chút)',r'(?:hiệu quả|tác dụng).{0,10}?(?:rõ|rất thích)'],
  'negative':[r'(?:vẫn|cứ) (?:khô|đổ dầu)',r'(?:chưa|không) thấy.{0,8}?(?:kháng viêm|cải thiện|giảm thâm|giảm mụn)',r'dưỡng ẩm.{0,12}?(?:không đủ|hơi kém)',r'không nâng (?:tone|tông).{0,8}?mà còn'],
  'neutral':[r'(?:hiệu quả|công dụng|tác dụng).{0,20}?(?:phải dùng|dùng thêm|thời gian|chưa|không rõ|sẽ đánh giá)',r'(?:dưỡng ẩm|cấp ẩm)\s*:\s*(?:dưỡng ẩm |cấp ẩm )?nhẹ',r'nâng (?:tone|tông)\s*:\s*có',r'(?:kem chống nắng|chống nắng|nâng tone|nâng tông|kiềm dầu)(?:\s|,|$)',r'(?:dưỡng ẩm|cấp ẩm) nhẹ',r'(?:nghe|xem) review.{0,20}?(?:hiệu quả|chống nắng)',r'làm dịu da\s*:.{0,25}?(?:thời gian|chưa|bt)'],
 },
 'skin_suitability':{
  'positive':[r'(?:phù |thích )?hợp (?:cho |với |vs )?(?:da|làn da|cá nhân)',r'(?:mình|mẹ|tôi|tui|em|dùng|xài) (?:rất |cũng |khá )?hợp',r'(?:dùng|xài) em này hợp',r'phù hợp với loại da\s*:\s*phù hợp'],
  'negative':[r'(?:mình|da|làn da).{0,12}?không hợp',r'(?:không hợp|không phù hợp)'],
  'neutral':[r'(?:hy vọng|hi vọng|mong).{0,20}?hợp',r'(?:chắc|có lẽ|sẽ).{0,15}?hợp',r'(?:chưa biết|không biết).{0,20}?hợp'],
 },
 'skin_reaction':{
  'positive':[r'không (?:còn |có |thấy |sợ |bị |gây |hề )*(?:cảm giác )?(?:châm chích|kích ứng|dị ứng|nổi mụn|lên mụn|khô rát)',r'không (?:bị |gây )?bí lên mụn'],
  'negative':[r'(?:dùng|xài|bôi|thoa).{0,25}?(?:hơi )?(?:kích ứng|rát|châm chích)',r'(?:hơi|bị|cảm thấy) (?:rát|ngứa|châm chích|kích ứng)',r'(?:sản phẩm|sp|kem) (?:làm|gây) (?:lên mụn|nổi mụn|ngứa)',r'(?:cay mắt|nóng đỏ ngứa|rát rát)',r'dị ứng\. trả hàng'],
  'neutral':[r'(?:sợ|lo|cân nhắc|coi|xem|kiểm tra).{0,20}?(?:dị ứng|kích ứng)'],
 },
 'smell':{
  'positive':[r'(?:mùi|hương)\s*:?\s*(?:thom\w*|thơm\w*|dịu|dễ chịu|de chiu|deex chiu)',r'không (?:có )?mùi (?:hắc|hôi)',r'(?:mùi|hương).{0,10}?(?:thích|dễ chịu|ưng)'],
  'negative':[r'(?:hơi |quá )?hôi (?:như|mùi)',r'mùi (?:hoắc|hắc)',r'mùi(?: hương)?\s*:\s*(?:thấy ghét|khó chịu|hôi|hắc)',r'(?:mùi|hương).{0,12}?(?:không thích|hơi nồng|hơi nồg|nồng lắm)'],
  'neutral':[r'mùi(?: hương)?\s*:\s*(?:không biết|không rõ|chưa dùng|chưa thử|không có|không muif|không|có|tạm được|như mô tả|ít|it|bình thường)',r'không hương liệu',r'mùi (?:đặc trưng|xà phòng|khác|lạ|thảo mộc)',r'(?:mùi|hương)\s*:?\s*(?:nhe|nhej|nhẹ|it|ít)'],
 },
 'price':{
  'positive':[r'phù hợp (?:với )?giá (?:tiền|thành)',r'giá (?:cả |thành |cũng |hết sức |cũng hết sức )*(?:phải chăng|phải chăn|ok\w*|mềm|học sinh|sinh viên|hợp lý|hợp lí)',r'(?:ổn|chuẩn|tốt).{0,8}?so với giá',r'(?:có|được|dc|đc).{0,15}?(?:deal khuyến mãi|mã giảm giá)',r'vừa (?:túi|giá) tiền',r'túi tiền hợp lí'],
  'negative':[r'giá (?:thành )?(?:hơi )?cao',r'(?:uổng tiền|tiền mất tật mang)',r'bán đắt',r'(?:không có|không được).{0,10}?ưu đãi'],
  'neutral':[r'(?:đợt|ngày|đang) sale',r'(?:mong|hy vọng|hi vọng).{0,15}?ưu đãi',r'giá (?:thành |ở mức |nằm ở mức )?trung bình',r'(?:giá|trả tiền|mất)\s*.{0,6}?\d+',r'sale vừa phải',r'không phá giá'],
 },
 'packing':{
  'positive':[r'đóng gói.{0,12}?(?:cản thận|ok\w*|ổn|chăc chắn)',r'(?:bọc|đóng gói).{0,12}?(?:chu đáo|cẩn thận|kĩ|kỹ|ki|ky)',r'không (?:có |bị )?(?:móp méo|rách|móp|bẹp)',r'(?:sản phẩm|sp) còn nguyên vẹn'],
  'negative':[r'(?:hộp|gói|bao bì|seal|băng dính).{0,10}?(?:rách|móp|bẹp|mất seal)',r'(?:rách|mất|méo) (?:seal|băng dính|hộp)',r'(?:đóng gói|gói hàng|bọc).{0,16}?(?:không kĩ|không kỹ|không được kỹ|không có tâm|rất tệ|lọc rọc)',r'hộp móp méo'],
  'neutral':[r'đóng gói\s*:\s*(?:như mô tả|bình thường|tạm được)'],
 },
 'shipping':{
  'positive':[r'giao.{0,12}?(?:đúng hạn|đủ|nhah|tận tình)',r'vận chuyển (?:rất )?tốt',r'cảm ơn người vận chuyển',r'vận chuyển.{0,15}?nâng như nâng trứng',r'ship.{0,12}?(?:chỉ )?2 ngày'],
  'negative':[r'ship không giao hàng',r'giao mẫu cũ',r'giao hàng sắp hết',r'(?:hủy|huỷ).{0,10}?còn cố tình giao',r'hàng mãi mới tới',r'giao.{0,8}?không đúng'],
  'neutral':[r'(?:đã |vừa )?nhận hàng',r'thời gian giao hàng là \d+ ngày',r'(?:do|bởi) (?:bên |quá trình )?vận chuyển'],
 },
}
for a,values in ADDITIONS.items():
    for value,patterns in values.items():base.RULES[a][value]+=patterns


def resolve(row):
    """Only change unresolved cells; retain evidence and abstain on ambiguity."""
    text=base.normalize(row['content'])
    flags=list(row.get('content_qc_flags',[]))
    working=text
    # Remove gift descriptions before re-evaluating product-specific evidence.
    if 'scope_or_referent' in flags:
        working=re.sub(r'(?:được |có |còn )?tặng(?: thêm| kèm| cả)?[^.!?;\n]{0,100}', ' ',working)
        if not re.search(r'\b(body|dưỡng thể|dưỡng môi|son môi|sữa rửa mặt|mặt nạ|tẩy trang|dầu gội|dưỡng tóc)\b',working):
            flags.remove('scope_or_referent')
    new,evidence,reasons=base.propose({**row,'content':working,'content_qc_flags':flags})
    labels=dict(row['labels']);decisions={}
    for a in ASPECTS:
        if labels[a]!='uncertain':continue
        value=new[a]
        # Mask homographs only for the affected aspect: removing a price phrase
        # to fix suitability must not erase genuine price evidence.
        masks={
            'skin_suitability':r'\b(kết hợp|trường hợp|hỗn hợp|hợp lý|hợp lí|hợp với giá thành|phù hợp (?:với )?giá tiền)\b',
            'price':r'(?:đánh|dánh|danh|đnahs) giá|\b(?:buôn|mua) may bán đắt\b',
            'packing':r'\bmụn bọc\b',
            'skincare_texture':r'\bbăng dính\b',
        }
        if a in masks:
            cleaned=re.sub(masks[a],' ',working)
            if cleaned!=working:
                alternate,quotes,_=base.propose({**row,'content':cleaned,'content_qc_flags':flags})
                value=alternate[a];evidence[a]=quotes[a]
        if a=='packing' and value=='uncertain' and not flags:
            safe=re.sub(r'không (?:có |bị )?(?:móp méo|móp|rách|bẹp)','',working)
            if safe!=working and not re.search(r'\b(móp|rách|bẹp|vỡ|sơ sài|cẩu thả|không cẩn thận|không kĩ|không kỹ)\b',safe):
                value='positive';evidence[a]={'decision':'explicit_no_package_damage','normalized_quotes':re.findall(r'không (?:có |bị )?(?:móp méo|móp|rách|bẹp)',working)}
            negated=re.sub(r'không (?:được )?(?:cẩn thận|kĩ|kỹ)','',working)
            if negated!=working:
                cleaned_labels,_,_=base.propose({**row,'content':negated,'content_qc_flags':[]})
                if cleaned_labels[a] in ('negative','not_mentioned','uncertain') and not re.search(r'đóng gói.{0,12}?(?:rất tốt|rất kỹ|rất kĩ|chu đáo)',negated):
                    value='negative';evidence[a]={'decision':'explicit_negated_packaging_praise','normalized_quotes':re.findall(r'không (?:được )?(?:cẩn thận|kĩ|kỹ)',working)}
        # A current skin condition in a form field is not a product reaction.
        if a=='skin_reaction' and value=='uncertain' and not flags:
            body=re.sub(r'(?:dành cho da|loại da|làm đẹp)\s*:[^.!?\n]{0,70}?(?=công dụng|mùi|lợi ích|mẹo|$)',' ',working)
            if not re.search(r'\b(?:'+base.SCOPES[a]+r')\b',body):
                value='not_mentioned';evidence[a]={'decision':'baseline_skin_description_not_product_reaction','normalized_quotes':[]}
        # Bare field values about scent express description/uncertainty, not praise.
        if a=='smell' and value=='uncertain' and evidence[a]['decision']=='scope_without_clear_polarity' and not flags and re.search(r'mùi(?: hương)?\s*:\s*(?:chưa|không rõ|không biết|ít|it|nhe)\b',working):
            value='neutral';evidence[a]={'decision':'explicit_pending_or_descriptive_scent_field','normalized_quotes':[]}
        if value!='uncertain':
            labels[a]=value
            decisions[a]={'value':value,'method':'assistant_authored_scope_resolution_rules',**evidence[a]}
    return {**row,'labels':labels,'r5_decisions':decisions,
            'reviewed':False,'gold':False,'eligible_for_training':False,
            'status':'assistant_assisted_proposal_not_human_gold'}


def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--resume',action='store_true',help='Resume incomplete selection, preserving saved decisions')
    args=parser.parse_args()
    if (OUT/'resolved_15000.jsonl').exists():raise FileExistsError('Preserve completed revisions')
    if (OUT.exists() or RAW_QC.exists()) and not args.resume:raise FileExistsError('Use explicit --resume for incomplete selection')
    rows=list(jsonlines(SOURCE/'revised_15000.jsonl'))
    provenance={r['pilot_id']:r for r in jsonlines(ROOT/'data/processed/skincare_20000_candidates_20261025/selection_provenance.jsonl')}
    if args.resume:
        revised=list(jsonlines(OUT/'original_resolution_pass.jsonl'))
        assert len(revised)==len(rows)==15000
        for a,b in zip(rows,revised):
            for k in ['pilot_id','text_hash','content','group']:assert a[k]==b[k]
    else:revised=[resolve(r) for r in rows]
    deferred=[r for r in revised if 'uncertain' in r['labels'].values()]
    kept=[r for r in revised if 'uncertain' not in r['labels'].values()]
    print('Original uncertain:',sum('uncertain' in r['labels'].values() for r in rows),
          'Resolved original rows:',len(kept),'Deferred originals:',len(deferred),flush=True)
    OUT.mkdir(parents=True,exist_ok=args.resume);RAW_QC.mkdir(parents=True,exist_ok=args.resume)
    def save_lines(path,records):path.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in records),encoding='utf-8')
    if not args.resume:
        save_lines(OUT/'original_resolution_pass.jsonl',revised)
        save_lines(RAW_QC/'deferred_originals.jsonl',({**r,'raw_provenance':provenance[r['pilot_id']],
            'disposition':'challenge_or_content_review_not_training','reason':'Unresolved reference, mixed polarity, QC or insufficient rule evidence; not necessarily spam.'} for r in deferred))
    # Cached candidates were already screened against public holdouts and prior
    # experiment data. Verify the cache's source contract and preserve its ordering.
    contract=json.loads((CACHE/'contract.json').read_text())
    raw=ROOT/'data/raw/vietnamese-skincare-reviews/raw_source/reviews_final_cleaned.csv'
    assert sha(raw)==contract['raw_sha256']
    candidates=list(jsonlines(CACHE/'candidate_pool.jsonl'))
    index=PrefixNearIndex(candidates)
    blocked=set(json.loads((CACHE/'near_blocked_complete.json').read_text()))
    def block(hits):
        for i in hits:
            if i in blocked:continue
            blocked.add(i)
            for t in index.prefix(index.sets[i]):index.postings[t].discard(i)
    # Initialize pruning even for cache-blocked IDs.
    initial=list(blocked);blocked=set();block(initial)
    for n,r in enumerate(rows,1):
        block(index.find(tokens(r['content'])))
        if n%3000==0:print('Protected original candidates:',n,flush=True)
    old_skin=[r for r in jsonlines(BASE/'train.jsonl') if r['source']=='skincare']
    for r in old_skin:block(index.find(tokens(r['text'])))
    counts=Counter(r['item_id'] for r in old_skin)
    counts.update(provenance[r['pilot_id']]['item_id'] for r in kept)
    needed=Counter(r['group'] for r in deferred)
    selected=list(jsonlines(OUT/'reserved_replacements.jsonl')) if args.resume else []
    for r in selected:
        assert 'uncertain' not in r['labels'].values()
        needed[r['group']]-=1;counts[r['item_id']]+=1
        block(index.find(tokens(r['content'])))
    skips=Counter();cap_shortfall={}
    # Prefer cap 200; if insufficient, explicitly allow up to 250 (1.25% of
    # planned 20k) rather than cross group quotas or weaken leakage protection.
    # Retain a deterministic raw order; do not optimize this against heldout labels.
    order=sorted(range(len(candidates)),key=lambda i:candidates[i]['_rank'])
    memo={}
    for cap in (200,250):
        if not any(needed.values()):break
        for i in order:
            r=candidates[i]
            if needed[r['group']]<=0:continue
            if i in blocked:continue
            if counts[r['item_id']]>=cap:continue
            if i not in memo:
                weak={**r,'pilot_id':'pending','labels':{a:'uncertain' for a in ASPECTS},'content_qc_flags':content_flags(r['content'])}
                memo[i]=resolve(weak)
            new=memo[i]
            if 'uncertain' in new['labels'].values():skips['unresolved_replacement']+=1;continue
            if all(v=='not_mentioned' for v in new['labels'].values()):skips['all_absent_replacement']+=1;continue
            selected.append({**new,'raw_provenance':r,'selection_product_cap':cap})
            needed[r['group']]-=1;counts[r['item_id']]+=1
            block(index.find(index.sets[i]))
            if len(selected)%500==0:print('Reserved replacements:',len(selected),'remaining:',dict(needed),flush=True)
            if not any(needed.values()):break
        cap_shortfall[str(cap)]=dict(needed)
    save_lines(OUT/'reserved_replacements.jsonl',selected)
    if any(needed.values()):
        raise RuntimeError('Not enough unambiguous replacements under existing protection/caps: '+str(dict(needed)))
    bygroup={g:iter([r for r in selected if r['group']==g]) for g in needed}
    final=[];swaps=[]
    for old in revised:
        if 'uncertain' not in old['labels'].values():final.append(old);continue
        new=next(bygroup[old['group']])
        new={**new,'pilot_id':'SKIN-R5-'+old['pilot_id'].rsplit('-',1)[1],
             'replaces_id':old['pilot_id'],'label_origin':'assistant_authored_automatic_resolution_not_human_gold',
             'requires_review':True,'reviewed':False,'gold':False,'eligible_for_training':False}
        final.append(new)
        swaps.append({'old_id':old['pilot_id'],'old_hash':old['text_hash'],'new_id':new['pilot_id'],
            'new_hash':new['text_hash'],'group':new['group'],'raw_row':new['raw_provenance']['raw_row'],
            'review_id':new['raw_provenance']['review_id'],'item_id':new['raw_provenance']['item_id']})
    assert len(final)==15000 and len({r['text_hash'] for r in final})==15000
    assert all('uncertain' not in r['labels'].values() for r in final)
    save_lines(OUT/'resolved_15000.jsonl',final)
    save_lines(OUT/'replacement_map.jsonl',swaps)
    report={'rows':15000,'original_uncertain_rows':7409,'original_uncertain_cells':12498,
        'original_rows_resolved':len(kept)-7591,'original_rows_preserved':len(kept),
        'original_cells_resolved':sum(len(r['r5_decisions']) for r in revised),
        'deferred_originals':len(deferred),'replacement_rows':len(selected),
        'remaining_uncertain_active_rows':0,'active_groups':dict(Counter(r['group'] for r in final)),
        'product_cap_with_old5000':max(counts.values()),'replacement_selection_skips':dict(skips),
        'remaining_after_cap_passes':cap_shortfall,
        'product_cap_change':'Prefer 200; allow 250 when necessary (1.25% of planned 20k) to retain group quotas. No leakage criteria relaxed.',
        'reviewed':False,'gold':False,'training_started':False,'new_rows_training_ready':False,
        'source_sha256':sha(SOURCE/'revised_15000.jsonl'),'script_sha256':sha(Path(__file__)),
        'cache_contract':contract,'cache_pool_sha256':sha(CACHE/'candidate_pool.jsonl'),
        'cache_blocked_sha256':sha(CACHE/'near_blocked_complete.json'),
        'limitations':['Automatic rule decisions, not independent human adjudication or measured accuracy.',
          'Unresolved originals retained as a challenge set; hard is not synonymous with spam.',
          'Replacing ambiguous train candidates biases the training expansion toward easier texts.',
          'Validation/test are unchanged. No labels are made gold or training-ready.',
          'All earlier versions are preserved; retired browser edits remain recoverable in the prior revision.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)

if __name__=='__main__':main()
