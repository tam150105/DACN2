"""Select 15k new unique candidates and weak drafts; never freeze them as training gold."""
import csv
import hashlib
import heapq
import json
import re
from collections import Counter,defaultdict
from pathlib import Path
from ai.audit_skincare import ROOT,DATA,fingerprint
from ai.prepare_skincare_pilot import GROUPS,ASPECTS,category,tokens,ascii_text
from ai.prepare_skincare_v2_stage import protected_texts,sha,CUES
from ai.prepare_skincare_evaluation import PrefixNearIndex,jsonlines,triage
from ai.prepare_skincare_test_replacements import protected_records,OUT as TEST
from ai.skincare_draft_evidence import evidence_suggestions
from ai.draft_skincare_4220 import content_flags
from ai.refine_skincare_5000_v2 import refine,repair_folded_false_positives
from ai.workflow_data import write_json,verify_snapshot

BASE=ROOT/'data/processed/bamibert_skincare_coverage_v4_20261024'
OUT=ROOT/'data/processed/skincare_20000_candidates_20261025'
RAW=DATA/'raw_source/reviews_final_cleaned.csv'
SEED='skincare-20000-expansion-20261025'
PRODUCT_CAP=200  # At most 1% of the planned combined 20k per product.
TARGETS={'natural':.40,'pending_or_descriptive':.20,'skin_reaction':.15,
         'skin_suitability':.10,'skincare_effectiveness':.10,'skincare_texture':.05}


def suggest(text):
    flags=content_flags(text)
    labels,evidence,flags=evidence_suggestions(text,None,flags)
    draft={'content':text,'labels':labels,'content_qc_flags':flags,'draft_method':'phrase_scoped_rule_preannotation'}
    labels,changes=refine(draft)
    labels,repairs=repair_folded_false_positives({**draft,'labels':labels})
    # Hope about fit is not observed fit. Mixed/observed timelines abstain.
    if re.search(r'(?:hy vọng|hi vọng|hy vong|hi vong|mong là|mong la|mong sẽ|mong se).{0,45}?(?:hợp|hop)',text.casefold()):
        observed=re.search(r'(?:đã dùng|đã sử dụng|mình dùng hợp|không hợp|rất hợp)',text.casefold())
        labels['skin_suitability']='uncertain' if observed else 'neutral'
        evidence['skin_suitability']['decision']='hope_is_not_observed_fit; weak suggestion only'
    if flags:labels={a:'uncertain' for a in ASPECTS}
    return labels,evidence,flags,{**changes,**repairs}


