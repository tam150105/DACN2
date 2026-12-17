"""Freeze the user-accepted 5,000-row skincare train pool and mixed snapshot.

Acceptance permits exploratory training; it never creates human/gold labels or
confirms quality. No optimizer, inference, or heldout scoring is run here.
"""
import json
from collections import Counter
from pathlib import Path
from ai.combined_data import EXPANDED_ASPECT_NAMES,CLASSES,IGNORE
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_v2_stage import vector,sha
from ai.prepare_skincare_evaluation import PrefixNearIndex,jsonlines
from ai.prepare_skincare_pilot import ASPECTS,tokens
from ai.prepare_skincare_test_replacements import ROOT,OUT as TEST,protected_records
from ai.workflow_data import read_jsonl,freeze,verify_snapshot,write_json,validate

BASE=ROOT/'data/processed/bamibert_skincare_mixed_v1_20261023'
SOURCE=ROOT/'data/processed/skincare_train5000_refined_v2_20261024'
DEVELOPMENT=ROOT/'data/processed/skincare_batch2_checked_20261023/combined_development_780.jsonl'
DEST=ROOT/'data/processed/bamibert_skincare_mixed_5000_v2_20261024'
ACCEPTANCE={'mode':'user_accepted_exploratory_labels','date':'2026-10-24',
    'instruction':'Chốt 5.000 skincare train và trộn dữ liệu cũ; tôi tin bạn.',
    'independent_quality_audit_performed':False,'creates_human_confirmation':False,
    'creates_gold_labels':False,'scope':'Freeze the versioned data only; no BamiBERT training in this step.'}


def normalize_expansion(row,lineage):
    if set(row['labels'])!=set(ASPECTS):raise ValueError('Incomplete skincare taxonomy')
    if set(row['labels'].values())-set(CLASSES):raise ValueError('Unresolved expansion label')
    if row.get('gold') or row.get('reviewed'):raise ValueError('Expected unconfirmed v2 source; inspect any new reviewed revision explicitly.')
    if fingerprint(row['content'])!=row['text_hash']:raise ValueError('Text hash changed')
    p=lineage[row['pilot_id']]
    return {'id':row['pilot_id'],'text':row['content'],'text_hash':row['text_hash'],
        'source':'skincare','industry':'skincare','labels':vector(row['labels'],EXPANDED_ASPECT_NAMES),
        'semantic_labels':dict(row['labels']),'gold':False,'reviewed':False,
        'annotation_status':'user_accepted_ai_draft_not_independent_gold',
        'label_origin':row['label_origin'],'label_method':row['label_method'],'draft_id':row['draft_id'],
        'original_annotation_status':row['status'],'original_eligible_for_training':row['eligible_for_training'],
        'eligible_for_training':True,'acceptance_basis':ACCEPTANCE['mode'],
        'purpose':'exploratory_train_under_explicit_user_acceptance',
        'item_id':p['item_id'],'review_id':p['review_id'],'raw_row':p['raw_row'],'group':row['group'],
        'product_name':row['product_name'],'replacement_for':row.get('replacement_for'),
        'annotation_source':str(SOURCE.relative_to(ROOT)/'final_draft_records.jsonl')}


def build_skincare(development,expansion,lineage):
    if len(development)!=780 or len(expansion)!=4220:raise ValueError('Expected 780 + 4220 records')
    accepted=[]
    for original in development:
        labels=vector(original['semantic_labels'],EXPANDED_ASPECT_NAMES)
        if labels!=original['labels']:raise ValueError('Existing vector and semantic labels disagree')
        accepted.append({**original,'labels':labels,'original_purpose':original.get('purpose'),
            'purpose':'exploratory_train_under_explicit_user_acceptance','gold':False,
            'eligible_for_training':True,'acceptance_basis':ACCEPTANCE['mode'],
            'annotation_source':str(DEVELOPMENT.relative_to(ROOT))})
    accepted.extend(normalize_expansion(r,lineage) for r in expansion)
    if len({r['text_hash'] for r in accepted})!=5000:raise ValueError('Skincare text duplicates')
    validate(accepted,EXPANDED_ASPECT_NAMES)
    for r in accepted:
        for a,y in zip(EXPANDED_ASPECT_NAMES,r['labels']):
            if a not in ASPECTS and y!=IGNORE:raise ValueError('Unannotated old head must stay masked')
    return accepted


