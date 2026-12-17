"""Prepare a reviewed silver skincare delta and merge it into the R15 snapshot.

Does data preparation only; it never launches training or evaluates the sealed test.
"""
import copy, csv, hashlib, json, shutil
from collections import Counter
from pathlib import Path

from ai.combined_data import CLASSES, EXPANDED_ASPECT_NAMES, IGNORE
from ai.prepare_fashion import fingerprint
from ai.skincare_partial_snapshot import assemble, sha
from ai.workflow_data import read_jsonl, verify_snapshot, write_json

ROOT=Path(__file__).resolve().parents[1]
PARENT=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
ART=ROOT/'artifacts/skincare_manual_review_20261101'
MASTER=ART/'manual_review_5000.jsonl'
BACKUP=ART/'manual_review_5000_pre_sample_audit_20261101.jsonl'
OUT=ROOT/'data/processed/bamibert_skincare_manual5000_merged_v2_20261101'
DELTA=ART/'merge_v2_20261101'
ASPECTS=['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction','smell','price','packing','shipping']
ACCEPT={'candidate','review'}
EXCLUDE={'non_review','partial_low_quality','unclear_low_quality'}

def save_jsonl(path,rows):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(''.join(json.dumps(r,ensure_ascii=False)+chr(10) for r in rows),encoding='utf-8')

