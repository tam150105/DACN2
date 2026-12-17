"""Publish a versioned AI-reviewed validation draft; keep quarantine and test intact."""
import csv
import json
from collections import Counter

from ai.refine_skincare_validation import OUT, V1, ROOT, RAW, RAW_QC, RESOLVED
from ai.prepare_skincare_evaluation import PrefixNearIndex, jsonlines, dump
from ai.prepare_skincare_pilot import tokens
from ai.prepare_skincare_v2_stage import ASPECTS, sha
from ai.audit_skincare import fingerprint

CODE={'N':'not_mentioned','0':'neutral','-':'negative','+':'positive'}


def main():
    if (OUT/'finalization_manifest.json').exists():
        raise FileExistsError('Preserve published revision.')
    preparation=json.loads((OUT/'preparation.json').read_text(encoding='utf-8'))
    original=json.loads((V1/'ai_draft_validation_750.json').read_text(encoding='utf-8'))
    original_blank=json.loads((V1/'validation_annotation_750.json').read_text(encoding='utf-8'))
    assert sha(V1/'test_annotation_750.json')==preparation['test_annotation_sha256']
    assert sha(V1/'ai_draft_validation_750.json')==preparation['original_draft_sha256']
    attempts=[]
    for name in ['replacement_proposals.jsonl','replacement_additional_round2.jsonl','replacement_additional_round3.jsonl']:
        attempts.extend(jsonlines(OUT/name))
    decisions={}
    for line in (OUT/'replacement_review.tsv').read_text(encoding='utf-8').splitlines():
        fields=line.split(maxsplit=2)
        assert fields[0] not in decisions
        decisions[fields[0]]=(fields[1],fields[2] if len(fields)>2 else '')
    assert set(decisions)=={r['candidate_id'] for r in attempts}
    chosen={}
    discarded=[]
    for r in attempts:
        codes,reason=decisions[r['candidate_id']]
        if codes=='DROP':
            discarded.append({**r,'quarantine_reason':reason,'eligible_for_training':False,'purpose':'challenge_or_content_qc_not_deleted'})
        else:
            assert len(codes)==8 and set(codes).issubset(CODE)
            assert r['replaces_id'] not in chosen
            chosen[r['replaces_id']]=(r,dict(zip(ASPECTS,[CODE[c] for c in codes])))
    assert len(chosen)==81 and len(discarded)==11
    draft_records=[]
    blank_records=[]
    lineage=[]
    original_provenance={r['pilot_id']:r for r in jsonlines(V1/'selection_provenance.jsonl')}
    for r,unlabeled in zip(original['records'],original_blank['records']):
        n=int(r['pilot_id'].split('-')[-1])
        if r['pilot_id'] in chosen:
            candidate,labels=chosen[r['pilot_id']]
            newid=f'SKIN-VAL-V2R-{n:04d}'
            base={k:candidate[k] for k in ['group','product_name','content','text_hash']}
            base.update(pilot_id=newid,labels={},reviewed=False,purpose='validation_candidate_ai_reviewed_not_gold',replacement_for=r['pilot_id'])
            note='[AI rà lại — chưa duyệt độc lập] Review thay thế được đọc trực tiếp theo guideline tám khía cạnh; không dùng sao/nhãn nguồn.'
            row={**base,'labels':labels,'notes':note,'evidence':'','reviewed':False,'reviewer':'','label_origin':'ai_draft',
                 'draft_id':'assistant-validation-v2-20261023','gold':False,'status':'ai_draft_pending_human_review',
                 'content_qc_suggestion':'assistant_reviewed_no_flag_not_independent_gold','updated_at':'2026-10-23'}
            lineage.append({**candidate,'pilot_id':newid,'resolution':'replacement'})
        else:
            row={**r,'labels':dict(r['labels'])}
            if n in RESOLVED:
                overrides,reason=RESOLVED[n]
                row['labels'].update(overrides)
                row.update(notes='[AI rà lại — chưa duyệt độc lập] '+reason,
                           draft_id='assistant-validation-v2-20261023',
                           content_qc_suggestion='assistant_reviewed_no_flag_not_independent_gold',updated_at='2026-10-23')
            base=dict(unlabeled)
            lineage.append({**original_provenance[r['pilot_id']],'resolution':'resolved_keep' if n in RESOLVED else 'unchanged'})
        assert 'uncertain' not in row['labels'].values() and len(row['labels'])==8
        draft_records.append(row);blank_records.append(base)
    assert len(draft_records)==750 and len({r['pilot_id'] for r in draft_records})==750
    assert len({r['text_hash'] for r in draft_records})==750
    test_records=[r for r in jsonlines(V1/'selection_provenance.jsonl') if r['public_original_split']=='test']
    complete=draft_records+test_records
    near_index=PrefixNearIndex(complete)
    for i,words in enumerate(near_index.sets):
        assert near_index.find(words)==[i], f'Near duplicate in final evaluation: {i}'
    assert dict(Counter(r['group'] for r in draft_records))=={'moisturizer':250,'serum':250,'sunscreen':250}
    dataset_id='skincare-validation-candidate-v2-20261023'
    summary='Đã rà 101 câu: chốt 20, thay 81 · Nhãn AI chưa duyệt độc lập'
    blank_payload={**original_blank,'dataset_id':dataset_id,'revision_summary':summary,'records':blank_records}
    draft_payload={**original,'dataset_id':dataset_id,'draft_id':'assistant-validation-v2-20261023',
                   'revision_summary':summary,'records':draft_records,
                   'method':'Assistant re-reviewed 101 uncertain rows under user delegation; resolved 20, replaced 81 after reading 92 candidates. No source ratings, test labels, or external API used. Not human gold.'}
    dump(OUT/'validation_annotation_750_v2.json',blank_payload)
    dump(OUT/'ai_draft_validation_750_v2.json',draft_payload)
    (OUT/'selection_provenance_v2.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in lineage),encoding='utf-8')
    (RAW_QC/'rejected_replacement_candidates.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in discarded),encoding='utf-8')
    # Preserve prior reservations, including removed challenge texts; add all new
    # attempted reviews and their near duplicates, never return these to train.
    exclusions={r['text_hash']:r for r in jsonlines(V1/'training_exclusions.jsonl')}
    reserve_index=PrefixNearIndex(attempts)
    csv.field_size_limit(10_000_000)
    with RAW.open(encoding='utf-8-sig',newline='') as stream:
        for raw in csv.DictReader(stream):
            text=raw['comment'] or ''
            matches=reserve_index.find(tokens(text))
            if matches:
                key=fingerprint(text).hex()
                ids=sorted(attempts[i]['candidate_id'] for i in matches)
                if key in exclusions:
                    exclusions[key]['revision2_candidate_ids']=ids
                else:
                    exclusions[key]={'text_hash':key,'reason':'reserved_validation_v2_or_quarantined_challenge_near_duplicate',
                                     'revision2_candidate_ids':ids}
    assert all(r['text_hash'] in exclusions for r in attempts)
    (OUT/'training_exclusions_v2.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in exclusions.values()),encoding='utf-8')
    assert sha(RAW)==preparation['raw_sha256']
    assert sha(V1/'test_annotation_750.json')==preparation['test_annotation_sha256']
    distribution={a:dict(Counter(r['labels'][a] for r in draft_records)) for a in ASPECTS}
    report={'original_uncertain_rows':101,'resolved_kept':20,'replaced':81,'unchanged':649,
            'replacement_candidates_read':len(attempts),'replacement_candidates_rejected':len(discarded),
            'quarantine_original_rows':81,'quarantine_total_rows':81+len(discarded),
            'final_rows':750,'uncertain_rows':0,'uncertain_cells':0,'human_confirmed':0,
            'groups':dict(Counter(r['group'] for r in draft_records)),
            'same_product_replacements':sum(c['item_id']==original_provenance[old]['item_id'] for old,(c,_) in chosen.items()),
            'training_exclusion_unique_texts':len(exclusions),'distribution':distribution,
            'test_unchanged':True,'raw_source_unchanged':True,'training_started':False,
            'limits':preparation['limits']+['Assistant agreement is not independent human annotation quality or model accuracy.',
              'Review-level evaluation on previously seen products; not a product-independent test.']}
    dump(OUT/'report.json',report)
    # Keep the immutable v1 public files for migration/tests; publish distinct v2 URLs.
    for filename,public in [('validation_annotation_750_v2.json','validation750-v2.json'),
                            ('ai_draft_validation_750_v2.json','ai-draft-validation750-v2.json')]:
        (ROOT/'frontend/public/annotation'/public).write_bytes((OUT/filename).read_bytes())
    dump(OUT/'finalization_manifest.json', {'source_draft_sha256':sha(V1/'ai_draft_validation_750.json'),
         'test_sha256':sha(V1/'test_annotation_750.json'),'raw_sha256':sha(RAW),
         'decisions_sha256':sha(OUT/'replacement_review.tsv'),
         'outputs_sha256':{name:sha(OUT/name) for name in ['validation_annotation_750_v2.json','ai_draft_validation_750_v2.json',
                            'selection_provenance_v2.jsonl','training_exclusions_v2.jsonl']},
         'user_authorized_replacement':True,'no_training':True})
    print(json.dumps({k:report[k] for k in ['resolved_kept','replaced','final_rows','uncertain_rows','quarantine_total_rows',
                      'same_product_replacements','training_exclusion_unique_texts','test_unchanged']},ensure_ascii=False),flush=True)


if __name__=='__main__':
    main()
