"""Reserve replacement test texts under the validation QC policy, before model scoring."""
import csv
import hashlib
import heapq
import json
from collections import defaultdict

from ai.prepare_skincare_evaluation import ROOT, DATA, RAW, STAGE, OUT as EVAL, PrefixNearIndex, triage, dump, jsonlines
from ai.prepare_skincare_pilot import tokens
from ai.prepare_skincare_v2_stage import sha
from ai.audit_skincare import fingerprint

OUT=ROOT/'data/processed/skincare_test_review_20261023'
VAL=ROOT/'data/processed/skincare_validation_refined_v2_20261023'
RAW_QC=ROOT/'data/raw/skincare_test_quarantine_20261023'


def protected_records():
    records=list(jsonlines(EVAL/'selection_provenance.jsonl'))
    records+=list(jsonlines(VAL/'selection_provenance_v2.jsonl'))
    records+=json.loads((ROOT/'data/processed/skincare_pilot_v1/pilot_300.json').read_text(encoding='utf-8'))
    records+=list(jsonlines(STAGE/'batch2_selection_provenance.jsonl'))
    for name in ['replacement_proposals.jsonl','replacement_additional_round2.jsonl','replacement_additional_round3.jsonl']:
        records+=list(jsonlines(VAL/name))
    return records


def main():
    if (OUT/'replacement_candidate_pool.jsonl').exists() or RAW_QC.exists():
        raise FileExistsError('Preserve this test preparation version.')
    original=json.loads((EVAL/'test_annotation_750.json').read_text(encoding='utf-8'))
    rows=[line.split(maxsplit=2) for line in (OUT/'test_decisions.tsv').read_text(encoding='utf-8').splitlines()]
    assert [int(r[0]) for r in rows]==list(range(1,751))
    removed=[(original['records'][int(r[0])-1],r[2]) for r in rows if r[1]=='DROP']
    assert len(removed)==79
    provenance={r['pilot_id']:r for r in jsonlines(EVAL/'selection_provenance.jsonl')}
    target_items={provenance[r['pilot_id']]['item_id'] for r,_ in removed}
    item_group={r['item_id']:r['group'] for r in provenance.values()}
    csv.field_size_limit(10_000_000)
    split_hashes={}
    for split,path in [('validation',DATA/'absa/val_3class_balanced.csv'),('test',DATA/'tests/absa/test_3class_balanced.csv')]:
        with path.open(encoding='utf-8-sig',newline='') as stream:
            split_hashes[split]={fingerprint(r['content']).hex() for r in csv.DictReader(stream)}
    seen=set();buckets=defaultdict(list)
    with RAW.open(encoding='utf-8-sig',newline='') as stream:
        for line,r in enumerate(csv.DictReader(stream),2):
            item,text=r['item_id'],r['comment'] or ''
            if item not in target_items:
                continue
            key=fingerprint(text).hex()
            if key in seen or key not in split_hashes['test'] or key in split_hashes['validation'] or triage(text):
                continue
            seen.add(key)
            rank=int(hashlib.sha256(('test-reservation-20261023-v1'+key).encode()).hexdigest(),16)
            record={'raw_row':line,'item_id':item,'review_id':r['review_id'],'group':item_group[item],
                    'content':text,'text_hash':key,'product_name':r['product_name'],'public_original_split':'test'}
            entry=(-rank,key,record)
            if len(buckets[item])<20:
                heapq.heappush(buckets[item],entry)
            elif rank < -buckets[item][0][0]:
                heapq.heapreplace(buckets[item],entry)
    candidates=[r for bucket in buckets.values() for _,_,r in bucket]
    index=PrefixNearIndex(candidates)
    rejected=set()
    protected=protected_records()
    for r in protected:
        rejected.update(index.find(tokens(r['content'])))
    legacy_paths=[ROOT/f'data/processed/{folder}/{split}.jsonl' for folder in ['combined','public_v2_grouped'] for split in ['train','validation','test']]
    for path in legacy_paths:
        for r in jsonlines(path):
            rejected.update(index.find(tokens(r['text'])))
    candidates=[r for i,r in enumerate(candidates) if i not in rejected]
    candidates.sort(key=lambda r:hashlib.sha256(('test-reservation-20261023-v1'+r['text_hash']).encode()).hexdigest())
    for i,r in enumerate(candidates,1):
        r['candidate_id']=f'TEST-R1-C{i:04d}'
    (OUT/'replacement_candidate_pool.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in candidates),encoding='utf-8')
    protected_index=PrefixNearIndex(protected)
    chosen=[];used=set();wordsets=[]
    for old,reason in removed:
        p=provenance[old['pilot_id']]
        ordered=sorted((r for r in candidates if r['group']==p['group']),key=lambda r:(r['item_id']!=p['item_id'],r['candidate_id']))
        for r in ordered:
            words=tokens(r['content'])
            if r['candidate_id'] in used or protected_index.find(words) or any(10*len(words & w)>=9*len(words | w) for w in wordsets):
                continue
            chosen.append({**r,'replaces_id':old['pilot_id']})
            used.add(r['candidate_id']);wordsets.append(words);break
        else:
            raise ValueError(f'No replacement for {old["pilot_id"]}')
    (OUT/'replacement_proposals.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in chosen),encoding='utf-8')
    RAW_QC.mkdir(parents=True)
    (RAW_QC/'original_test_rows.jsonl').write_text(''.join(json.dumps({**provenance[r['pilot_id']],
        'quarantine_reason':reason,'eligible_for_training':False,'purpose':'test_challenge_or_content_qc'},ensure_ascii=False)+'\n' for r,reason in removed),encoding='utf-8')
    dump(OUT/'preparation_manifest.json',{'original_test_sha256':sha(EVAL/'test_annotation_750.json'),
        'validation_draft_sha256':sha(VAL/'ai_draft_validation_750_v2.json'),'raw_sha256':sha(RAW),
        'guideline_sha256':sha(ROOT/'docs/SKINCARE_ANNOTATION_GUIDE.md'),
        'legacy_inputs_sha256':{str(p.relative_to(ROOT)):sha(p) for p in legacy_paths},
        'policy':'Same content QC/ambiguity exclusion policy as validation v2, applied before any model test scoring. No test labels used for prompts/configuration/early stopping.',
        'original_read':750,'replaced':len(removed),'candidates':len(candidates),'model_test_scores_seen':False})
    print(json.dumps({'read':750,'replaced':len(removed),'proposed':len(chosen),'candidate_pool':len(candidates)}),flush=True)


if __name__=='__main__':
    main()
