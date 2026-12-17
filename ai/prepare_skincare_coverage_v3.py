"""Train-only targeted audit, explicit corrections and coverage experiment bundle."""
import copy
import json
import random
import re
from collections import Counter
from pathlib import Path
from ai.workflow_data import read_jsonl, write_json, freeze, verify_snapshot
from ai.skincare_drive_delta import sha
from ai.prepare_skincare_pilot import ASPECTS, tokens, ascii_text
from ai.prepare_skincare_evaluation import PrefixNearIndex, jsonlines
from ai.prepare_skincare_test_replacements import protected_records, OUT as TEST

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'data/processed/bamibert_skincare_mixed_5000_v2_20261024'
DEST=ROOT/'data/processed/bamibert_skincare_coverage_v4_20261024'
AUDIT=ROOT/'artifacts/skincare_coverage_audit_v4_20261024'
PATCHES={
    'SKIN-T5K-2875':('skin_suitability','positive','neutral','hi vọng sẽ hợp với mình'),
    'SKIN-T5K-0269':('skin_suitability','positive','neutral','hy vọng hợp da'),
    'SKIN-T5K-3436':('skin_suitability','positive','neutral','mong là hợp với da hỗn hợp'),
    'SKIN-P0025':('skin_suitability','neutral','not_mentioned','Dùng k thích như bản cũ, kiềm dầu khá nhưng da mặt bị xuống tông nhiều'),
    'SKIN-P0009':('skin_reaction','neutral','not_mentioned','Kem dạng sữa nên mình da dầu thấy bị lỏng'),
    'SKIN-T5K-0599':('skincare_texture','neutral','positive','nhanh thấm'),
}


