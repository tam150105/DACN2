"""Select 10,650 train-only candidates without accepting proposed labels."""
import csv
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_pilot import category, GROUPS, ASPECTS, ascii_text, tokens
from ai.prepare_skincare_evaluation import PrefixNearIndex, triage, jsonlines
from ai.prepare_skincare_20000 import suggest

ROOT = Path(__file__).resolve().parents[1]
PARENT = ROOT/'data/processed/bamibert_skincare_neutral_review_20261108'
RAW = ROOT/'data/raw/vietnamese-skincare-reviews/raw_source/reviews_final_cleaned.csv'
OLD = ROOT/'data/processed/skincare35000_semantic_review_v7_20261101/annotations_15216.jsonl'
MANUAL = ROOT/'artifacts/skincare_manual_review_20261101/manual_review_5000.jsonl'
OUT = ROOT/'artifacts/skincare35k_delta_20261108'
N = 10650
SEED = 'skincare35k-delta-20261108'

def sha(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def dump(p, value):
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')

def save(p, rows):
    with p.open('w', encoding='utf-8', newline='\n') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False)+'\n')

def main():
    if OUT.exists():
        raise FileExistsError('Versioned selection exists; preserve it.')
    OUT.mkdir()
    csv.field_size_limit(10_000_000)
    manifest = json.loads((PARENT/'manifest.json').read_text(encoding='utf-8'))
    assert manifest['files']['train']['rows'] == 113025
    assert manifest['files']['train']['sources']['skincare'] == 24350
    protected = set()
    product_counts = Counter()
    for split in ('train','validation','test'):
        assert sha(PARENT/f'{split}.jsonl') == manifest['files'][split]['sha256']
        for r in jsonlines(PARENT/f'{split}.jsonl'):
            protected.add(fingerprint(r['text']))
            if split=='train' and r['source']=='skincare':
                product_counts[r.get('product_name','')] += 1
    # Public heldouts: protect text only; labels never inform selection.
    public = [ROOT/'data/raw/vietnamese-skincare-reviews'/s for s in
              ('absa/val_3class_balanced.csv','tests/absa/test_3class_balanced.csv',
               'rating_splits/rating_val.csv','tests/rating/rating_test.csv',
               'tests/rating/rating_benchmark_1000.csv')]
    public = [p for p in public if p.is_file()]
    for p in public:
        with p.open(encoding='utf-8-sig', newline='') as f:
            for r in csv.DictReader(f):
                text = r.get('content',r.get('comment',r.get('text','')))
                if text:
                    protected.add(fingerprint(text))
    old = {fingerprint(r['content']):r for r in jsonlines(OLD)}
    rejected = set()
    for r in jsonlines(MANUAL):
        if r.get('content_disposition') not in ('candidate','review'):
            rejected.add(fingerprint(r['content']))
    quarantine_paths = sorted((ROOT/'data/raw').glob('*quarantine*/*.jsonl'))
    for p in quarantine_paths:
        for r in jsonlines(p):
            text = r.get('content',r.get('text',''))
            if text:
                rejected.add(fingerprint(text))
    rejected.update(fingerprint(r['content']) for r in old.values()
                    if r.get('content_disposition') not in (None,'candidate','review'))
    protected |= rejected
    counts = Counter(); seen = set(); candidates = []
    with RAW.open(encoding='utf-8-sig', newline='') as f:
        for line, r in enumerate(csv.DictReader(f), 2):
            counts['raw_rows'] += 1
            text = r.get('comment',''); h = fingerprint(text)
            if h in seen:
                continue
            seen.add(h)
            group = category(r['product_name'])
            if group not in GROUPS:
                continue
            if h in protected:
                counts['exact_protected_or_rejected'] += 1; continue
            if triage(text):
                counts['content_triage_excluded'] += 1; continue
            candidates.append({'content':text,'text_hash':h,'group':group,
                'item_id':str(r['item_id']),'product_name':r['product_name'],
                'raw_line':line,'previous_draft_id':old.get(h,{}).get('pilot_id')})
    # Prefer recoverable drafts, then deterministic fresh ranking. Screen every
    # candidate against heldout/current/quarantine text via the same near rule.
    rank = lambda r: hashlib.sha256((SEED+r['text_hash']).encode()).digest()
    candidates.sort(key=lambda r:(not bool(r['previous_draft_id']),rank(r)))
    print('Exact-screened candidate pool:',len(candidates),flush=True)
    eligible_pool_size=len(candidates)
    # Limit the search reservoir, never the protected corpus. Keep recoverable
    # drafts and explicit target cues ahead of generic fresh reviews.
    target_cue=re.compile(r'\b(kich ung|di ung|cham chich|nong rat|ngua|noi mun|len mun|khong hop|ko hop|hop da|hop voi da|phu hop voi da)\b')
    candidates.sort(key=lambda r:(not bool(r['previous_draft_id']),
        not bool(target_cue.search(ascii_text(r['content']))),rank(r)))
    reservoir=[]
    for group in GROUPS:
        reservoir.extend([r for r in candidates if r['group']==group][:10000])
    candidates=reservoir
    print('Near-screening stratified reservoir:',len(candidates),flush=True)
    index = PrefixNearIndex(candidates); blocked = set()
    queried=set()
    def block(words):
        identity=frozenset(words)
        if identity in queried:return
        queried.add(identity)
        for i in index.find(words):
            if i not in blocked:
                blocked.add(i)
                for t in index.prefix(index.sets[i]):
                    index.postings[t].discard(i)
    for split in ('train','validation','test'):
        for r in jsonlines(PARENT/f'{split}.jsonl'):
            block(tokens(r['text']))
        print('Near screened',split,flush=True)
    for p in public:
        with p.open(encoding='utf-8-sig', newline='') as f:
            for r in csv.DictReader(f):
                text=r.get('content',r.get('comment',r.get('text','')))
                if text: block(tokens(text))
        print('Near screened public',p.name,flush=True)
    for p in quarantine_paths:
        for r in jsonlines(p):
            text=r.get('content',r.get('text',''))
            if text: block(tokens(text))
    for r in jsonlines(MANUAL):
        if r.get('content_disposition') not in ('candidate','review'):
            block(tokens(r['content']))
    near_protected = len(blocked)
    # Cues are selection strata, never labels or claims about model accuracy.
    reaction = re.compile(r'\b(kich ung|di ung|cham chich|nong rat|ngua|noi mun|len mun|man do|khong rat|khong cay)\b')
    fit = re.compile(r'\b(khong hop|ko hop|k hop|hop da|hop voi da|phu hop voi da|da.{0,20}hop|khong phu hop)\b')
    selected=[];targets=Counter(); groups=Counter(); selected_indices=[]
    def take(i, target):
        r=candidates[i]
        if i in blocked or product_counts[r['product_name']]>=700: return False
        selected.append({**r,'selection_target':target})
        selected_indices.append(i); targets[target]+=1; groups[r['group']]+=1
        product_counts[r['product_name']]+=1
        block(index.sets[i]); blocked.add(i)
        return True
    for group in GROUPS:
        subset=[i for i,r in enumerate(candidates) if r['group']==group]
        for target, quota, cue in [('skin_reaction',1065,reaction),('skin_suitability',1065,fit),('natural',1420,None)]:
            n=0
            for i in subset:
                if n>=quota: break
                if cue is not None and not cue.search(ascii_text(candidates[i]['content'])):continue
                if take(i,target): n+=1
        for i in subset:
            if groups[group]>=3550:break
            take(i,'group_fill')
    for i in range(len(candidates)):
        if len(selected)>=N:break
        take(i,'cross_group_fill')
    assert len(selected)==N and len({r['text_hash'] for r in selected})==N
    assert not {r['text_hash'] for r in selected}&protected
    selected.sort(key=rank)
    drafts=[]
    for n,r in enumerate(selected,1):
        r['pilot_id']=f'SKIN-35D-{n:05d}'
        labels,evidence,flags,changes=suggest(r['content'])
        drafts.append({**r,'labels':labels,'evidence':evidence,'content_qc_flags':flags,
            'reviewed':False,'gold':False,'human_confirmed':False,'eligible_for_training':False,
            'status':'rule_draft_requires_review','label_origin':'weak_rules_not_manual',
            'purpose':'train_only','rule_adjustments':changes})
    save(OUT/'selection_provenance.jsonl',selected)
    save(OUT/'weak_drafts_10650.jsonl',drafts)
    report={'existing_skincare_train':24350,'candidate_new_rows':N,'target_after_acceptance':35000,
        'existing_total_train':113025,'target_total_after_acceptance':123675,
        'reused_candidate_texts':sum(bool(r['previous_draft_id']) for r in selected),
        'fresh_candidate_texts':sum(not r['previous_draft_id'] for r in selected),
        'by_group':dict(groups),'by_selection_target':dict(targets),
        'near_protected_rejected':near_protected,'screening_counts':dict(counts),
        'exact_screened_pool_rows':eligible_pool_size,'near_screened_reservoir_rows':len(candidates),
        'parent_manifest_sha256':sha(PARENT/'manifest.json'),'raw_sha256':sha(RAW),
        'protected_files':{str(p.relative_to(ROOT)):sha(p) for p in public},
        'quarantine_files':{str(p.relative_to(ROOT)):sha(p) for p in quarantine_paths},
        'dedup':'NFKC/casefold/whitespace SHA256; accent-folded token Jaccard >=0.90',
        'training_started':False,'new_training_rows_accepted':0,
        'note':'Selection cues and rule labels are fallible proposals; no human-gold claim.'}
    dump(OUT/'selection_report.json',report)
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)

if __name__=='__main__':main()