def main():
    if DEST.exists():raise FileExistsError('Keep snapshots immutable; choose a new version.')
    baseline_manifest=verify_snapshot(BASE)
    revision=json.loads((SOURCE/'finalization_manifest.json').read_text(encoding='utf-8'))
    for name,digest in revision['files'].items():
        if sha(SOURCE/name)!=digest or sha(ROOT/'frontend/public/annotation'/name)!=digest:
            raise ValueError('Published v2 source changed: '+name)
    for name,digest in revision['protected_files_unchanged'].items():
        if sha(ROOT/name)!=digest:raise ValueError('Protected input changed: '+name)
    seal=json.loads((TEST/'test_seal.json').read_text(encoding='utf-8'))
    for name,digest in seal['files'].items():
        if sha(TEST/name)!=digest:raise ValueError('Test reservation changed: '+name)
    inputs=[BASE/'manifest.json',BASE/'train.jsonl',BASE/'validation.jsonl',BASE/'test.jsonl',DEVELOPMENT,
        SOURCE/'finalization_manifest.json',SOURCE/'final_draft_records.jsonl',SOURCE/'selection_provenance_v2.jsonl',
        TEST/'test_seal.json',TEST/'training_exclusions.jsonl',ROOT/'bamibert_source_sqrt_capped/classifier.pt',
        ROOT/'bamibert_source_sqrt_capped/config.json']
    before={str(p.relative_to(ROOT)):sha(p) for p in inputs}
    expansion=list(jsonlines(SOURCE/'final_draft_records.jsonl'))
    published=[r for i in range(1,10) for r in json.loads((SOURCE/f'ai-draft-train5000-v2-batch-{i:02d}.json').read_text(encoding='utf-8'))['records']]
    if expansion!=published:raise ValueError('Canonical expansion differs from published nine batches')
    lineage={r['pilot_id']:r for r in jsonlines(SOURCE/'selection_provenance_v2.jsonl')}
    skincare=build_skincare(read_jsonl(DEVELOPMENT),expansion,lineage)
    sets={s:read_jsonl(BASE/f'{s}.jsonl') for s in ['train','validation','test']}
    legacy=[r for r in sets['train'] if r['source']!='skincare']
    if sum(r['source']=='skincare' for r in sets['train'])!=780:raise ValueError('Unexpected base train composition')
    reserved=[r for r in protected_records() if r.get('public_original_split') in ('validation','test')]
    for path in [TEST/'replacement_proposals.jsonl',*sorted(TEST.glob('replacement_round*.jsonl'))]:reserved+=list(jsonlines(path))
    quarantines=[ROOT/'data/raw/skincare_train5000_quarantine_v2_20261024'/name
                 for name in ['original_unresolved_records.jsonl','rejected_replacement_audit.jsonl']]
    for p in quarantines:
        before[str(p.relative_to(ROOT))]=sha(p);reserved+=list(jsonlines(p))
    holdout=[{'content':r['text']} for s in ['validation','test'] for r in sets[s]]+reserved
    # Only the first 5,000 entries are queried here; duplicated reservations don't
    # falsely fail the self-match requirement on unrelated holdout entries.
    index=PrefixNearIndex([{'content':r['text']} for r in skincare]+holdout)
    for i,words in enumerate(index.sets[:5000]):
        if index.find(words)!=[i]:raise ValueError('Skincare duplicate/holdout conflict: '+skincare[i]['id'])
    print('Verified 5,000 unique skincare reviews; screening legacy train against reserved and new texts...',flush=True)
    excluded=[];kept=[]
    for r in legacy:
        if index.find(tokens(r['text'])):
            excluded.append({'id':r['id'],'source':r['source'],'text_hash':r['text_hash'],
                             'reason':'near_skincare_train_or_reserved_holdout_or_quarantine'})
        else:kept.append(r)
    sets['train']=kept+skincare
    protocol={**baseline_manifest['protocol'],'experiment':'skincare_mixed_5000_v2',
        'annotation_acceptance':ACCEPTANCE,'skincare_train_rows':5000,
        'skincare_train_components':{'accepted_development':780,'user_accepted_v2_ai_drafts':4220},
        'expansion_direct_semantic_reviewed':revision['direct_semantic_draft_rows'],
        'expansion_weak_automatic_labels':revision['weak_automatic_draft_rows'],
        'training_started':False,'annotation_source':'Versioned files, not unexported browser overrides.',
        'source_sampling':'equal_per_source_with_replacement; expected 25% of draws per source; coverage not guaranteed',
        'train_overlap_screen':'Exact hash + token-set Jaccard >=0.9; selected frozen holdouts, eval reservations, train quarantine and new skincare pool.',
        'inherited_legacy_train_exclusions':baseline_manifest['protocol']['train_removed'],
        'additional_legacy_train_exclusions':len(excluded),'inputs_sha256':before,
        'weak_label_limitations':['User acceptance is not independent semantic validation.',
            'All skincare gold flags remain false. Existing reviewed provenance is preserved, not invented.',
            'Expanded skincare comes from ambiguity-filtered/replacement-selected weak drafts; possible easy-example bias.',
            'This step freezes data only; validation/test stay fixed and unscored.']}
    manifest=freeze(sets,DEST,protocol,aspects=EXPANDED_ASPECT_NAMES)
    assert sha(DEST/'validation.jsonl')==sha(BASE/'validation.jsonl')
    assert sha(DEST/'test.jsonl')==sha(BASE/'test.jsonl')
    skincare_path=DEST/'skincare_train_5000.jsonl'
    skincare_path.write_text(''.join(json.dumps(dict(r,split='train'),ensure_ascii=False)+'\n' for r in skincare),encoding='utf-8')
    write_json(DEST/'acceptance.json',ACCEPTANCE)
    write_json(DEST/'additional_legacy_exclusions.json',excluded)
    distribution={a:dict(Counter(r['semantic_labels'][a] for r in skincare)) for a in ASPECTS}
    report={'status':'frozen_user_accepted_exploratory_train','training_started':False,
        'rows':{s:len(rows) for s,rows in sets.items()},'train_sources':dict(Counter(r['source'] for r in sets['train'])),
        'skincare_train_rows':5000,'skincare_validation_rows':sum(r['source']=='skincare' for r in sets['validation']),
        'skincare_test_rows':sum(r['source']=='skincare' for r in sets['test']),
        'groups':dict(Counter(r['group'] for r in skincare)),'label_distribution':distribution,
        'masked_unknown_skincare_cells':sum(y==IGNORE for r in skincare for a,y in zip(EXPANDED_ASPECT_NAMES,r['labels']) if a in ASPECTS),
        'skincare_gold_rows':sum(bool(r['gold']) for r in skincare),
        'additional_legacy_exclusions':len(excluded),'manifest_sha256':sha(DEST/'manifest.json'),
        'skincare_file_sha256':sha(skincare_path),'validation_test_byte_identical_to_previous_snapshot':True,
        'baseline_classifier_sha256':sha(ROOT/'bamibert_source_sqrt_capped/classifier.pt')}
    write_json(DEST/'verification.json',report)
    verify_snapshot(DEST)
    if not all(sha(ROOT/p)==digest for p,digest in before.items()):raise ValueError('An input changed during freeze')
    print(json.dumps({k:report[k] for k in ['status','rows','train_sources','groups','masked_unknown_skincare_cells','additional_legacy_exclusions']},ensure_ascii=False),flush=True)

if __name__=='__main__':main()
