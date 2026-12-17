"""Select 4,220 unlabeled train candidates; preserve the sealed evaluation protocol."""
import csv
import hashlib
import heapq
import json
import re
from collections import Counter, defaultdict
from ai.audit_skincare import ROOT, DATA, fingerprint
from ai.prepare_skincare_pilot import GROUPS, category, tokens, ascii_text
from ai.prepare_skincare_v2_stage import CUES, sha, NearIndex, protected_texts
from ai.prepare_skincare_evaluation import PrefixNearIndex, jsonlines, triage, dump
from ai.prepare_skincare_test_replacements import OUT as TEST, VAL, EVAL, protected_records

OUT=ROOT/'data/processed/skincare_train5000_preparation_20261024'
RAW=DATA/'raw_source/reviews_final_cleaned.csv'
EXISTING=ROOT/'data/processed/skincare_batch2_checked_20261023/combined_development_780.jsonl'
SEED='skincare-train5000-20261024-v1'
TARGETS={'skin_suitability':.25,'skin_reaction':.25,'skincare_effectiveness':.20,
         'skincare_texture':.15,'natural':.15}


def take_diverse(candidates, count, used_hashes, item_counts, near):
    """Product cap is shared across quotas; lexical cues never become labels."""
    chosen=[]
    for r in sorted(candidates,key=lambda r:(item_counts[r['item_id']],r['_rank'])):
        if len(chosen)==count:break
        if r['text_hash'] in used_hashes or item_counts[r['item_id']]>=50:
            continue
        words=tokens(r['content'])
        if near.close(words):continue
        chosen.append(r);used_hashes.add(r['text_hash']);item_counts[r['item_id']]+=1;near.add(words)
    return chosen


