"""Compile the explicitly recorded assistant inspection, never a gold metric."""
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/skincare_r7_semantic_audit_20261025'

def main():
    selected=[json.loads(l) for l in (OUT/'selection.jsonl').read_text(encoding='utf-8').splitlines()]
    decisions=json.loads((OUT/'manual_decisions.json').read_text(encoding='utf-8'))
    codes={}
    for batch in decisions['batches']:
        for n,value in enumerate(batch['codes'],batch['start']):
            assert n not in codes and len(value)==8 and set(value)<=set('01234')
            codes[n]=value
    assert set(codes)==set(range(1,349)) and len(selected)==348
    aspects=decisions['aspect_order'];classes=decisions['codebook']
    quarantine=set(decisions['quarantine_numbers'])
    confirmed=set(decisions['confirmed_out_of_scope_numbers'])
    reviewed=[]
    for r in selected:
        n=r['audit_number'];labels={a:classes[c] for a,c in zip(aspects,codes[n])}
        changes={a:{'r7':r['labels'][a],'audit_proposal':v} for a,v in labels.items() if v!='uncertain' and v!=r['labels'][a]}
        masked=[a for a in aspects if labels[a]=='uncertain']
        reviewed.append({**r,'audit_labels':labels,'audit_disagreements':changes,'audit_masked_aspects':masked,
            'audit_content_qc':n in quarantine,'audit_confirmed_out_of_scope':n in confirmed,
            'audit_note':decisions['notes'].get(str(n),'Assistant read complete selected review and annotated the eight aspects under the skincare guide.'),
            'audit_method':'assistant_direct_semantic_inspection_not_independent_human_gold',
            'reviewed_by_assistant_for_audit':True,'independent_human_gold':False,'gold':False,'eligible_for_training':False})
    def write_lines(name,rows):(OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    write_lines('reviewed_sample_348.jsonl',reviewed)
    write_lines('content_qc_queue.jsonl',[r for r in reviewed if r['audit_content_qc']])
    write_lines('label_review_queue.jsonl',[r for r in reviewed if not r['audit_content_qc'] and (r['audit_disagreements'] or r['audit_masked_aspects'])])
    def summarize(rows):
        usable=[r for r in rows if not r['audit_content_qc']]
        return {'rows':len(rows),'content_qc_rows':sum(r['audit_content_qc'] for r in rows),
            'confirmed_out_of_scope_rows':sum(r['audit_confirmed_out_of_scope'] for r in rows),
            'non_qc_rows_with_assistant_label_disagreement':sum(bool(r['audit_disagreements']) for r in usable),
            'non_qc_rows_with_taxonomy_or_reference_uncertainty':sum(bool(r['audit_masked_aspects']) for r in usable),
            'non_qc_disagreed_cells':sum(len(r['audit_disagreements']) for r in usable),
            'non_qc_masked_cells':sum(len(r['audit_masked_aspects']) for r in usable),
            'per_aspect_disagreements':{a:sum(a in r['audit_disagreements'] for r in usable) for a in aspects},
            'per_aspect_transitions':{a:dict(Counter(r['labels'][a]+' -> '+r['audit_labels'][a] for r in usable if a in r['audit_disagreements'])) for a in aspects},
            'row_origin':dict(Counter('raw_replacement' if r.get('replaces_id') else 'retained_original' for r in rows))}
    report={'quality_gate':'FAIL_DO_NOT_FREEZE_OR_TRAIN_R7_AS_ACCEPTED_LABELS',
        'reason':'Off-topic pasted text still present in the simple random sample. Semantic inconsistencies also require correction; zero uncertain is not evidence of quality.',
        'random300':summarize([r for r in reviewed if r['audit_part']=='random300']),
        'rare_supplement48':summarize([r for r in reviewed if r['audit_part']=='rare_supplement']),
        'complete_selected_review_texts_inspected':348,
        'audit_selection_sha256':hashlib.sha256((OUT/'selection.jsonl').read_bytes()).hexdigest(),
        'manual_decisions_sha256':hashlib.sha256((OUT/'manual_decisions.json').read_bytes()).hexdigest(),
        'source_r7_sha256':json.loads((OUT/'selection_manifest.json').read_text(encoding='utf-8'))['source_sha256'],
        'training_started':False,'snapshot_20000_frozen':False,'original_r7_modified':False,
        'limitations':['Same assistant inspects assistant-generated labels; not independent human adjudication.',
          'Disagreement counts are review findings, not model accuracy, F1, or independent gold estimates.',
          'Supplement intentionally oversamples rare predicted classes; never pool it into random-sample rates.',
          'Masked taxonomy/reference cells are not counted as definitive label errors.',
          'Audit proposals have not been auto-merged into 15000 records or promoted to training-ready.',
          'Raw replacement identity/leakage checks remain valid but do not establish semantic label quality.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({k:v for k,v in report.items() if k in ['quality_gate','random300','rare_supplement48','complete_selected_review_texts_inspected']},ensure_ascii=False,indent=2))

if __name__=='__main__':main()
