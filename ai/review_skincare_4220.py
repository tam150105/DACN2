"""Combine weak suggestions and explicitly recorded direct semantic overrides."""
import json
from collections import Counter
from ai.draft_skincare_4220 import OUT
from ai.prepare_skincare_evaluation import jsonlines,dump
from ai.prepare_skincare_pilot import ASPECTS
from ai.skincare_draft_evidence import evidence_suggestions


def main():
    if (OUT/'publication_manifest.json').exists():raise FileExistsError('Published draft is immutable.')
    originals=list(jsonlines(OUT/'predictions_for_semantic_review.jsonl'))
    overrides=json.loads((OUT/'semantic_overrides.json').read_text(encoding='utf-8'))
    assert len(overrides['records'])==len({r['pilot_id'] for r in overrides['records']})
    lookup={r['pilot_id']:r for r in overrides['records']}
    assert set(lookup)<=set(r['pilot_id'] for r in originals)
    result=[]
    for r in originals:
        labels,rationale,flags=evidence_suggestions(r['content'],r['suggestion_details'],r['content_qc_flags'])
        row={**r,'labels':labels,'evidence_rules':rationale,'content_qc_flags':flags,
             'draft_method':'local_model_plus_phrase_scoped_weak_rules_not_semantic_review_all_rows'}
        if r['pilot_id'] in lookup:
            override=lookup[r['pilot_id']]
            assert len(override['codes'])==8
            row['labels']=dict(zip(ASPECTS,[overrides['codebook'][c] for c in override['codes']]))
            row['semantic_review_note']=override['reason']
            row['draft_method']='assistant_direct_semantic_read'
            row['content_qc_flags']=['direct_review_content_qc'] if '[QC nội dung]' in override['reason'] else []
        result.append(row)
    assert len(result)==4220
    (OUT/'context_review.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in result),encoding='utf-8')
    report={'rows':4220,'label_cells':33760,'direct_semantic_reviewed':len(lookup),
        'weak_model_rule_suggestions':4220-len(lookup),
        'uncertain_rows':sum('uncertain' in r['labels'].values() for r in result),
        'uncertain_cells':sum(v=='uncertain' for r in result for v in r['labels'].values()),
        'qc_rows':sum(bool(r['content_qc_flags']) for r in result),
        'distribution':{a:dict(Counter(r['labels'][a] for r in result)) for a in ASPECTS}}
    dump(OUT/'context_report.json',report)
    print(json.dumps(report,ensure_ascii=False),flush=True)

if __name__=='__main__':main()