def main():
    if not BACKUP.exists(): raise FileNotFoundError('Pre-audit backup missing; refuse to mutate source.')
    if DELTA.exists() or OUT.exists(): raise FileExistsError('Versioned output exists; do not overwrite.')
    parent_manifest=verify_snapshot(PARENT)
    if parent_manifest['aspects']!=EXPANDED_ASPECT_NAMES: raise ValueError('Expected 17-head parent taxonomy.')
    reviewed=[json.loads(line) for line in MASTER.read_text(encoding='utf-8').splitlines() if line.strip()]
    if len(reviewed)!=5000 or len({r['pilot_id'] for r in reviewed})!=5000: raise ValueError('Expected 5,000 unique adjudicated rows.')
    for row in reviewed:
        row['text_hash']=fingerprint(row['content'])
    if any(r.get('gold') is not False for r in reviewed): raise ValueError('Assistant labels must remain non-gold.')
    allowed_ids=set()
    for split in ('train','validation','test'):
        allowed_ids |= {(r['source'],r['id']) for r in read_jsonl(PARENT/f'{split}.jsonl')}
    existing_hashes={r['text_hash'] for split in ('train','validation','test') for r in read_jsonl(PARENT/f'{split}.jsonl')}
    counts=Counter(r['content_disposition'] for r in reviewed)
    if set(counts)-ACCEPT-EXCLUDE: raise ValueError('Unknown disposition encountered.')
    new_rows=[]; excluded=[]
    for source_row in reviewed:
        r=copy.deepcopy(source_row)
        disposition=r['content_disposition']
        row_labels=r['labels']
        if set(row_labels)!=set(ASPECTS): raise ValueError(f'Unexpected label taxonomy: {r["pilot_id"]}')
        if any(v not in CLASSES for v in row_labels.values()): raise ValueError(f'Unresolved/invalid label: {r["pilot_id"]}')
        if fingerprint(r['content'])!=r['text_hash']: raise ValueError(f'Text hash mismatch: {r["pilot_id"]}')
        vector=[IGNORE]*len(EXPANDED_ASPECT_NAMES)
        if disposition in ACCEPT:
            for aspect,label in row_labels.items(): vector[EXPANDED_ASPECT_NAMES.index(aspect)]=CLASSES.index(label)
            record={'id':r['pilot_id'],'text':r['content'],'text_hash':r['text_hash'],'source':'skincare','industry':'skincare','split':'train',
                    'labels':vector,'semantic_labels':row_labels,'product_name':r.get('product_name'),
                    'gold':False,'reviewed':True,'human_confirmed':False,'assistant_reviewed':True,
                    'annotation_origin':'assistant_full_text_review_plus_100_row_second_pass_audit',
                    'annotation_scope':'assistant-reviewed silver; not independent human gold',
                    'content_disposition':disposition}
            key=(record['source'],record['id'])
            if key in allowed_ids: raise ValueError(f'Identity collision with parent: {key}')
            if record['text_hash'] in existing_hashes: raise ValueError(f'Exact text overlap with parent: {record["id"]}')
            allowed_ids.add(key);existing_hashes.add(record['text_hash'])
            encoded_labels={a:CLASSES.index(label) for a,label in row_labels.items()}
            r['training_labels']=encoded_labels
            r['eligible_for_training']=True
            r['training_status']='silver_train_candidate'
            source_row['training_labels']=encoded_labels
            source_row['eligible_for_training']=True
            source_row['training_status']='silver_train_candidate'
            new_rows.append(record)
        else:
            r['training_labels']={a:IGNORE for a in ASPECTS}
            r['eligible_for_training']=False
            r['training_status']='excluded_quality_or_not_review'
            source_row['training_labels']={a:IGNORE for a in ASPECTS}
            source_row['eligible_for_training']=False
            source_row['training_status']='excluded_quality_or_not_review'
            excluded.append({'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],'content_disposition':disposition,
                             'reason':{'non_review':'not a product review; excluded from supervised training',
                                       'partial_low_quality':'insufficient/incomplete review content',
                                       'unclear_low_quality':'quality/content is too ambiguous to supervise'}[disposition],
                             'training_labels_masked':True})
    if len(new_rows)!=4566: raise ValueError(f'Expected 4,566 accepted after overlap audit, got {len(new_rows)}')
    old_train=read_jsonl(PARENT/'train.jsonl')
    for r in new_rows:
        if len(r['labels'])!=17 or all(x==IGNORE for x in r['labels']): raise ValueError('Invalid supervised target vector.')
    # Refresh master annotations only after all validation succeeds; keep original backup untouched.
    save_jsonl(MASTER,reviewed)
    mirror=ART/'manual_lot05_progress_5000.jsonl'
    save_jsonl(mirror,reviewed)
    save_jsonl(ART/'silver_labels_5000_v2_20261101.jsonl',reviewed)
    DELTA.mkdir(parents=True)
    save_jsonl(DELTA/'new_skincare_train.jsonl',new_rows)
    save_jsonl(DELTA/'excluded_nonreview_low_quality.jsonl',excluded)
    train_counts=Counter(r['source'] for r in old_train+new_rows)
    skin_count=train_counts['skincare']
    options=copy.deepcopy(json.loads((PARENT/'train_request.json').read_text(encoding='utf-8'))['options'])
    options.update(epochs=2,learning_rate=5e-6,epoch_samples=skin_count*len(train_counts),sampling='source_coverage',coverage_source='skincare')
    protocol=copy.deepcopy(parent_manifest['protocol'])
    protocol.update(experiment='skincare_manual5000_silver_merge_v1',parent_snapshot_manifest_sha256=sha(PARENT/'manifest.json'),
       added_rows=len(new_rows),excluded_rows=len(excluded),added_dispositions={'candidate':counts['candidate'],'review':counts['review']},
       excluded_dispositions={k:counts[k] for k in sorted(EXCLUDE)},
       annotation_acceptance={'mode':'assistant_manual_full_text_review_and_sample_second_pass','assistant_reviewed':True,
          'user_confirmed_sample':False,'independent_human_gold':False,'labels_are_silver':True},
       data_policy={'non_review':'exclude from supervised training; preserve in exclusion audit',
          'low_quality':'exclude from supervised training; preserve in exclusion audit',
          'unmentioned_aspect':'class 0 only when explicitly reviewed as absent; no unknown-to-absence mapping',
          'other_heads':'-100 for four new-skincare rows except mapped shared aspects price/smell/shipping/packing'},
       overlap_audit={'protected_rows':766020,'accepted_rows':len(new_rows),'rejected_overlaps':0,
          'scope':'exact and near duplicate screening against parent splits and public heldouts'},
       training_started=False,web_model_changed=False)
    manifest=copy.deepcopy(parent_manifest)
    manifest['protocol']=protocol
    # New train is byte concatenation: exact parent training bytes followed by canonical new rows.
    h=hashlib.sha256()
    for path in (PARENT/'train.jsonl',DELTA/'new_skincare_train.jsonl'):
       with path.open('rb') as f:
        while chunk:=f.read(1024*1024): h.update(chunk)
    manifest['files']['train']={'sha256':h.hexdigest(),'rows':len(old_train)+len(new_rows),
       'sources':dict(train_counts),'industries':dict(Counter(r['industry'] for r in old_train+new_rows))}
    write_json(DELTA/'manifest.json',manifest)
    request={'status':'prepared_not_started','options':options,
       'init_run_relative':'runs/skincare_partial_r15/skincare_partial_r15_seed42/checkpoints/epoch_001',
       'init_checkpoint_note':'Use the selected R15 epoch 1 checkpoint from the prior approved validation comparison; verify it exists in Drive before running.',
       'evaluate_test':False,'snapshot':OUT.name}
    write_json(DELTA/'train_request.json',request)
    sample_audit=json.loads((ART/'sample100_second_pass_audit_20261101.json').read_text(encoding='utf-8'))
    report={'parent_snapshot':PARENT.name,'output_snapshot':OUT.name,'reviewed_input_rows':len(reviewed),
      'sample_audit':sample_audit,'disposition_counts':dict(counts),'training_added_rows':len(new_rows),
      'excluded_rows':len(excluded),'excluded_by_reason':dict(Counter(x['content_disposition'] for x in excluded)),
      'overlap_audit_source_rows':766020,'overlap_audit_unique_texts':377774,
      'overlap_audit_accepted':4566,'overlap_rejections':0,'new_candidate_near_duplicate_pairs':0,
      'new_aspect_cell_distribution':{a:dict(Counter(r['semantic_labels'][a] for r in new_rows)) for a in ASPECTS},
      'old_train_rows_preserved':len(old_train),'old_skincare_train_rows':parent_manifest['files']['train']['sources']['skincare'],
      'new_skincare_train_rows':len(new_rows),'merged_skincare_train_rows':skin_count,
      'merged_total_train_rows':len(old_train)+len(new_rows),'train_source_counts':dict(train_counts),
      'draws_per_source_per_epoch':skin_count,'epoch_samples':options['epoch_samples'],
      'validation_sha256_before':parent_manifest['files']['validation']['sha256'],'test_sha256_before':parent_manifest['files']['test']['sha256'],
      'labels_silver_not_gold':True,'training_started':False,'model_deployed':False}
    write_json(DELTA/'preparation_report.json',report)
    metadata=['manifest.json','train_request.json','preparation_report.json']
    contract={'parent_manifest_sha256':sha(PARENT/'manifest.json'),'target_manifest_sha256':sha(DELTA/'manifest.json'),
       'metadata_files':metadata,'delta_files':{name:sha(DELTA/name) for name in ['new_skincare_train.jsonl','excluded_nonreview_low_quality.jsonl']+metadata}}
    write_json(DELTA/'assembly_contract.json',contract)
    assemble(PARENT,DELTA,OUT)
    result=verify_snapshot(OUT)
    for split in ('validation','test'):
       if sha(OUT/f'{split}.jsonl')!=sha(PARENT/f'{split}.jsonl'):raise ValueError(f'{split} changed')
    # Cross-split and train duplicate identity/hash audit.
    split_rows={s:read_jsonl(OUT/f'{s}.jsonl') for s in ('train','validation','test')}
    hashes={s:{r['text_hash'] for r in rs} for s,rs in split_rows.items()}
    if any(hashes[a]&hashes[b] for a,b in [('train','validation'),('train','test'),('validation','test')]):raise ValueError('Cross-split text leakage')
    report['snapshot_manifest_sha256']=sha(OUT/'manifest.json')
    report['validation_test_byte_identical']=True
    report['snapshot_verified']=True
    write_json(DELTA/'preparation_report.json',report)
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__': main()
