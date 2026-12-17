"""Publish an immutable revised annotation dataset, not a training/gold snapshot."""
import hashlib
import json
from collections import Counter
from ai.audit_skincare import ROOT
from ai.prepare_skincare_pilot import ASPECTS
from ai.prepare_skincare_evaluation import PrefixNearIndex,jsonlines,dump
from ai.prepare_skincare_v2_stage import sha
from ai.refine_skincare_5000_v2 import OUT,RAW_QC,repair_folded_false_positives

V1=ROOT/'outputs/skincare_train5000_draft_20261024'
ORIGINAL=ROOT/'data/processed/skincare_train5000_preparation_20261024'
PUBLIC=ROOT/'frontend/public/annotation'


def main():
    if (OUT/'finalization_manifest.json').exists():raise FileExistsError('Published revision exists.')
    source_manifest=json.loads((V1/'publication_manifest.json').read_text(encoding='utf-8'))
    for entry in source_manifest['batch_files']:
        assert sha(ROOT/entry['path'])==entry['sha256']
    diagnostics=json.loads((V1/'diagnostics.json').read_text(encoding='utf-8'))
    protected={ROOT/'bamibert_source_sqrt_capped/classifier.pt':diagnostics['baseline_classifier_sha256'],
        ROOT/'data/processed/skincare_validation_refined_v2_20261023/ai_draft_validation_750_v2.json':diagnostics['validation_sha256'],
        ROOT/'data/processed/skincare_test_review_20261023/test_seal.json':diagnostics['test_seal_sha256']}
    assert all(sha(p)==digest for p,digest in protected.items())
    original_rows=json.loads((ORIGINAL/'annotation_4220.json').read_text(encoding='utf-8'))['records']
    original_prov={r['pilot_id']:r for r in jsonlines(ORIGINAL/'selection_provenance.jsonl')}
    kept=list(jsonlines(OUT/'retained_records.jsonl'))
    repairs=Counter()
    for r in kept:
        labels,changes=repair_folded_false_positives(r)
        r['labels']=labels;r['final_scope_repairs']=changes;repairs.update(changes.keys())
    new=list(jsonlines(OUT/'replacement_proposals_v2b.jsonl'))
    audit=json.loads((OUT/'replacement_audit_decisions.json').read_text(encoding='utf-8'))
    audit_lookup={r['candidate_id']:r for r in audit['records']}
    additional=list(jsonlines(OUT/'replacement_audit_additional.jsonl'))
    extra_lookup={r['pilot_id']:r for r in additional}
    extra_decisions=json.loads((OUT/'replacement_additional_decisions.json').read_text(encoding='utf-8'))
    extra_labels={r['candidate_id']:r for r in extra_decisions['records']}
    final_new=[]
    for r in new:
        decision=audit_lookup.get(r['candidate_id'])
        if decision and decision['codes']=='DROP':
            r=extra_lookup[r['pilot_id']]
            decision=extra_labels[r['candidate_id']]
        if decision:
            r={**r,'labels':dict(zip(ASPECTS,[audit['codebook'][c] for c in decision['codes']])),
                'draft_method':'assistant_direct_semantic_read_v2','semantic_review_note':decision['reason']}
        final_new.append(r)
    assert len(kept)==2161 and len(final_new)==2059
    by_slot={r['pilot_id']:r for r in kept}
    by_slot.update({r['replacement_for']:r for r in final_new})
    final=[by_slot[r['pilot_id']] for r in original_rows]
    assert len(final)==4220 and len({r['text_hash'] for r in final})==4220
    for r in final:
        assert set(r['labels'])==set(ASPECTS) and set(r['labels'].values())<=set(['not_mentioned','negative','neutral','positive'])
    assert Counter(r['group'] for r in final)==Counter(r['group'] for r in original_rows)
    development=list(jsonlines(ROOT/'data/processed/skincare_batch2_checked_20261023/combined_development_780.jsonl'))
    validation=json.loads((ROOT/'data/processed/skincare_validation_refined_v2_20261023/ai_draft_validation_750_v2.json').read_text(encoding='utf-8'))['records']
    test=list(jsonlines(ROOT/'data/processed/skincare_test_review_20261023/test_750.jsonl'))
    check=final+[{'content':r['text']} for r in development]+validation+[{'content':r['text']} for r in test]
    near=PrefixNearIndex(check)
    for i,words in enumerate(near.sets[:4220]):assert near.find(words)==[i],f'Near duplicate at {i}'
    blank=[];drafts=[];lineage=[]
    class_text={'not_mentioned':'Không đề cập','negative':'Tiêu cực','neutral':'Trung lập','positive':'Tích cực'}
    for old,r in zip(original_rows,final):
        replaced=old['pilot_id']!=r['pilot_id']
        base={k:r[k] for k in ['pilot_id','group','product_name','content','text_hash']}
        base.update(labels={},reviewed=False,reviewer='',notes='',evidence='',status='unlabeled',gold=False,
                    purpose='revised_train_annotation_candidate_not_training_ready')
        if replaced:base['replacement_for']=old['pilot_id']
        direct=r.get('draft_method','').startswith('assistant_direct_semantic_read')
        notes=('[AI đọc trực tiếp — chưa duyệt độc lập] ' if direct else '[Nháp tự động v2 — chưa duyệt] ')
        notes+=r.get('semantic_review_note','Nháp từ cụm từ và phạm vi có dấu, chưa được đọc ngữ nghĩa riêng toàn bộ; cần đối chiếu nội dung.')
        if r.get('v2_changes') or r.get('final_scope_repairs') or r.get('additional_v2_repairs'):
            notes+=' Đã sửa phạm vi có dấu và/hoặc nhãn suy nhầm từ tên trường.'
        if replaced:notes+=' Thay '+old['pilot_id']+' bằng câu raw khác; bản cũ giữ riêng.'
        annotated={**base,'labels':r['labels'],'notes':notes,'evidence':'Đối chiếu nguyên văn: '+r['content'],
            'label_origin':'ai_draft','draft_id':'skincare-train5000-v2-20261024','reviewed':False,'reviewer':'',
            'gold':False,'eligible_for_training':False,'status':'ai_draft_pending_human_review',
            'label_method':'assistant_direct_semantic_read' if direct else 'weak_scope_and_phrase_preannotation',
            'content_qc_suggestion':'not_independently_assessed_as_clean','updated_at':'2026-10-24'}
        blank.append(base);drafts.append(annotated)
        lineage.append({**(r if replaced else original_prov[old['pilot_id']]),'pilot_id':r['pilot_id'],
                        'original_slot':old['pilot_id'],'resolution':'replacement' if replaced else 'retained'})
    files=[]
    method='Versioned weak draft: 807 automated scope resolutions plus 114 directly resolved originals; 2059 unresolved originals reserved, not all declared junk. Raw replacements use phrase/scope screening with 84 recorded direct audit attempts. No independent human gold or BamiBERT training. Ambiguous rows are preserved outside this easier selected training subset.'
    for i,start in enumerate(range(0,4220,500),1):
        num=f'{i:02d}';dataset_id=f'skincare-train5000-expansion-v2-batch{i}-20261024'
        payload={'schema_version':1,'dataset_id':dataset_id,'taxonomy':'skincare-v1',
            'revision_summary':'Bản v2 · đã chốt nháp/thay câu khó · chưa duyệt độc lập','records':blank[start:start+500]}
        data_name=f'train5000-v2-batch-{num}.json';draft_name=f'ai-draft-train5000-v2-batch-{num}.json'
        assert not (PUBLIC/data_name).exists() and not (PUBLIC/draft_name).exists()
        dump(OUT/data_name,payload);dump(PUBLIC/data_name,payload)
        draft={'schema_version':1,'dataset_id':dataset_id,'taxonomy':'skincare-v1','method':method,
               'draft_id':'skincare-train5000-v2-20261024','dataset_sha256':sha(OUT/data_name),
               'records':drafts[start:start+500]}
        dump(OUT/draft_name,draft);dump(PUBLIC/draft_name,draft)
        files.extend([data_name,draft_name])
    (OUT/'selection_provenance_v2.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in lineage),encoding='utf-8')
    (OUT/'final_draft_records.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in drafts),encoding='utf-8')
    final_counts=Counter((r if r.get('replacement_for') else original_prov[r['pilot_id']])['item_id'] for r in final)
    report={'rows':4220,'retained':2161,'replacements':2059,'same_product_replacements':sum(r.get('same_product',False) for r in final_new),
        'original_uncertain':2980,'automated_full_row_resolutions':807,'direct_original_read':120,'direct_original_kept':114,
        'replacement_audit_attempts':84,'replacement_audit_rejected':4,
        'remaining_uncertain_in_published_draft':0,'remaining_qc_in_published_draft':0,
        'direct_semantic_draft_rows':sum(r['label_method']=='assistant_direct_semantic_read' for r in drafts),
        'weak_automatic_draft_rows':sum(r['label_method']!='assistant_direct_semantic_read' for r in drafts),
        'gold_rows':0,'human_confirmed':0,'training_started':False,'scope_false_positive_repairs':dict(repairs),
        'groups':dict(Counter(r['group'] for r in final)),'max_per_product':max(final_counts.values()),
        'distribution':{a:dict(Counter(r['labels'][a] for r in final)) for a in ASPECTS},
        'raw_sha256':json.loads((OUT/'replacement_preparation.json').read_text())['raw_sha256'],
        'protected_files_unchanged':{str(p.relative_to(ROOT)):sha(p) for p in protected},
        'files':{name:sha(PUBLIC/name) for name in files},'method':method,
        'limitations':['Zero uncertain labels is a result of selection/replacement, not proof of semantic correctness.',
            'Weak suggestions still need independent review before treating them as trusted training labels.',
            'Hard examples were preserved, not all classified as junk. Selected easier examples may bias the train distribution.',
            'No validation/test revisions or model test scoring. Old draft and human browser work are retained through revision migration/archive routes.']}
    assert all(sha(p)==digest for p,digest in protected.items())
    dump(OUT/'finalization_manifest.json',report)
    print(json.dumps({k:report[k] for k in ['rows','retained','replacements','same_product_replacements','remaining_uncertain_in_published_draft','direct_semantic_draft_rows','weak_automatic_draft_rows','max_per_product','scope_false_positive_repairs']}),flush=True)

if __name__=='__main__':main()
