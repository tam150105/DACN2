"""Match clear-rule raw candidates to unresolved slots; preserve aspect/group intent."""
import json
import re
import sys
from collections import Counter,defaultdict
from ai.audit_skincare import ROOT
from ai.refine_skincare_5000_v2 import OUT,RAW_QC
from ai.prepare_skincare_evaluation import jsonlines,dump,PrefixNearIndex
from ai.prepare_skincare_pilot import tokens
from ai.refine_skincare_5000_v2 import repair_folded_false_positives


def eligible(r):
    text=r['content'].casefold()
    if '?' in text or re.search(r'[a-z]{20,}',text):return False
    if re.search(r'\b(bình chính hãng|bình rất đẹp|hãy chia sẻ nhận xét)\b',text):return False
    if not any(v in ('positive','negative') for v in r['labels'].values()):return False
    # Require personal use or a concrete service experience; short product adverts
    # can otherwise match easy phrases without being customer experiences.
    return bool(re.search(r'\b(mình|minh|tôi|toi|tui|tớ|mua|dùng|dung|xài|xai|sử dụng|su dung|giao|ship|shop|bọc|boc|đóng gói|dong goi)\b',text))


def main():
    name='replacement_proposals_v2b.jsonl' if '--refined' in sys.argv else 'replacement_proposals.jsonl'
    if (OUT/name).exists():raise FileExistsError('Preserve proposal revision.')
    pool=[]
    for r in jsonlines(OUT/'replacement_candidate_pool.jsonl'):
        r={**r,'draft_method':'phrase_scoped_rule_preannotation'}
        labels,changes=repair_folded_false_positives(r)
        r={**r,'labels':labels,'additional_v2_repairs':changes}
        if eligible(r):pool.append(r)
    removed=list(jsonlines(RAW_QC/'original_unresolved_records.jsonl'))
    kept=list(jsonlines(OUT/'retained_records.jsonl'))
    provenance={r['pilot_id']:r for r in jsonlines(ROOT/'data/processed/skincare_train5000_preparation_20261024/selection_provenance.jsonl')}
    groups=defaultdict(list);items=defaultdict(list);targets=defaultdict(list)
    for i,r in enumerate(pool):
        groups[r['group']].append(i);items[(r['group'],r['item_id'])].append(i)
        for a,v in r['labels'].items():
            if v!='not_mentioned':targets[(r['group'],a)].append(i)
    index=PrefixNearIndex(pool);unavailable=set();counts=Counter(provenance[r['pilot_id']]['item_id'] for r in kept)
    selected=[]
    for old in removed:
        p=provenance[old['pilot_id']];group=old['group'];target=p.get('selection_target')
        requested=old['labels'].get(target) if target else None
        lists=[items[(group,p['item_id'])],targets[(group,target)] if target in old['labels'] else [],groups[group]]
        chosen=None
        for candidates in lists:
            # Prefer the original expressed polarity when unambiguous, otherwise
            # don't pretend an uncertain original supplied a sentiment label.
            for match_polarity in [True,False]:
                for i in candidates:
                    if i in unavailable:continue
                    r=pool[i]
                    if counts[r['item_id']]>=50:continue
                    if match_polarity and requested in ('positive','negative') and r['labels'].get(target)!=requested:continue
                    chosen=i;break
                if chosen is not None:break
            if chosen is not None:break
        if chosen is None:raise ValueError('Insufficient diverse candidates for '+old['pilot_id'])
        r=pool[chosen];unavailable.update(index.find(tokens(r['content'])));counts[r['item_id']]+=1
        slot=int(old['pilot_id'].split('-')[-1])
        selected.append({**r,'pilot_id':f'SKIN-T5K-V2R-{slot:04d}','replacement_for':old['pilot_id'],
                         'selection_target':target,'same_product':r['item_id']==p['item_id']})
    assert len(selected)==2059 and len({r['text_hash'] for r in selected})==len(selected)
    (OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in selected),encoding='utf-8')
    # Audit a deterministic spread across groups, source products and nine UI batches.
    selected.sort(key=lambda r:int(r['replacement_for'].split('-')[-1]))
    audit=[selected[i] for i in range(0,len(selected),max(1,len(selected)//80))][:80]
    dump(OUT/('replacement_audit_v2b.json' if '--refined' in sys.argv else 'replacement_audit_selection.json'),[r['candidate_id'] for r in audit])
    print(json.dumps({'replacements':len(selected),'same_product':sum(r['same_product'] for r in selected),
        'groups':dict(Counter(r['group'] for r in selected)),'products':len(counts),'max_retained_plus_replacement_per_product':max(counts.values())}),flush=True)
    for r in audit:print(r['pilot_id'],r['candidate_id'],r['content'],flush=True)

if __name__=='__main__':main()