def main():
    if OUT.exists():raise FileExistsError('Preserve candidate revisions')
    verify_snapshot(BASE)
    protected,holdout_files=protected_texts()
    oldrows={s:list(jsonlines(BASE/f'{s}.jsonl')) for s in ('train','validation','test')}
    existing=[r for r in oldrows['train'] if r['source']=='skincare']
    assert len(existing)==5000
    prior=protected_records()
    prior+=list(jsonlines(TEST/'training_exclusions.jsonl'))
    for p in sorted(TEST.glob('replacement*.jsonl')):prior+=list(jsonlines(p))
    for p in (ROOT/'data/raw').glob('skincare*quarantine*/*.jsonl'):prior+=list(jsonlines(p))
    for p in [ROOT/'data/processed/skincare_train5000_preparation_20261024/selection_provenance.jsonl',
              ROOT/'data/processed/skincare_train5000_refined_v2_20261024/selection_provenance_v2.jsonl']:
        prior+=list(jsonlines(p))
    prior.append(json.loads((ROOT/'artifacts/skincare_coverage_audit_v4_20261024/quarantined_template.json').read_text(encoding='utf-8'))['row'])
    for r in prior:protected.add(r['text_hash'])
    legacy=[ROOT/f'data/processed/{folder}/{split}.jsonl' for folder in ('combined','public_v2_grouped') for split in oldrows]
    for rows in oldrows.values():protected.update(r['text_hash'] for r in rows)
    for p in legacy:protected.update(r['text_hash'] for r in jsonlines(p))
    before={str(BASE/f'{s}.jsonl'):sha(BASE/f'{s}.jsonl') for s in oldrows}
    before[str(BASE/'manifest.json')]=sha(BASE/'manifest.json')
    raw_hash=sha(RAW)
    cache=ROOT/'data/processed/skincare_20000_work_20261025'
    cache.mkdir(exist_ok=True)
    cache_contract={'version':'expanded-pool-v2','raw_sha256':raw_hash,
        'protected_hash_set_sha256':hashlib.sha256('\n'.join(sorted(protected)).encode()).hexdigest()}
    if (cache/'contract.json').exists():
        assert json.loads((cache/'contract.json').read_text())==cache_contract,'Selection cache inputs changed'
    else:write_json(cache/'contract.json',cache_contract)
    buckets=defaultdict(list);seen=set();counts=Counter();categories={}
    regex={a:re.compile(CUES[a]) for a in TARGETS if a not in ('natural','pending_or_descriptive')}
    pending=re.compile(r'\b(chua dung|chua su dung|chua biet|hy vong|hi vong|binh thuong|tam duoc|dang sua|dang gel|ket cau)\b')
    csv.field_size_limit(10_000_000)
    cached_pool_exists=(cache/'candidate_pool.jsonl').exists()
    print('Scanning/caching expanded raw pool...',flush=True)
    with RAW.open(encoding='utf-8-sig',newline='') as stream:
        for line,r in enumerate(csv.DictReader(stream),2):
            if cached_pool_exists:break
            counts['raw_scanned']+=1
            if counts['raw_scanned']%200000==0:print('Raw scanned:',counts['raw_scanned'],flush=True)
            name=r['product_name']
            if name not in categories:categories[name]=category(name)
            group=categories[name]
            if group not in GROUPS:counts['outside_scope']+=1;continue
            text=r['comment'] or '';key=fingerprint(text).hex()
            if key in protected:counts['protected_exact']+=1;continue
            if key in seen:counts['duplicate_raw']+=1;continue
            seen.add(key)
            flag=triage(text)
            flat=ascii_text(text)
            if flag or re.search(r'\[ten san pham\]|mau nhan xet|duoi day la.{0,25}nhan xet|ban co muon minh viet',flat):
                counts['content_screen_rejected']+=1;continue
            if re.search(r'\b(tivi|tu lanh|may giat|cong nghiep hoa|hua quang han|kem tron gia si|set do|ao tay bong|bitcoin|proxy)\b',flat):
                counts['obvious_unrelated']+=1;continue
            hints=[a for a,p in regex.items() if p.search(flat)]
            if pending.search(flat):hints.append('pending_or_descriptive')
            rank=int(hashlib.sha256((SEED+key).encode()).hexdigest(),16)
            row={'raw_row':line,'review_id':r['review_id'],'item_id':r['item_id'],'product_name':name,
                'group':group,'content':text,'text_hash':key,'selection_hints':hints,'_rank':rank}
            for target in hints+['natural']:
                bucket=buckets[(group,target)];limit=60000 if target=='natural' else 5000
                entry=(-rank,key,row)
                if len(bucket)<limit:heapq.heappush(bucket,entry)
                elif rank < -bucket[0][0]:heapq.heapreplace(bucket,entry)
    if (cache/'candidate_pool.jsonl').exists():
        candidates=list(jsonlines(cache/'candidate_pool.jsonl'))
        counts.update(json.loads((cache/'scan_counts.json').read_text()))
    else:
        candidate_map={r['text_hash']:r for heap in buckets.values() for _,_,r in heap}
        candidates=list(candidate_map.values())
        (cache/'candidate_pool.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in candidates),encoding='utf-8')
        write_json(cache/'scan_counts.json',dict(counts))
    index=PrefixNearIndex(candidates);blocked=set();queried=set()
    def block_hits(hits):
        for i in hits:
            if i in blocked:continue
            blocked.add(i)
            for token in index.prefix(index.sets[i]):index.postings[token].discard(i)
    def screen(text,key=None):
        key=key or fingerprint(text).hex()
        if key in queried:return
        queried.add(key);block_hits(index.find(tokens(text)))
    print('Shortlisted:',len(candidates),'; screening near overlaps...',flush=True)
    if (cache/'near_blocked_complete.json').exists():
        block_hits(json.loads((cache/'near_blocked_complete.json').read_text()))
    else:
        for r in prior:screen(r.get('content',r.get('text','')),r.get('text_hash'))
        for rows in oldrows.values():
            for r in rows:screen(r['text'],r['text_hash'])
        for p in legacy:
            for r in jsonlines(p):screen(r['text'],r['text_hash'])
        for relative in ('absa/val_3class_balanced.csv','tests/absa/test_3class_balanced.csv'):
            with (DATA/relative).open(encoding='utf-8-sig',newline='') as stream:
                for i,r in enumerate(csv.DictReader(stream),1):
                    screen(r['content'])
                    if i%100000==0:print(relative,i,flush=True)
        write_json(cache/'near_blocked_complete.json',sorted(blocked))
    print('Eligible by group:',dict(Counter(r['group'] for i,r in enumerate(candidates) if i not in blocked)),flush=True)
    protected_rejected=len(blocked);selected=[];product_counts=Counter(r['item_id'] for r in existing)
    for group in GROUPS:
        subset=sorted([i for i,r in enumerate(candidates) if r['group']==group],key=lambda i:candidates[i]['_rank'])
        group_start=len(selected)
        for target,fraction in TARGETS.items():
            needed=int(5000*fraction);taken=0
            for i in subset:
                if taken==needed:break
                r=candidates[i]
                if i in blocked or product_counts[r['item_id']]>=PRODUCT_CAP:continue
                if target!='natural' and target not in r['selection_hints']:continue
                selected.append({**r,'selection_target':target});product_counts[r['item_id']]+=1;taken+=1
                block_hits(index.find(index.sets[i]))
            counts[f'quota_shortfall_{group}_{target}']=needed-taken
        for i in subset:
            if len(selected)-group_start==5000:break
            r=candidates[i]
            if i in blocked or product_counts[r['item_id']]>=PRODUCT_CAP:continue
            selected.append({**r,'selection_target':'quota_fallback'});product_counts[r['item_id']]+=1
            block_hits(index.find(index.sets[i]))
        print('Selected',group,len(selected)-group_start,flush=True)
    # Group quotas are preferences, not permission to admit duplicates. Fill any
    # shortage from other eligible products and report the resulting composition.
    for i in sorted(range(len(candidates)),key=lambda i:candidates[i]['_rank']):
        if len(selected)==15000:break
        r=candidates[i]
        if i in blocked or product_counts[r['item_id']]>=PRODUCT_CAP:continue
        selected.append({**r,'selection_target':'cross_group_shortfall_fallback'});product_counts[r['item_id']]+=1
        block_hits(index.find(index.sets[i]))
    assert len(selected)==15000 and len({r['text_hash'] for r in selected})==15000
    assert not {r['text_hash'] for r in selected}&protected
    selected.sort(key=lambda r:hashlib.sha256((SEED+':order:'+r['text_hash']).encode()).hexdigest())
    OUT.mkdir(parents=True)
    drafts=[]
    for i,r in enumerate(selected,1):
        r.pop('_rank');r['pilot_id']=f'SKIN-20K-{i:05d}'
        labels,evidence,flags,changes=suggest(r['content'])
        drafts.append({k:r[k] for k in ('pilot_id','content','text_hash','product_name','group')}|
            {'labels':labels,'evidence':evidence,'rule_adjustments':changes,'content_qc_flags':flags,
             'reviewed':False,'gold':False,'label_origin':'weak_rules_not_human_or_teacher',
             'status':'proposed_requires_review','eligible_for_training':False,
             'purpose':'train_expansion_only_not_gold_evaluation'})
    (OUT/'selection_provenance.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in selected),encoding='utf-8')
    (OUT/'weak_drafts_15000.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in drafts),encoding='utf-8')
    for n,start in enumerate(range(0,15000,500),1):
        write_json(OUT/f'draft_batch_{n:02d}.json',{'schema_version':1,'dataset_id':f'skincare-20k-expansion-{n:02d}-20261025',
            'taxonomy':'skincare-v1','records':drafts[start:start+500]})
    assert all(sha(p)==digest for p,digest in before.items()) and sha(RAW)==raw_hash
    report={'target_skincare_train':20000,'preserved_train':5000,'selected_new':15000,
        'new_by_group':dict(Counter(r['group'] for r in selected)),
        'selection_targets':dict(Counter(r['selection_target'] for r in selected)),
        'products_new':len({r['item_id'] for r in selected}),'max_combined_rows_per_product':max(product_counts.values()),
        'product_cap':PRODUCT_CAP,
        'raw_sha256':raw_hash,'protected_snapshot_hashes':before,'holdout_files':holdout_files,
        'shortlisted':len(candidates),'near_protected_rejected':protected_rejected,'counts':dict(counts),
        'draft_label_distribution':{a:dict(Counter(r['labels'][a] for r in drafts)) for a in ASPECTS},
        'draft_rows_with_uncertainty':sum('uncertain' in r['labels'].values() for r in drafts),
        'draft_rows_with_content_flags':sum(bool(r['content_qc_flags']) for r in drafts),
        'seed':SEED,'training_started':False,'new_rows_training_ready':False,'independent_gold':False,
        'limitations':['Category and content screening are heuristic, not exhaustive semantic review.',
            'Selection cues are not sentiment labels; quotas may fall back when scarce.',
            'Teacher confidence will be an uncalibrated model score, not annotation accuracy.',
            'Existing validation/test stay fixed; no new independent gold evaluation created here.']}
    write_json(OUT/'report.json',report)
    print(json.dumps({k:report[k] for k in ('selected_new','new_by_group','products_new','draft_rows_with_uncertainty','draft_rows_with_content_flags')},ensure_ascii=False),flush=True)


if __name__=='__main__':main()
