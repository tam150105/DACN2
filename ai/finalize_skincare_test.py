"""Freeze reviewed test labels, quarantine and train reservations without model scoring."""
import csv
import json
from collections import Counter
from ai.prepare_skincare_test_replacements import OUT, VAL, RAW_QC, RAW, EVAL, ROOT
from ai.prepare_skincare_evaluation import PrefixNearIndex, jsonlines, dump
from ai.prepare_skincare_v2_stage import ASPECTS, vector, sha
from ai.prepare_skincare_pilot import tokens
from ai.combined_data import EXPANDED_ASPECT_NAMES
from ai.audit_skincare import fingerprint

CODE={'N':'not_mentioned','0':'neutral','-':'negative','+':'positive'}

def main():
    if (OUT/'test_seal.json').exists():
        raise FileExistsError('Sealed test revision exists.')
    manifest=json.loads((OUT/'preparation_manifest.json').read_text(encoding='utf-8'))
    assert sha(EVAL/'test_annotation_750.json')==manifest['original_test_sha256']
    assert sha(VAL/'ai_draft_validation_750_v2.json')==manifest['validation_draft_sha256']
    assert sha(RAW)==manifest['raw_sha256']
    original=json.loads((EVAL/'test_annotation_750.json').read_text(encoding='utf-8'))['records']
    decisions=[x.split(maxsplit=2) for x in (OUT/'test_decisions.tsv').read_text(encoding='utf-8').splitlines()]
    assert [int(x[0]) for x in decisions]==list(range(1,751))
    attempts=list(jsonlines(OUT/'replacement_proposals.jsonl'))
    for path in sorted(OUT.glob('replacement_round*.jsonl')):
        attempts+=list(jsonlines(path))
    reviews=[x.split(maxsplit=2) for x in (OUT/'replacement_review.tsv').read_text(encoding='utf-8').splitlines()]
    assert len({x[0] for x in reviews})==len(reviews)==len(attempts)
    review={x[0]:(x[1],x[2] if len(x)>2 else '') for x in reviews}
    assert set(review)=={r['candidate_id'] for r in attempts}
    chosen={};rejected=[]
    for r in attempts:
        code,reason=review[r['candidate_id']]
        if code=='DROP':
            rejected.append({**r,'quarantine_reason':reason,'eligible_for_training':False})
        else:
            assert len(code)==8 and set(code)<=set(CODE)
            assert r['replaces_id'] not in chosen
            chosen[r['replaces_id']]=(r,code)
    provenance={r['pilot_id']:r for r in jsonlines(EVAL/'selection_provenance.jsonl')}
    result=[];lineage=[]
    for row,decision in zip(original,decisions):
        n,code,*_=decision
        if code=='DROP':
            candidate,code=chosen[row['pilot_id']]
            base={**candidate,'pilot_id':f'SKIN-TEST-V2R-{int(n):04d}','replacement_for':row['pilot_id']}
        else:
            base={**provenance[row['pilot_id']],**row}
        assert len(code)==8 and set(code)<=set(CODE)
        labels=dict(zip(ASPECTS,[CODE[c] for c in code]))
        result.append({**base,'labels':labels,'reviewed':False,'reviewer':'','gold':False,
                       'label_origin':'assistant_semantic_review','annotation_status':'ai_reviewed_not_independent_gold'})
        lineage.append({**base,'labels':{}})
    assert len(result)==750 and len(chosen)==79
    assert dict(Counter(r['group'] for r in result))==dict(moisturizer=250,serum=250,sunscreen=250)
    validation=json.loads((VAL/'ai_draft_validation_750_v2.json').read_text(encoding='utf-8'))['records']
    index=PrefixNearIndex(validation+result)
    for i,w in enumerate(index.sets):
        assert index.find(w)==[i], f'Near duplicate in evaluation at {i}'
    dump(OUT/'ai_reviewed_test_750.json',{'dataset_id':'skincare-test-v2-20261023','records':result,
        'gold':False,'policy':manifest['policy']})
    normalized=[{'id':r['pilot_id'],'text':r['content'],'text_hash':r['text_hash'],
        'source':'skincare','industry':'skincare','labels':vector(r['labels'],EXPANDED_ASPECT_NAMES),
        'semantic_labels':r['labels'],'gold':False,'reviewed':False,'annotation_status':r['annotation_status'],
        'item_id':r['item_id'],'group':r['group']} for r in result]
    write=lambda path,rows:path.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    write(OUT/'test_750.jsonl',normalized)
    write(OUT/'selection_provenance.jsonl',lineage)
    write(RAW_QC/'rejected_replacements.jsonl',rejected)
    exclusions={r['text_hash']:r for r in jsonlines(VAL/'training_exclusions_v2.jsonl')}
    reserve_index=PrefixNearIndex(attempts)
    csv.field_size_limit(10_000_000)
    with RAW.open(encoding='utf-8-sig',newline='') as stream:
        for raw in csv.DictReader(stream):
            text=raw['comment'] or ''
            if reserve_index.find(tokens(text)):
                key=fingerprint(text).hex()
                exclusions.setdefault(key,{'text_hash':key,'reason':'test_candidate_or_quarantine_near_duplicate'})
    assert all(r['text_hash'] in exclusions for r in attempts+result)
    write(OUT/'training_exclusions.jsonl',exclusions.values())
    seal={'status':'sealed_before_training_not_scored','rows':750,'original_replaced':79,
          'replacement_attempts':len(attempts),'replacement_rejected':len(rejected),
          'training_exclusions':len(exclusions),'groups':dict(Counter(r['group'] for r in result)),
          'aspects':ASPECTS,'distribution':{a:dict(Counter(r['labels'][a] for r in result)) for a in ASPECTS},
          'files':{name:sha(OUT/name) for name in ['test_750.jsonl','ai_reviewed_test_750.json','training_exclusions.jsonl']},
          'limitations':['AI-reviewed; not independent human gold.','Seen-product, selected unambiguous review evaluation; not a representative hard-case benchmark.',
                        'No source ratings or source labels copied. No model predictions or metrics inspected.'],
          'source_test_unchanged':sha(EVAL/'test_annotation_750.json')==manifest['original_test_sha256'],
          'raw_unchanged':sha(RAW)==manifest['raw_sha256']}
    dump(OUT/'test_seal.json',seal)
    print(json.dumps({k:v for k,v in seal.items() if k not in ['distribution','files']},ensure_ascii=False))

if __name__=='__main__':main()
