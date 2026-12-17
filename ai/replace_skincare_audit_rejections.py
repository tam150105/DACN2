import json
from ai.refine_skincare_5000_v2 import OUT,RAW_QC,repair_folded_false_positives
from ai.propose_skincare_v2_swaps import eligible
from ai.prepare_skincare_evaluation import jsonlines,PrefixNearIndex
from ai.prepare_skincare_pilot import tokens


def main():
    dest=OUT/'replacement_audit_additional.jsonl'
    if dest.exists():raise FileExistsError(dest)
    chosen=list(jsonlines(OUT/'replacement_proposals_v2b.jsonl'))
    decisions=json.loads((OUT/'replacement_audit_decisions.json').read_text(encoding='utf-8'))['records']
    rejected={r['candidate_id']:r for r in decisions if r['codes']=='DROP'}
    pool=[]
    for r in jsonlines(OUT/'replacement_candidate_pool.jsonl'):
        labels,changes=repair_folded_false_positives({**r,'draft_method':'phrase_scoped_rule_preannotation'})
        r={**r,'labels':labels,'additional_v2_repairs':changes}
        if eligible(r):pool.append(r)
    index=PrefixNearIndex(pool);blocked=set()
    for r in chosen:blocked.update(index.find(tokens(r['content'])))
    added=[];quarantine=[]
    for old in chosen:
        if old['candidate_id'] not in rejected:continue
        for i,r in sorted(enumerate(pool),key=lambda pair:(pair[1]['item_id']!=old['item_id'],pair[1]['candidate_id'])):
            if i in blocked or r['group']!=old['group']:continue
            added.append({**r,'pilot_id':old['pilot_id'],'replacement_for':old['replacement_for'],
                          'replaces_candidate_id':old['candidate_id'],'same_product':r['item_id']==old['item_id']})
            blocked.update(index.find(tokens(r['content'])));break
        else:raise ValueError('No audit replacement')
        quarantine.append({**old,'quarantine_reason':rejected[old['candidate_id']]['reason'],'eligible_for_current_train':False})
    assert len(added)==4
    dest.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in added),encoding='utf-8')
    (RAW_QC/'rejected_replacement_audit.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in quarantine),encoding='utf-8')
    for r in added:print(r['pilot_id'],r['candidate_id'],r['content'],flush=True)

if __name__=='__main__':main()
