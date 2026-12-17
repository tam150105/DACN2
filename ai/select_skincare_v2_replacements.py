"""Reserve raw replacements only for still-unresolved train-draft rows.

Replacement labels are explicitly rule preannotations, not semantic/human gold.
Neither source star labels nor evaluation labels are used.
"""
import csv
import hashlib
import heapq
import json
import re
from collections import Counter,defaultdict
from ai.audit_skincare import ROOT,DATA,fingerprint
from ai.prepare_skincare_pilot import ASPECTS,category,tokens
from ai.prepare_skincare_v2_stage import protected_texts,sha
from ai.prepare_skincare_evaluation import jsonlines,dump,PrefixNearIndex,triage
from ai.prepare_skincare_test_replacements import protected_records,OUT as TEST
from ai.draft_skincare_4220 import content_flags
from ai.skincare_draft_evidence import evidence_suggestions
from ai.refine_skincare_5000_v2 import OUT,RAW_QC,refine

RAW=DATA/'raw_source/reviews_final_cleaned.csv'
SEED='skincare-train5000-replacements-v2-20261024'


def labels_for_candidate(text):
    flags=content_flags(text)
    if flags:return None
    labels,evidence,flags=evidence_suggestions(text,None,flags)
    row={'content':text,'labels':labels,'content_qc_flags':flags,'draft_method':'phrase_scoped_rule_preannotation'}
    labels,changes=refine(row)
    if flags or 'uncertain' in labels.values():return None
    if sum(v in ('negative','positive') for v in labels.values())<1:return None
    return labels,evidence,changes


