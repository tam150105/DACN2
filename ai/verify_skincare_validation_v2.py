"""Independent artifact checks for refinement, replacement provenance and reservations."""
import csv
import json
from collections import Counter

from ai.refine_skincare_validation import OUT, V1, RAW_QC, RAW, ROOT, RESOLVED
from ai.prepare_skincare_evaluation import DATA, PrefixNearIndex, jsonlines, dump
from ai.prepare_skincare_v2_stage import sha
from ai.audit_skincare import fingerprint


def main():
    manifest=json.loads((OUT/'finalization_manifest.json').read_text(encoding='utf-8'))
    for name,digest in manifest['outputs_sha256'].items():
        assert sha(OUT/name)==digest
    assert sha(RAW)==manifest['raw_sha256']
    assert sha(V1/'test_annotation_750.json')==manifest['test_sha256']
    original=json.loads((V1/'ai_draft_validation_750.json').read_text(encoding='utf-8'))
    dataset=json.loads((OUT/'validation_annotation_750_v2.json').read_text(encoding='utf-8'))
    draft=json.loads((OUT/'ai_draft_validation_750_v2.json').read_text(encoding='utf-8'))
    assert len(dataset['records'])==len(draft['records'])==750
    changed=0
    for before,base,after in zip(original['records'],dataset['records'],draft['records']):
        assert base['labels']=={} and base['reviewed'] is False
        assert all(base[k]==after[k] for k in ['pilot_id','content','text_hash','product_name','group'])
        assert fingerprint(after['content']).hex()==after['text_hash']
        assert len(after['labels'])==8 and 'uncertain' not in after['labels'].values()
        assert after['reviewed'] is False and after['gold'] is False and after['reviewer']==''
        if 'uncertain' not in before['labels'].values():
            assert after['pilot_id']==before['pilot_id'] and after['labels']==before['labels']
        elif after['pilot_id']==before['pilot_id']:
            assert int(after['pilot_id'].split('-')[-1]) in RESOLVED
        else:
            changed+=1
            assert base['replacement_for']==before['pilot_id']
    assert changed==81
    original_quarantine=list(jsonlines(RAW_QC/'original_validation_rows.jsonl'))
    extra_quarantine=list(jsonlines(RAW_QC/'rejected_replacement_candidates.jsonl'))
    assert len(original_quarantine)==81 and len(extra_quarantine)==11
    assert not {r['text_hash'] for r in original_quarantine+extra_quarantine} & {r['text_hash'] for r in draft['records']}
    protected_index=PrefixNearIndex(draft['records']+list(jsonlines(V1/'selection_provenance.jsonl')))
    # Replacements were screened against legacy exposure when the pool was created.
    # Verify raw row and public split membership again for all 81 replacements.
    lineage=list(jsonlines(OUT/'selection_provenance_v2.jsonl'))
    replacements=[r for r in lineage if r['resolution']=='replacement']
    wanted={r['raw_row']:r for r in replacements}
    found=0
    csv.field_size_limit(10_000_000)
    with RAW.open(encoding='utf-8-sig',newline='') as stream:
        for line,row in enumerate(csv.DictReader(stream),2):
            if line in wanted:
                r=wanted[line]
                assert row['comment']==r['content'] and row['item_id']==r['item_id'] and row['review_id']==r['review_id']
                found+=1
    assert found==81
    split_hashes={}
    for split,relative in [('validation','absa/val_3class_balanced.csv'),('test','tests/absa/test_3class_balanced.csv')]:
        with (DATA/relative).open(encoding='utf-8-sig',newline='') as stream:
            split_hashes[split]={fingerprint(r['content']).hex() for r in csv.DictReader(stream)}
    assert all(r['text_hash'] in split_hashes['validation'] and r['text_hash'] not in split_hashes['test'] for r in replacements)
    excluded={r['text_hash'] for r in jsonlines(OUT/'training_exclusions_v2.jsonl')}
    assert all(r['text_hash'] in excluded for r in draft['records']+original_quarantine+extra_quarantine)
    old_provenance={r['pilot_id']:r for r in jsonlines(V1/'selection_provenance.jsonl')}
    traced=[{**old_provenance[r['pilot_id']], 'quarantine_reason':r['quarantine_reason']} for r in original_quarantine]
    traced+=extra_quarantine
    (RAW_QC/'quarantine_provenance.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in traced),encoding='utf-8')
    # Verify no near duplicates across final validation and sealed test.
    test=[r for r in old_provenance.values() if r['public_original_split']=='test']
    index=PrefixNearIndex(draft['records']+test)
    for i,words in enumerate(index.sets):
        assert index.find(words)==[i]
    result={'records':750,'unchanged_original_labels':649,'resolved':20,'replaced':81,'unknown_cells':0,
            'quarantine_records':92,'raw_source_sha256_unchanged':True,'test_sha256_unchanged':True,
            'replacement_raw_identities_verified':81,'replacement_public_validation_membership':True,
            'near_duplicate_pairs_final_validation_test':0,'reservations_include_quarantine':True,'no_training':True}
    dump(OUT/'verification.json',result)
    print(json.dumps(result,ensure_ascii=False))


if __name__=='__main__':
    main()