def main():
    if OUT.exists():raise FileExistsError('Preserve the existing selection; create a new revision.')
    existing=list(jsonlines(EXISTING))
    assert len(existing)==780 and len({r['text_hash'] for r in existing})==780
    seals={str(p.relative_to(ROOT)):sha(p) for p in [TEST/'test_seal.json',TEST/'test_750.jsonl',
        TEST/'training_exclusions.jsonl',VAL/'ai_draft_validation_750_v2.json',ROOT/'bamibert_source_sqrt_capped/classifier.pt']}
    protected,holdout_files=protected_texts()
    protected.update(r['text_hash'] for r in jsonlines(TEST/'training_exclusions.jsonl'))
    prior=protected_records()
    for path in [TEST/'replacement_proposals.jsonl',*sorted(TEST.glob('replacement_round*.jsonl'))]:
        prior+=list(jsonlines(path))
    protected.update(r['text_hash'] for r in prior)
    protected.update(r['text_hash'] for r in existing)
    # Exclude all legacy texts, including old train, to keep new train examples unique.
    legacy_paths=[ROOT/f'data/processed/{f}/{s}.jsonl'
                  for f in ['combined','public_v2_grouped'] for s in ['train','validation','test']]
    for p in legacy_paths:
        protected.update(r['text_hash'] for r in jsonlines(p))
    regex={a:re.compile(CUES[a]) for a in TARGETS if a!='natural'}
    counters=Counter();buckets=defaultdict(list);seen=set();categories={}
    csv.field_size_limit(10_000_000)
    raw_digest=sha(RAW)
    print('Scanning raw reviews, preserving public holdouts...',flush=True)
    with RAW.open(encoding='utf-8-sig',newline='') as stream:
        for raw_row,r in enumerate(csv.DictReader(stream),2):
            counters['raw_scanned']+=1
            name=r['product_name'];group=categories.setdefault(name,category(name))
            if group not in GROUPS:continue
            content=r['comment'] or '';key=fingerprint(content).hex()
            if key in protected:
                counters['protected_exact']+=1;continue
            if key in seen:continue
            seen.add(key)
            flag=triage(content)
            if flag:
                counters['triage_'+flag]+=1;continue
            flat=ascii_text(content)
            if re.search(r'\b(tivi|tu lanh|may giat|cong nghiep hoa|hua quang han|kem tron gia si|set do|ao tay bong)\b',flat):
                counters['obvious_unrelated_hint']+=1;continue
            hints=[a for a,p in regex.items() if p.search(flat)]
            rank=int(hashlib.sha256((SEED+key).encode()).hexdigest(),16)
            record={'raw_row':raw_row,'review_id':r['review_id'],'item_id':r['item_id'],
                'product_name':name,'group':group,'content':content,'text_hash':key,
                'selection_hints':hints,'_rank':rank}
            for target in hints+['natural']:
                heap=buckets[(group,target)];entry=(-rank,key,record)
                if len(heap)<2500:heapq.heappush(heap,entry)
                elif rank < -heap[0][0]:heapq.heapreplace(heap,entry)
    candidates={r['text_hash']:r for bucket in buckets.values() for _,_,r in bucket}
    candidate_list=list(candidates.values())
    print(f'Screening {len(candidate_list)} shortlisted candidates against all protected texts...',flush=True)
    index=PrefixNearIndex(candidate_list);blocked=set()
    for r in prior:blocked.update(index.find(tokens(r['content'])))
    for path in legacy_paths:
        for r in jsonlines(path):blocked.update(index.find(tokens(r['text'])))
    for relative in ['absa/val_3class_balanced.csv','tests/absa/test_3class_balanced.csv']:
        with (DATA/relative).open(encoding='utf-8-sig',newline='') as stream:
            for r in csv.DictReader(stream):blocked.update(index.find(tokens(r['content'])))
    eligible=[r for i,r in enumerate(candidate_list) if i not in blocked]
    existing_groups=Counter(r['group'] for r in existing)
    totals=dict(zip(GROUPS,[1667,1667,1666]))
    needed={g:totals[g]-existing_groups[g] for g in GROUPS}
    assert sum(needed.values())==4220
    used=set();item_counts=Counter();near=NearIndex();selected=[]
    for r in existing:near.add(tokens(r['text']))
    for group in GROUPS:
        subset=[r for r in eligible if r['group']==group]
        quota={a:int(needed[group]*v) for a,v in TARGETS.items()}
        quota['natural']+=needed[group]-sum(quota.values())
        before=len(selected)
        for target,count in quota.items():
            matching=subset if target=='natural' else [r for r in subset if target in r['selection_hints']]
            chosen=take_diverse(matching,count,used,item_counts,near)
            counters[f'quota_shortfall_{group}_{target}']=count-len(chosen)
            selected.extend({**r,'selection_target':target} for r in chosen)
        short=needed[group]-(len(selected)-before)
        selected.extend({**r,'selection_target':'quota_fallback'}
                        for r in take_diverse(subset,short,used,item_counts,near))
        assert len(selected)-before==needed[group], f'Insufficient candidates: {group}'
    selected.sort(key=lambda r:hashlib.sha256((SEED+':order:'+r['text_hash']).encode()).hexdigest())
    for i,r in enumerate(selected,1):
        r['pilot_id']=f'SKIN-T5K-{i:04d}';r.pop('_rank')
    assert len(selected)==len(used)==4220 and not used & protected
    verification=PrefixNearIndex(selected+[{'content':r['text']} for r in existing])
    for i,words in enumerate(verification.sets[:4220]):assert verification.find(words)==[i]
    OUT.mkdir(parents=True)
    annotation=[{k:r[k] for k in ['pilot_id','group','product_name','content','text_hash']} |
                {'labels':{},'reviewed':False,'reviewer':'','notes':'','evidence':'',
                 'status':'unlabeled','purpose':'train_expansion_candidate_not_training_ready','gold':False}
                for r in selected]
    dump(OUT/'annotation_4220.json',{'schema_version':1,'dataset_id':'skincare-train5000-expansion-v1-20261024',
        'taxonomy':'skincare-v1','records':annotation})
    for i,start in enumerate(range(0,4220,500),1):
        dump(OUT/f'annotation_batch_{i:02d}.json',{'schema_version':1,
            'dataset_id':f'skincare-train5000-expansion-batch{i}-20261024','taxonomy':'skincare-v1',
            'records':annotation[start:start+500]})
    (OUT/'selection_provenance.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in selected),encoding='utf-8')
    assert sha(RAW)==raw_digest
    assert all(sha(ROOT/p)==digest for p,digest in seals.items())
    report={'target_train':5000,'existing_labeled_train':780,'additional_selected_unlabeled':4220,
        'validation':750,'test':750,'training_started':False,'new_labels_created':False,
        'existing_groups':dict(existing_groups),'additional_groups':dict(Counter(r['group'] for r in selected)),
        'planned_total_groups':totals,'products':len(item_counts),'max_selected_per_product':max(item_counts.values()),
        'sampling_targets':dict(Counter(r['selection_target'] for r in selected)),
        'batches':9,'batch_sizes':[len(annotation[s:s+500]) for s in range(0,4220,500)],
        'shortlisted':len(candidate_list),'near_protected_rejected':len(blocked),'counters':dict(counters),
        'seed':SEED,'raw_sha256':raw_digest,'existing_sha256':sha(EXISTING),'preserved_hashes':seals,
        'holdout_files':holdout_files,'policy':['Public validation/test texts never used as new train candidates.',
            'All legacy split texts, prior pilots, rejected QC reviews and attempted evaluation replacements protected.',
            'Exact and token-set Jaccard >=0.9 checked against protected text; selected examples mutually checked.',
            'Source star ratings and numeric labels not used to select or annotate these candidates.',
            'Regex cues only route sample selection. Empty labels mean unannotated, never not_mentioned.',
            'Product category/content filtering is heuristic. Human or AI semantic review and replacement still needed.',
            'Do not add these 4,220 to the train loader until labels/QC have been reviewed.']}
    dump(OUT/'report.json',report)
    print(json.dumps({k:report[k] for k in ['target_train','existing_labeled_train','additional_selected_unlabeled','products','batch_sizes','additional_groups']},ensure_ascii=False),flush=True)

if __name__=='__main__':main()
