"""Build the first mixed 17-head experiment, keeping original artifacts immutable."""
import json
from collections import Counter
from ai.combined_data import ASPECT_NAMES, EXPANDED_ASPECT_NAMES
from ai.workflow_data import read_jsonl, freeze, verify_snapshot, write_json
from ai.prepare_skincare_evaluation import PrefixNearIndex, jsonlines
from ai.prepare_skincare_test_replacements import ROOT, OUT as TEST, VAL, protected_records
from ai.prepare_skincare_v2_stage import vector, sha
from ai.prepare_skincare_pilot import tokens

DEST=ROOT/'data/processed/bamibert_skincare_mixed_v1_20261023'

def main():
    if DEST.exists():raise FileExistsError(DEST)
    seal=json.loads((TEST/'test_seal.json').read_text(encoding='utf-8'))
    assert all(sha(TEST/name)==digest for name,digest in seal['files'].items())
    legacy=ROOT/'data/processed/public_v2_grouped'
    splits={s:read_jsonl(legacy/f'{s}.jsonl') for s in ['train','validation','test']}
    for rows in splits.values():
        for r in rows:
            assert len(r['labels'])==len(ASPECT_NAMES)
            r['labels']=r['labels']+[-100]*4
    val_payload=json.loads((VAL/'ai_draft_validation_750_v2.json').read_text(encoding='utf-8'))
    skincare_val=[{'id':r['pilot_id'],'text':r['content'],'text_hash':r['text_hash'],'source':'skincare',
        'industry':'skincare','labels':vector(r['labels'],EXPANDED_ASPECT_NAMES),'gold':False,'reviewed':False,
        'annotation_status':'ai_reviewed_not_independent_gold','group':r['group']} for r in val_payload['records']]
    splits['validation']+=skincare_val
    splits['test']+=read_jsonl(TEST/'test_750.jsonl')
    development=read_jsonl(ROOT/'data/processed/skincare_batch2_checked_20261023/combined_development_780.jsonl')
    candidates=splits['train']+development
    exclusions={r['text_hash'] for r in jsonlines(TEST/'training_exclusions.jsonl')}
    # All attempted/removed evaluation candidates remain protected as challenge data.
    reserved=[r for r in protected_records() if r.get('public_original_split') in ('validation','test')]
    for p in [TEST/'replacement_proposals.jsonl',*sorted(TEST.glob('replacement_round*.jsonl'))]:
        reserved+=list(jsonlines(p))
    holdouts=[{'content':r['text']} for s in ['validation','test'] for r in splits[s]]+reserved
    near=PrefixNearIndex(holdouts)
    kept=[];removed=[];seen=set()
    for r in candidates:
        reason=('reserved_text' if r['text_hash'] in exclusions else
                'duplicate_train_text' if r['text_hash'] in seen else
                'near_holdout_or_quarantine' if near.find(tokens(r['text'])) else None)
        if reason:
            removed.append({'id':r['id'],'source':r['source'],'text_hash':r['text_hash'],'reason':reason})
        else:
            kept.append(r);seen.add(r['text_hash'])
    splits['train']=kept
    protocol={'experiment':'skincare_mixed_v1','selection':'validation_only_equal_domain_mean_f1',
        'test_policy':'sealed; score only after selecting configuration; never use test to revise labels/prompts/early-stop',
        'skincare_evaluation':'AI-reviewed, seen-product, ambiguity-filtered; not independent human gold',
        'legacy_evaluation':'regression on prior public splits, not a new independent benchmark',
        'baseline_history_limitation':'Remote Colab baseline snapshot has not been byte-verified against local legacy inputs. Confirm original training manifest before confirmatory test reporting.',
        'train_overlap_screen':'exact and token-set Jaccard >=0.9 against final holdouts and attempted evaluation texts',
        'legacy_label_quality':'Legacy labels retained; no new claim that existing source text is spam-free.',
        'source_sampling':'equal_per_source_with_replacement; four sources expected; not proportional to raw row count',
        'train_removed':len(removed),'train_removed_reasons':dict(Counter(r['reason'] for r in removed)),
        'test_seal_sha256':sha(TEST/'test_seal.json'),
        'inputs_sha256':{str(p.relative_to(ROOT)):sha(p) for p in
            [legacy/'train.jsonl',legacy/'validation.jsonl',legacy/'test.jsonl',
             ROOT/'data/processed/skincare_batch2_checked_20261023/combined_development_780.jsonl',
             VAL/'ai_draft_validation_750_v2.json',TEST/'test_750.jsonl']}}
    manifest=freeze(splits,DEST,protocol,aspects=EXPANDED_ASPECT_NAMES)
    write_json(DEST/'excluded_train_rows.json',removed)
    verify_snapshot(DEST)
    print(json.dumps({'rows':{s:len(r) for s,r in splits.items()},'sources':manifest['files']['train']['sources'],
        'removed':dict(Counter(r['reason'] for r in removed))},ensure_ascii=False))

if __name__=='__main__':main()