def main():
    if (OUT/'replacement_candidate_pool.jsonl').exists():raise FileExistsError('Preserve selected proposals.')
    rows=list(jsonlines(OUT/'refinement_stage.jsonl'))
    decisions=json.loads((OUT/'direct_adjudication_120.json').read_text(encoding='utf-8'))
    lookup={r['pilot_id']:r for r in decisions['records']}
    codebook=decisions['codebook']
    kept=[];removed=[]
    for r in rows:
        if r['pilot_id'] in lookup:
            d=lookup[r['pilot_id']]
            if d['codes']=='DROP':
                removed.append({**r,'quarantine_reason':d['reason'],'resolution_origin':'assistant_direct_semantic_review'});continue
            r={**r,'labels':dict(zip(ASPECTS,[codebook[c] for c in d['codes']])),
               'semantic_review_note':d['reason'],'draft_method':'assistant_direct_semantic_read_v2','content_qc_flags':[]}
        if 'uncertain' in r['labels'].values():
            removed.append({**r,'quarantine_reason':'Still unresolved after accent-aware automated refinement; manual context review or challenge data retained. Not asserted to be junk.',
                            'resolution_origin':'conservative_automatic_abstention'})
        else:kept.append(r)
    assert len(kept)+len(removed)==4220
    provenance={r['pilot_id']:r for r in jsonlines(ROOT/'data/processed/skincare_train5000_preparation_20261024/selection_provenance.jsonl')}
    needed=Counter(r['group'] for r in removed)
    protected,holdouts=protected_texts()
    prior=protected_records()
    prior+=list(jsonlines(ROOT/'data/processed/skincare_train5000_preparation_20261024/selection_provenance.jsonl'))
    for path in [TEST/'replacement_proposals.jsonl',*sorted(TEST.glob('replacement_round*.jsonl'))]:prior+=list(jsonlines(path))
    protected.update(r['text_hash'] for r in prior)
    protected.update(r['text_hash'] for r in jsonlines(TEST/'training_exclusions.jsonl'))
    legacy=[ROOT/f'data/processed/{folder}/{split}.jsonl' for folder in ['combined','public_v2_grouped'] for split in ['train','validation','test']]
    for path in legacy:protected.update(r['text_hash'] for r in jsonlines(path))
    counters=Counter();buckets=defaultdict(list);names={};seen=set()
    csv.field_size_limit(10_000_000)
    print(f'Resolved/kept {len(kept)}; reserving {len(removed)} raw replacements...',flush=True)
    before=sha(RAW)
    with RAW.open(encoding='utf-8-sig',newline='') as stream:
        for line,raw in enumerate(csv.DictReader(stream),2):
            counters['raw_scanned']+=1
            if counters['raw_scanned']%200000==0:print(f'Raw scan {counters["raw_scanned"]}',flush=True)
            name=raw['product_name']
            if name not in names:names[name]=category(name)
            group=names[name]
            if group not in needed:continue
            text=raw['comment'] or ''
            if not 25<=len(text)<=260:continue
            key=fingerprint(text).hex()
            if key in seen or key in protected:continue
            seen.add(key)
            if triage(text):continue
            # Reduce paraphrase, timeline and referent ambiguities in replacements.
            if re.search(r'\b(nhưng|nhung|mặc dù|tuy nhiên|có lẽ|co le|chắc do|chac do|nghi|nghe nói|nghe noi|không biết|khong biet)\b',text.casefold()):continue
            suggestion=labels_for_candidate(text)
            if suggestion is None:continue
            labels,evidence,changes=suggestion
            rank=int(hashlib.sha256((SEED+key).encode()).hexdigest(),16)
            r={'raw_row':line,'review_id':raw['review_id'],'item_id':raw['item_id'],'product_name':name,
               'group':group,'content':text,'text_hash':key,'labels':labels,'evidence_rules':evidence,
               'v2_changes':changes,'candidate_id':'T5K-V2-C-'+key[:16],
               'label_method':'phrase_scoped_rules_and_accent_scope_checks_not_semantic_gold'}
            heap=buckets[raw['item_id']];entry=(-rank,key,r)
            if len(heap)<120:heapq.heappush(heap,entry)
            elif rank < -heap[0][0]:heapq.heapreplace(heap,entry)
    candidates=[r for heap in buckets.values() for _,_,r in heap]
    print(f'Near-screening {len(candidates)} clear-rule raw candidates...',flush=True)
    index=PrefixNearIndex(candidates);blocked=set();queries=set()
    def query(text):
        key=fingerprint(text).hex()
        if key in queries:return
        queries.add(key);blocked.update(index.find(tokens(text)))
    for r in prior:query(r['content'])
    for path in legacy:
        for r in jsonlines(path):query(r['text'])
    for relative in ['absa/val_3class_balanced.csv','tests/absa/test_3class_balanced.csv']:
        with (DATA/relative).open(encoding='utf-8-sig',newline='') as stream:
            for r in csv.DictReader(stream):query(r['content'])
    candidates=[r for i,r in enumerate(candidates) if i not in blocked]
    candidates.sort(key=lambda r:hashlib.sha256((SEED+r['text_hash']).encode()).hexdigest())
    (OUT/'replacement_candidate_pool.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in candidates),encoding='utf-8')
    (OUT/'retained_records.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in kept),encoding='utf-8')
    RAW_QC.mkdir(parents=True,exist_ok=True)
    (RAW_QC/'original_unresolved_records.jsonl').write_text(''.join(json.dumps({**r,'original_selection_provenance':provenance[r['pilot_id']],
        'eligible_for_current_train':False,'kept_for_future_context_review':True},ensure_ascii=False)+'\n' for r in removed),encoding='utf-8')
    assert sha(RAW)==before
    dump(OUT/'replacement_preparation.json',{'kept':len(kept),'removed':len(removed),'needed_groups':dict(needed),
        'candidate_pool':len(candidates),'counters':dict(counters),'near_protected_rejected':len(blocked),'raw_sha256':before,
        'holdout_files':holdouts,'seed':SEED,'method':'Conservative automated abstention plus direct review of 120 originals. Replacement proposals use weak rules, not full semantic reading. Replacements still need audit; no gold or training created.'})
    print(json.dumps({'kept':len(kept),'replacement_slots':len(removed),'candidate_pool':len(candidates),'groups':dict(needed)}),flush=True)

if __name__=='__main__':main()
