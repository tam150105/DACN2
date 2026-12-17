"""Select an additional 15,216 train candidates; never accept drafts as labels."""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path
from ai.prepare_skincare_20000 import suggest
from ai.prepare_skincare_evaluation import PrefixNearIndex,jsonlines,triage
from ai.prepare_skincare_pilot import ASPECTS,GROUPS,tokens,ascii_text
from ai.prepare_skincare_v2_stage import CUES
from ai.draft_skincare_4220 import content_flags
from ai.focused_repair_snapshot import sha
from ai.workflow_data import verify_snapshot

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'data/processed/bamibert_targeted492_20261026'
POOL=ROOT/'data/processed/skincare_20000_work_20261025'
OLD=ROOT/'data/processed/skincare_20000_candidates_20261025'
OUT=ROOT/'data/processed/skincare35000_candidates_20261027'
RAW=ROOT/'data/raw/vietnamese-skincare-reviews/raw_source/reviews_final_cleaned.csv'
SEED='skincare35000-stage1-20261027'
COUNT=15216
CAP=350  # <=1% of the planned35k, including already-existing reviews.


def save(path,rows):
    with path.open('w',encoding='utf-8') as f:
        for r in rows:f.write(json.dumps(r,ensure_ascii=False)+'\n')


def main():
    if OUT.exists():raise FileExistsError('Preserve candidate revisions')
    manifest=verify_snapshot(BASE)
    original_hashes={s:sha(BASE/f'{s}.jsonl') for s in ('train','validation','test')}
    old_report=json.loads((OLD/'report.json').read_text(encoding='utf-8'))
    cache_contract=json.loads((POOL/'contract.json').read_text(encoding='utf-8'))
    assert sha(RAW)==old_report['raw_sha256']==cache_contract['raw_sha256']
    # Reuse the previous raw scan and its protected near-duplicate decisions only
    # while every reported protected split and cache identity remains unchanged.
    for item in old_report['holdout_files']:
        assert sha(ROOT/item['path'])==item['sha256'],item['path']
    for path,digest in old_report['protected_snapshot_hashes'].items():assert sha(Path(path))==digest
    candidates=list(jsonlines(POOL/'candidate_pool.jsonl'))
    assert len(candidates)==old_report['shortlisted']==175177
    print('Verified cached raw pool:',len(candidates),flush=True)
    blocked=set(json.loads((POOL/'near_blocked_complete.json').read_text(encoding='utf-8')))
    assert all(type(i) is int and 0<=i<len(candidates) for i in blocked)
    assert len(blocked)==old_report['near_protected_rejected']
    index=PrefixNearIndex(candidates)
    def block(indices):
        for i in indices:
            if i in blocked:continue
            blocked.add(i)
            for token in index.prefix(index.sets[i]):index.postings[token].discard(i)
    # The index was built before filtering so cached indexes refer to identical rows.
    initial_blocked=set(blocked);blocked.clear();block(initial_blocked)
    protected=set();seen_screen=set();skin=[]
    screening_work=ROOT/'artifacts/skincare35000_screening_20261027'
    cached_screen=None
    if (screening_work/'screening_complete.json').exists():
        cached_screen=json.loads((screening_work/'screening_complete.json').read_text(encoding='utf-8'))
        assert cached_screen['base_manifest_sha256']==sha(BASE/'manifest.json')
        assert cached_screen['pool_sha256']==sha(POOL/'candidate_pool.jsonl')
        block(cached_screen['blocked'])
        protected.update(cached_screen['protected_hashes']);seen_screen.update(cached_screen['queried_hashes'])
        print('Reused completed current-split screening.',flush=True)
    previous_protected=set()
    previous_base=ROOT/'data/processed/bamibert_skincare_coverage_v4_20261024'
    for split in ('train','validation','test'):
        previous_protected.update(r['text_hash'] for r in jsonlines(previous_base/f'{split}.jsonl'))
    def screen(text,h):
        protected.add(h)
        if h in seen_screen:return
        seen_screen.add(h)
        if h not in previous_protected:block(index.find(tokens(text)))
    for split in ('train','validation','test'):
        for r in jsonlines(BASE/f'{split}.jsonl'):
            screen(r['text'],r['text_hash'])
            if split=='train' and r['source']=='skincare':skin.append(r)
        print('Screened current',split,flush=True)
    assert len(skin)==19784
    # Also exclude all 15k old candidates, including quarantined/rejected ones.
    provenance_paths=[OLD/'selection_provenance.jsonl',
        ROOT/'data/processed/skincare_train5000_refined_v2_20261024/selection_provenance_v2.jsonl',
        ROOT/'data/processed/skincare_train5000_preparation_20261024/selection_provenance.jsonl']
    provenance={}
    for path in provenance_paths:
        for r in jsonlines(path):
            screen(r.get('content',r.get('text','')),r['text_hash'])
            provenance[r['text_hash']]=r
    # Later R5 replacements came from the cached raw pool rather than the old
    # 15k selection file. Recover their product IDs without protecting the pool.
    for r in candidates:provenance.setdefault(r['text_hash'],r)
    product_counts=Counter()
    unmapped=[]
    for r in skin:
        p=provenance.get(r['text_hash'],r)
        if not p.get('item_id'):unmapped.append(r['id'])
        else:product_counts[str(p['item_id'])]+=1
    assert not unmapped,('Cannot enforce combined product cap',len(unmapped))
    quarantine_paths=[ROOT/'data/processed/skincare_15000_adjudicated_r15_20261025/content_quarantine.jsonl']
    quarantine_paths+=sorted((ROOT/'data/raw').glob('*quarantine*/*.jsonl'))
    for path in quarantine_paths:
        for r in jsonlines(path):
            text=r.get('content',r.get('text'))
            if text:
                from ai.prepare_fashion import fingerprint
                # Force screen quarantines even if a historical cache saw its hash
                # as protected text but not this later content adjudication.
                h=r.get('text_hash',fingerprint(text));protected.add(h)
                block(index.find(tokens(text)));seen_screen.add(h)
    counts=Counter(cached_screen['content_counts'] if cached_screen else {})
    # Heuristic content checks; quality is not guaranteed by absence of flags.
    for i,r in enumerate(candidates):
        if i in blocked:continue
        reason=triage(r['content'])
        flags=content_flags(r['content'])
        if r['text_hash'] in protected:reason='protected_exact'
        elif flags:reason='content_flags:'+','.join(flags)
        if reason:counts[reason]+=1;block([i])
    print('Eligible pool:',len(candidates)-len(blocked),flush=True)
    protected_blocked=set(blocked)
    screening_work=ROOT/'artifacts/skincare35000_screening_20261027'
    screening_work.mkdir(exist_ok=True)
    (screening_work/'screening_complete.json').write_text(json.dumps({
        'base_manifest_sha256':sha(BASE/'manifest.json'),'pool_sha256':sha(POOL/'candidate_pool.jsonl'),
        'blocked':sorted(blocked),'protected_hashes':sorted(protected),'queried_hashes':sorted(seen_screen),
        'product_counts':dict(product_counts),'content_counts':dict(counts)},ensure_ascii=False),encoding='utf-8')
    quotas={'natural':.40,'skin_reaction':.20,'pending_or_descriptive':.15,
        'skin_suitability':.10,'skincare_effectiveness':.10,'skincare_texture':.05}
    cue={a:re.compile(CUES[a]) for a in quotas if a not in ('natural','pending_or_descriptive')}
    pending=re.compile(r'\b(chua dung|chua su dung|chua biet|hy vong|hi vong|binh thuong|tam duoc|dang sua|dang gel|ket cau)\b')
    rank=lambda i:hashlib.sha256((SEED+candidates[i]['text_hash']).encode()).digest()
    order=sorted(range(len(candidates)),key=rank)
    selected=[];shortfalls={}
    def take(i,target):
        r=candidates[i];item=str(r['item_id'])
        if i in blocked or product_counts[item]>=CAP:return False
        selected.append({**{k:v for k,v in r.items() if k!='_rank'},'selection_target':target})
        product_counts[item]+=1
        block(index.find(index.sets[i]))
        # Empty token sets must still not allow the same candidate twice.
        block([i]);return True
    for group in GROUPS:
        subset=[i for i in order if candidates[i]['group']==group]
        start=len(selected)
        for target,fraction in quotas.items():
            target_count=int((COUNT//3)*fraction);n=0
            for i in subset:
                if n==target_count:break
                if target!='natural':
                    flat=ascii_text(candidates[i]['content'])
                    if not (pending.search(flat) if target=='pending_or_descriptive' else cue[target].search(flat)):continue
                if take(i,target):n+=1
            shortfalls[group+':'+target]=target_count-n
        for i in subset:
            if len(selected)-start==COUNT//3:break
            take(i,'group_quota_fill')
        print('Selected',group,len(selected)-start,flush=True)
    for i in order:
        if len(selected)==COUNT:break
        take(i,'cross_group_fallback')
    print('Final selected:',len(selected),'; unique:',len({r['text_hash'] for r in selected}),flush=True)
    assert len(selected)==COUNT and len({r['text_hash'] for r in selected})==COUNT,(len(selected),len({r['text_hash'] for r in selected}))
    assert not {r['text_hash'] for r in selected}&protected
    assert max(product_counts.values())<=CAP
    selected.sort(key=lambda r:hashlib.sha256((SEED+':order:'+r['text_hash']).encode()).digest())
    OUT.mkdir(parents=True)
    drafts=[]
    for i,r in enumerate(selected,1):
        r['pilot_id']=f'SKIN-35K-{i:05d}'
        labels,evidence,flags,adjustments=suggest(r['content'])
        drafts.append({k:r[k] for k in ('pilot_id','content','text_hash','product_name','group')}|
            {'labels':labels,'evidence':evidence,'content_qc_flags':flags,'rule_adjustments':adjustments,
             'reviewed':False,'gold':False,'eligible_for_training':False,'status':'proposal_requires_review',
             'label_origin':'weak_rules_only_not_human_or_teacher','purpose':'train_expansion_only'})
    save(OUT/'selection_provenance.jsonl',selected)
    save(OUT/'weak_drafts_15216.jsonl',drafts)
    for n,start in enumerate(range(0,COUNT,500),1):
        payload={'schema_version':1,'dataset_id':f'skincare35k-{n:02d}-20261027','taxonomy':'skincare-v1','records':drafts[start:start+500]}
        (OUT/f'draft_batch_{n:02d}.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf-8')
    assert all(sha(BASE/f'{s}.jsonl')==h for s,h in original_hashes.items())
    report={'target_skincare_train':35000,'existing_skincare_train':19784,'selected_new_candidates':COUNT,
        'potential_total_after_acceptance':19784+COUNT,'accepted_new_train_rows':0,
        'new_by_group':dict(Counter(r['group'] for r in selected)),
        'selection_targets':dict(Counter(r['selection_target'] for r in selected)),
        'products_new':len({r['item_id'] for r in selected}),'combined_product_cap':CAP,
        'max_combined_rows_per_product':max(product_counts.values()),'quota_shortfalls':shortfalls,
        'content_rejection_counts':dict(counts),'near_threshold':'token_set_jaccard >=0.9, accent-folded',
        'protected_rows_queried_this_pass':len(seen_screen),'blocked_before_selection':len(protected_blocked),
        'base_snapshot_manifest_sha256':sha(BASE/'manifest.json'),'protected_snapshot_hashes':original_hashes,
        'cached_pool_sha256':sha(POOL/'candidate_pool.jsonl'),'cached_near_exclusions_sha256':sha(POOL/'near_blocked_complete.json'),
        'raw_sha256':sha(RAW),'reused_raw_scan_rows':old_report['counts']['raw_scanned'],
        'public_holdout_protection':'reused verified prior pool near exclusions; public source sentiment labels not used',
        'quarantine_files_sha256':{str(p.relative_to(ROOT)):sha(p) for p in quarantine_paths},
        'weak_draft_distribution':{a:dict(Counter(r['labels'][a] for r in drafts)) for a in ASPECTS},
        'all_new_rows_require_review':True,'new_rows_training_ready':False,'training_started':False,'independent_human_gold':False,
        'stage2_plan':{'target':50000,'additional_after_35000_accepted':15000,'selected_yet':False},
        'limitations':['Cached raw shortlist, not a new random population sample.','Heuristic category, content and cue screening is not exhaustive semantic verification.',
            'Selection cues are not sentiment labels. Class balance cannot be claimed until labels are reviewed.',
            '15,216 is a candidate count; excluded or ambiguous rows may need replacements before freezing35k.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:report[k] for k in ('selected_new_candidates','new_by_group','products_new','new_rows_training_ready')},ensure_ascii=False),flush=True)


if __name__=='__main__':main()
