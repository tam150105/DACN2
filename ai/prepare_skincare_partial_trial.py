"""Freeze user-authorized exploratory weak/partial labels; preserve holdouts."""
import copy
import csv
import json
from collections import Counter
from pathlib import Path

from ai.workflow_data import read_jsonl,validate,verify_snapshot,write_json
from ai.skincare_partial_snapshot import sha,assemble
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_evaluation import PrefixNearIndex
from ai.prepare_skincare_pilot import tokens

ROOT=Path(__file__).resolve().parents[1]
PARENT=ROOT/'data/processed/bamibert_skincare_coverage_v4_20261024'
SOURCE=ROOT/'data/processed/skincare_15000_adjudicated_r15_20261025'
AUDIT=ROOT/'artifacts/skincare_partial_train_audit_20261025'
OUT=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
DELTA=ROOT/'artifacts/skincare_partial_colab_20261025/delta'

def main():
    if OUT.exists() or DELTA.exists():raise FileExistsError('Keep snapshot/package versions immutable')
    manifest=verify_snapshot(PARENT)
    candidates=read_jsonl(SOURCE/'non_quarantined_candidates.jsonl')
    sample=read_jsonl(AUDIT/'final_audit_64.jsonl')
    decisions=json.loads((AUDIT/'final_audit_decisions.json').read_text(encoding='utf-8'))
    assert len(sample)==len(decisions['codes'])==64
    patch={r['pilot_id']:(r,decisions['codes'][i]) for i,r in enumerate(sample)}
    audit_log=[]
    for r in candidates:
        r['labels']=dict(r['labels'])
        if r['pilot_id'] in patch:
            p,code=patch[r['pilot_id']];assert r['content']==p['content'] and r['text_hash']==p['text_hash']
            label=manifest['classes'][code] if code<4 else 'uncertain'
            audit_log.append({**p,'after':label,'note':decisions['notes'].get(str(p['n']),'Full review read for this target aspect; label supported.'),'independent_human_gold':False})
            r['labels'][p['aspect']]=label
    write_json(AUDIT/'final_audit_report.json',{'rows':64,'target_cells':64,'changed_cells':sum(r['proposed']!=r['after'] for r in audit_log),
        'independent_human_gold':False,'interpretation':'Stratified assistant development review, no population accuracy claim.'})
    (AUDIT/'final_audit_applied.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in audit_log),encoding='utf-8')
    # Index candidates and screen source text ONLY. No holdout labels used in selection.
    index=PrefixNearIndex(candidates);blocked={};protected_hashes=set()
    for split in ['validation','test','train']:
        for count,r in enumerate(read_jsonl(PARENT/f'{split}.jsonl'),1):
            protected_hashes.add(r['text_hash'])
            for i in index.find(tokens(r['text'])):blocked.setdefault(i,'near_or_exact_parent_'+split)
            if count%20000==0:print('Screened parent',split,count,flush=True)
    # Public ABSA validation/test are protected by text; source sentiment ignored.
    raw=ROOT/'data/raw/vietnamese-skincare-reviews'
    seen=set();csv.field_size_limit(10_000_000)
    for relative in ['absa/val_3class_balanced.csv','tests/absa/test_3class_balanced.csv']:
        path=raw/relative
        if not path.exists():raise FileNotFoundError('Cannot complete public heldout overlap audit: '+str(path))
        with path.open(encoding='utf-8-sig',newline='') as f:
            for r in csv.DictReader(f):
                text=r['content'];h=fingerprint(text)
                if h in seen:continue
                seen.add(h);protected_hashes.add(h)
                for i in index.find(tokens(text)):blocked.setdefault(i,'near_or_exact_public_heldout')
        print('Screened public heldout texts',relative,len(seen),flush=True)
    selected=[];selected_indices=set();rejections=[]
    for i,r in enumerate(candidates):
        reason=blocked.get(i)
        if not reason and r['text_hash'] in protected_hashes:reason='exact_protected_hash'
        if not reason and any(j in selected_indices for j in index.find(index.sets[i])):reason='near_duplicate_new_train'
        labels=[manifest['classes'].index(r['labels'][a]) if a in r['labels'] and r['labels'][a]!='uncertain' else -100 for a in manifest['aspects']]
        if not reason and all(v==-100 for v in labels):reason='no_supervised_cell'
        if reason:
            rejections.append({'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],'reason':reason});continue
        assert fingerprint(r['content'])==r['text_hash']
        selected_indices.add(i)
        selected.append({'id':r['pilot_id'],'text':r['content'],'text_hash':r['text_hash'],'source':'skincare','industry':'skincare','split':'train',
            'labels':labels,'semantic_labels':r['labels'],'group':r['group'],'product_name':r['product_name'],
            'gold':False,'reviewed':False,'human_confirmed':False,'annotation_origin':'r15_weak_rules_and_assistant_target_review',
            'annotation_source':str(SOURCE.relative_to(ROOT)).replace('\\','/'),'source_eligible_for_training':r['eligible_for_training'],
            'experimental_training_authorization':'user requested trial snapshot with partial labels on 2026-10-25',
            'partial_supervision':any(v==-100 for a,v in zip(manifest['aspects'],labels) if a in r['labels']),
            'final_audit_override':next((x for x in audit_log if x['pilot_id']==r['pilot_id'] and x['proposed']!=x['after']),None)})
    validate(selected,manifest['aspects'])
    assert len({r['text_hash'] for r in selected})==len(selected)
    DELTA.mkdir(parents=True)
    def save(name,rows):(DELTA/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    save('new_skincare_train.jsonl',selected);save('excluded_new_candidates.jsonl',rejections)
    old_train=read_jsonl(PARENT/'train.jsonl');counts=Counter(r['source'] for r in old_train+selected)
    skin=counts['skincare'];options=copy.deepcopy(json.loads((PARENT/'train_request.json').read_text(encoding='utf-8'))['options'])
    options.update(learning_rate=5e-6,epochs=2,patience=1,epoch_samples=skin*len(counts),sampling='source_coverage',coverage_source='skincare')
    protocol={k:manifest['protocol'][k] for k in ['selection','test_policy','skincare_evaluation','legacy_evaluation','baseline_history_limitation'] if k in manifest['protocol']}
    protocol.update(experiment='skincare_partial_r15_exploratory',parent_snapshot_manifest_sha256=sha(PARENT/'manifest.json'),
        inputs_sha256={'r15_context':sha(SOURCE/'context_15000.jsonl'),'final_audit':sha(AUDIT/'final_audit_decisions.json')},
        skincare_train_rows=skin,skincare_train_components={'preserved_coverage_v4':5000,'new_partial_r15':len(selected)},
        init_checkpoint='Drive runs/skincare5000_coverage_v4/skincare5000_coverage_v4_seed42 selected best',
        annotation_acceptance={'mode':'user_authorized_exploratory_partial_weak_labels','independent_human_gold':False,
            'date':'2026-10-25','scope':'trial snapshot and Colab preparation; no local training'},
        label_limitations='Weak automatic labels remain; partial target audit does not establish full dataset accuracy.',
        loss_mask_policy='Unknown skincare cells and all unrelated heads = -100; no unknown-to-absence default.',
        source_sampling='Each skincare once per epoch; equal number of replay draws from each legacy source.',
        training_started=False,web_model_changed=False)
    target=copy.deepcopy(manifest);target['protocol']=protocol
    # Hash actual concatenated bytes rather than reserializing legacy reviews.
    import hashlib
    h=hashlib.sha256()
    for path in [PARENT/'train.jsonl',DELTA/'new_skincare_train.jsonl']:
        with path.open('rb') as f:
            while chunk:=f.read(1024*1024):h.update(chunk)
    assert (PARENT/'train.jsonl').read_bytes().endswith(b'\n')
    target['files']['train']={'sha256':h.hexdigest(),'rows':len(old_train)+len(selected),'sources':dict(counts),
        'industries':dict(Counter(r['industry'] for r in old_train+selected))}
    write_json(DELTA/'manifest.json',target)
    write_json(DELTA/'train_request.json',{'status':'prepared_not_started','options':options,'init_run_relative':'runs/skincare5000_coverage_v4/skincare5000_coverage_v4_seed42','evaluate_test':False})
    report={'new_candidates':len(candidates),'new_train_rows':len(selected),'new_exclusions':len(rejections),
        'exclusion_reasons':dict(Counter(r['reason'] for r in rejections)),'old_train_rows_preserved':len(old_train),
        'old_skincare_rows_preserved':5000,'total_train':len(old_train)+len(selected),'skincare_train':skin,
        'train_source_counts':dict(counts),'draws_per_source_per_epoch':skin,'epoch_samples':options['epoch_samples'],
        'new_rows_with_partial_skincare_labels':sum(r['partial_supervision'] for r in selected),
        'unknown_skincare_cells_masked':sum(v=='uncertain' for r in selected for v in r['semantic_labels'].values()),
        'new_label_distribution':{a:dict(Counter(r['semantic_labels'][a] for r in selected)) for a in candidates[0]['labels']},
        'validation_test_byte_identical':True,'public_heldout_unique_texts_screened':len(seen),
        'final_target_audit_cells':64,'final_target_audit_changed_cells':sum(r['proposed']!=r['after'] for r in audit_log),
        'experimental_only':True,'independent_human_gold':False,'training_started':False}
    write_json(DELTA/'preparation_report.json',report)
    metadata=['manifest.json','train_request.json','preparation_report.json']
    contract={'parent_manifest_sha256':sha(PARENT/'manifest.json'),'target_manifest_sha256':sha(DELTA/'manifest.json'),
        'metadata_files':metadata,'delta_files':{name:sha(DELTA/name) for name in ['new_skincare_train.jsonl']+metadata}}
    write_json(DELTA/'assembly_contract.json',contract)
    assemble(PARENT,DELTA,OUT)
    for split in ['validation','test']:assert sha(OUT/f'{split}.jsonl')==sha(PARENT/f'{split}.jsonl')
    verify_snapshot(PARENT);verify_snapshot(OUT)
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)

if __name__=='__main__':main()