def main():
    if DEST.exists() or AUDIT.exists():raise FileExistsError('Preserve audit revisions')
    original_manifest=verify_snapshot(BASE)
    sets={s:read_jsonl(BASE/f'{s}.jsonl') for s in ('train','validation','test')}
    before={s:sha(BASE/f'{s}.jsonl') for s in sets}
    skin=[r for r in sets['train'] if r['source']=='skincare']
    samples=[]
    for aspect in ASPECTS:
        for label in ('negative','neutral','positive'):
            group=[r for r in skin if r['semantic_labels'][aspect]==label]
            samples.extend({'id':r['id'],'aspect':aspect,'label':label,'text':r['text']}
                for r in random.Random(42).sample(group,min(4,len(group))))
    queue=[]
    for r in skin:
        folded=ascii_text(r['text'])
        reasons=[]
        if re.search(r'(hi vong|hy vong|mong la|mong se)',folded) and 'hop' in folded and r['semantic_labels']['skin_suitability']=='positive':
            reasons.append('hope_for_suitability_is_not_observed_positive')
        if '[Tên sản phẩm]' in r['text'] or 'mẫu nhận xét' in r['text']:
            reasons.append('possible_template_or_advertisement')
        if reasons:queue.append({'id':r['id'],'text':r['text'],'labels':r['semantic_labels'],'reasons':reasons})
    revised=copy.deepcopy(sets)
    byid={r['id']:r for r in revised['train'] if r['source']=='skincare'}
    decisions=[]
    for id,(aspect,old,new,evidence) in PATCHES.items():
        row=byid[id]
        assert row['semantic_labels'][aspect]==old and evidence in row['text']
        row['semantic_labels'][aspect]=new
        row['labels'][original_manifest['aspects'].index(aspect)]=original_manifest['classes'].index(new)
        row['prior_annotation_status']=row.get('annotation_status')
        row['annotation_status']='assistant_targeted_train_correction_not_independent_gold'
        row['gold']=False
        row['revision_evidence']={'aspect':aspect,'from':old,'to':new,'quote':evidence,
            'reviewer':'assistant','human_confirmed':False}
        decisions.append({'id':id,**row['revision_evidence']})
    # These 101 flagged full texts were inspected by the assistant in this turn.
    # Three flags are lexical false positives, not expectations of skin suitability.
    for item in queue:
        id=item['id']
        if id=='SKIN-T5K-2642' or id in PATCHES or id=='SKIN-T5K-V2R-3986':continue
        row=byid[id]
        assert row['semantic_labels']['skin_suitability']=='positive'
        new='not_mentioned' if id in ('SKIN-T5K-V2R-3372','SKIN-T5K-V2R-3976') else 'neutral'
        row['semantic_labels']['skin_suitability']=new
        row['labels'][original_manifest['aspects'].index('skin_suitability')]=original_manifest['classes'].index(new)
        row['prior_annotation_status']=row.get('annotation_status')
        row['annotation_status']='assistant_targeted_train_correction_not_independent_gold'
        row['gold']=False
        row['revision_evidence']={'aspect':'skin_suitability','from':'positive','to':new,
            'quote':row['text'],'reviewer':'assistant','human_confirmed':False,
            'reason':'Expectation is not observed fit' if new=='neutral' else 'No skin-fit statement; lexical false positive'}
        decisions.append({'id':id,**row['revision_evidence']})
    spam=byid['SKIN-T5K-2642']
    assert '[Tên sản phẩm]' in spam['text'] and spam['group']=='sunscreen'
    pool=list(jsonlines(ROOT/'data/processed/skincare_pilot_v1/candidate_pool.jsonl'))
    candidate=next(r for r in pool if r['review_id']=='9912569443' and r['item_id']=='14963181357')
    reserved=protected_records()
    for p in sorted(TEST.glob('replacement*.jsonl')):reserved+=list(jsonlines(p))
    for p in (ROOT/'data/raw/skincare_train5000_quarantine_v2_20261024').glob('*.jsonl'):
        reserved+=list(jsonlines(p))
    protected=[{'content':r['text']} for rows in sets.values() for r in rows]+reserved
    index=PrefixNearIndex(protected)
    assert not index.find(tokens(candidate['content'])),'Replacement overlaps reserved or existing text'
    labels={a:'not_mentioned' for a in ASPECTS}
    labels.update(skincare_texture='positive',skin_reaction='positive')
    replacement={k:candidate[k] for k in ('raw_row','review_id','item_id','product_name','group','text_hash')}
    replacement.update(id='SKIN-COV3-R0001',text=candidate['content'],source='skincare',industry='skincare',split='train',
        semantic_labels=labels,labels=[original_manifest['classes'].index(labels[a]) if a in labels else -100
            for a in original_manifest['aspects']],gold=False,reviewed=False,
        annotation_status='assistant_semantic_train_replacement_not_independent_gold',
        eligible_for_training=True,replacement_for=spam['id'],
        annotation_source='data/processed/skincare_pilot_v1/candidate_pool.jsonl',
        revision_evidence={'skincare_texture':'Chất kem nhẹ nhanh thấm','skin_reaction':'không kích ứng da'},
        purpose='exploratory_train_under_explicit_user_acceptance')
    revised['train']=[replacement if r['source']=='skincare' and r['id']==spam['id'] else r for r in revised['train']]
    protocol=copy.deepcopy(original_manifest['protocol'])
    protocol.update(experiment='skincare_coverage_v4',parent_snapshot_manifest_sha256=sha(BASE/'manifest.json'),
        train_label_revision={'corrected_cells':len(decisions),'replaced_template_rows':1,
            'assistant_review_not_human_gold':True,'review_scope':'train only; targeted, not exhaustive adjudication'},
        source_sampling='source_coverage; every skincare exactly once/epoch, 5000 draws per legacy source',
        ablation_limitation='Labels and sampler change together; improvement cannot be attributed solely to sampling.')
    freeze(revised,DEST,protocol,aspects=original_manifest['aspects'])
    for split in ('validation','test'):assert sha(DEST/f'{split}.jsonl')==before[split]
    for split in sets:assert sha(BASE/f'{split}.jsonl')==before[split]
    updated=[r for r in revised['train'] if r['source']=='skincare']
    assert len(updated)==5000 and len({r['text_hash'] for r in updated})==5000
    (DEST/'skincare_train_5000.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in updated),encoding='utf-8')
    request=json.loads((BASE/'train_request.json').read_text(encoding='utf-8'))
    request.update(snapshot=str(DEST.relative_to(ROOT)),expected_manifest_sha256=sha(DEST/'manifest.json'),
        output='outputs/skincare_coverage_v4_seed42',status='prepared_not_started')
    request['options'].update(epoch_samples=20000,sampling='source_coverage',coverage_source='skincare')
    write_json(DEST/'train_request.json',request)
    report={'rows':5000,'corrected_cells':decisions,'replaced_id':spam['id'],'replacement':replacement,
        'train_distribution_before':{a:dict(Counter(r['semantic_labels'][a] for r in skin)) for a in ASPECTS},
        'train_distribution_after':{a:dict(Counter(r['semantic_labels'][a] for r in updated)) for a in ASPECTS},
        'candidate_queue_rows':len(queue),'sample_method':'4 seed42 examples per aspect/present class; partial semantic inspection',
        'validation_test_unchanged':True,'source_files_unchanged':True,
        'scope':'All 5000 scanned for counts and targeted flags; not all semantically adjudicated.',
        'training_started':False,'independent_gold':False}
    write_json(AUDIT/'report.json',report)
    write_json(AUDIT/'targeted_review_queue.json',queue)
    write_json(AUDIT/'stratified_train_samples.json',samples)
    write_json(AUDIT/'quarantined_template.json',{'row':spam,'reason':'Copied review template with placeholders, not observed product experience'})
    write_json(DEST/'train_audit.json',report)
    print(json.dumps({k:report[k] for k in ['rows','candidate_queue_rows','validation_test_unchanged','training_started']}))


if __name__=='__main__':main()
