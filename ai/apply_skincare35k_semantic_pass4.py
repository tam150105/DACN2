"""Apply only the full-text decisions actually recorded in this development pass."""
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
import zipfile

from ai.annotate_skincare35k_full import write_rows
from ai.skincare_teacher_draft import ASPECTS, CLASSES
from ai.skincare35k_context_revision import digest

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare35000_annotated_review_v3_20261027'
AUDIT=ROOT/'artifacts/skincare35000_semantic_pass4_20261027'
OUT=ROOT/'data/processed/skincare35000_semantic_review_v4_20261027'
PUBLIC=ROOT/'frontend/public/annotation/skincare35000-v4'


def apply(rows, events, revision=4):
    result=deepcopy(rows)
    by_id={r['pilot_id']:r for r in result}
    seen=set()
    for event in events:
        ident=event['pilot_id']
        if ident in seen:raise ValueError('Repeated row decision')
        seen.add(ident)
        r=by_id[ident]
        if (r['content'],r['text_hash'])!=(event['content'],event['text_hash']):
            raise ValueError('Direct review text/hash changed')
        if any(r.get(k) for k in ('gold','reviewed','eligible_for_training')):
            raise ValueError('Refuse to overwrite accepted annotation')
        if event.get('content_action') in ('exclude','pending'):
            r['content_disposition']='exclude_from_training' if event['content_action']=='exclude' else 'content_review_pending'
            r['content_direct_decision']={'action':event['content_action'],'note':event['content_note'],
                                          'method':f'assistant_full_text_content_review_v{revision}'}
        target_events=[]
        for aspect,value in event['decisions'].items():
            if aspect not in ASPECTS or value not in CLASSES+['uncertain']:
                raise ValueError('Invalid aspect/label')
            if r['content_disposition']!='candidate' and value!='uncertain':
                raise ValueError('Excluded/pending content must be fully masked')
            before=r['labels'][aspect]
            d={'aspect':aspect,'before':before,'after':value,'note':event['note'],
               'method':f'assistant_direct_unknown_cell_review_v{revision}','evidence_full_review':event['content']}
            target_events.append(d)
            r['labels'][aspect]=value
            r['inspection_codes'][aspect]=CLASSES.index(value) if value!='uncertain' else -100
            for cell in r['annotation_ledger']:
                if cell['aspect']==aspect:
                    cell.update(proposed=value,reason=f'assistant_direct_full_text_review_v{revision}',
                                method=d['method'],audit_note=event['note'],
                                evidence=[{'quote':event['content'],'label':value}])
        r[f'semantic_pass{revision}']={'full_review_read':True,'target_cell_decisions':target_events,
                             'independent_human_gold':False}
        # Other cells in the row remain rule proposals; never mark a whole row
        # manually verified merely because its pending cells were inspected.
        r.update(annotation_version=f'skincare35k-semantic-v{revision}',reviewed=False,gold=False,
                 eligible_for_training=False,requires_review=True)
    return result


def main(source=SOURCE,audit=AUDIT,out=OUT,public=PUBLIC,revision=4,
         decision_files=('direct_decisions_160.json','direct_decisions_targeted_80.json'),expected_rows=240):
    SOURCE,AUDIT,OUT,PUBLIC=Path(source),Path(audit),Path(out),Path(public)
    if OUT.exists() or PUBLIC.exists():raise FileExistsError('Preserve prior versions')
    events=[]
    for name in decision_files:
        events.extend(json.loads((AUDIT/name).read_text(encoding='utf-8')))
    rows=[json.loads(l) for l in (SOURCE/'annotations_15216.jsonl').open(encoding='utf-8')]
    assert len(rows)==15216 and len(events)==expected_rows
    result=apply(rows,events,revision=revision)
    OUT.mkdir(parents=True);PUBLIC.mkdir(parents=True)
    write_rows(OUT/'annotations_15216.jsonl',result)
    write_rows(OUT/f'direct_review_{len(events)}.jsonl',events)
    write_rows(OUT/'cell_ledger_121728.jsonl',(e for r in result for e in r['annotation_ledger']))
    for name,status in [('excluded','exclude_from_training'),('content_pending','content_review_pending')]:
        write_rows(OUT/f'{name}.jsonl',(r for r in result if r['content_disposition']==status))
    active=[r for r in result if r['content_disposition']=='candidate']
    remaining=[r for r in active if 'uncertain' in r['labels'].values()]
    write_rows(OUT/'remaining_context_queue.jsonl',remaining)
    write_rows(OUT/'masked_inspection.jsonl',({'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],
        'labels':r['inspection_codes'],'content_disposition':r['content_disposition'],
        'gold':False,'eligible_for_training':False} for r in result))
    # Original candidates and raw source stay unchanged; this is an additional
    # review disposition file, not a destructive move or deletion.
    raw=ROOT/f'data/raw/skincare35000_semantic_quarantine_v{revision}_20261027'
    raw.mkdir(exist_ok=False)
    write_rows(raw/'content_dispositions.jsonl',(r for r in result if r['content_disposition']!='candidate'))
    for n,start in enumerate(range(0,len(result),500),1):
        olddata=json.loads((ROOT/f'frontend/public/annotation/skincare35000-v{revision-1}/data_{n:02d}.json').read_text(encoding='utf-8'))
        olddraft=json.loads((ROOT/f'frontend/public/annotation/skincare35000-v{revision-1}/draft_{n:02d}.json').read_text(encoding='utf-8'))
        data=deepcopy(olddata);draft=deepcopy(olddraft)
        for obj in (data,draft):
            obj['dataset_id']=f'skincare35000-v{revision}-batch{n:02d}-20261027'
            obj['revision_summary']=f'Bản v{revision} · đã đọc trực tiếp thêm {len(events)} review · nhãn còn mơ hồ giữ -100'
        for target,r in zip(draft['records'],result[start:start+500]):
            assert target['pilot_id']==r['pilot_id'] and target['text_hash']==r['text_hash']
            target['labels']=r['labels']
            target['draft_id']=f'skincare35k-semantic-v{revision}-20261027'
            if r.get(f'semantic_pass{revision}'):
                review=r[f'semantic_pass{revision}']
                target['notes']=f'V{revision}: trợ lý đã đọc toàn văn, chỉ các ô trong nhật ký được rà trực tiếp; chưa phải gold.\n'+target['notes']
                target['evidence']+=f'\nRà trực tiếp v{revision}:\n'+'\n'.join(d['aspect']+' → '+d['after']+': '+d['note'] for d in review['target_cell_decisions'])
            if r['content_disposition']!='candidate':
                target['notes']='[QC nội dung] '+r['content_disposition']+' — '+json.dumps(r['content_direct_decision'],ensure_ascii=False)+'\n'+target['notes']
            target['notes']=target['notes'][:19000];target['evidence']=target['evidence'][:19000]
        for prefix,obj in [('data',data),('draft',draft)]:
            (PUBLIC/f'{prefix}_{n:02d}.json').write_text(json.dumps(obj,ensure_ascii=False),encoding='utf-8')
    changes=[d for r in result if r.get(f'semantic_pass{revision}') for d in r[f'semantic_pass{revision}']['target_cell_decisions']]
    report={'revision':f'skincare35k-semantic-v{revision}','rows':len(result),'full_text_rows_read_this_pass':len(events),
            'target_cell_decisions':len(changes),'previously_unknown_cells_now_proposed':sum(d['before']=='uncertain' and d['after']!='uncertain' for d in changes),
            'directly_reviewed_still_uncertain_cells':sum(d['after']=='uncertain' for d in changes),
            'new_content_excluded':sum(e.get('content_action')=='exclude' for e in events),
            'new_content_pending':sum(e.get('content_action')=='pending' for e in events),
            'content_disposition':dict(Counter(r['content_disposition'] for r in result)),
            'fully_proposed_active_rows':sum('uncertain' not in r['labels'].values() for r in active),
            'remaining_masked_active_rows':len(remaining),
            'remaining_masked_active_cells':sum(v=='uncertain' for r in active for v in r['labels'].values()),
            'source_sha256':digest(SOURCE/'annotations_15216.jsonl'),
            'decision_files_sha256':{n:digest(AUDIT/n) for n in decision_files},
            'training_started':False,'snapshot_frozen':False,'accepted_new_train_rows':0,
            'all_rows_manually_reviewed':False,'independent_human_gold':False,
            'limitations':f'Only logged {len(events)} texts and target cells were directly read this pass. Other labels retain their prior provenance.'}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    (AUDIT/f'skincare35000_semantic_v{revision}_report.json').write_bytes((OUT/'report.json').read_bytes())
    (PUBLIC/'manifest.json').write_text(json.dumps({'rows':15216,'batches':31,'files':{p.name:digest(p) for p in PUBLIC.glob('*.json')}},indent=2),encoding='utf-8')
    with zipfile.ZipFile(AUDIT/f'skincare35000_annotations_v{revision}.zip','w',zipfile.ZIP_DEFLATED) as z:
        for name in ('annotations_15216.jsonl',f'direct_review_{len(events)}.jsonl','cell_ledger_121728.jsonl',
                     'excluded.jsonl','content_pending.jsonl','masked_inspection.jsonl','report.json'):
            z.write(OUT/name,'annotation/'+name)
        for p in PUBLIC.glob('*.json'):z.write(p,'review_batches/'+p.name)
        for name in decision_files:
            z.write(AUDIT/name,'audit/'+name)
        z.write(Path(__file__),'reproduction/apply_skincare35k_semantic_pass4.py')
    print(json.dumps(report,ensure_ascii=False,indent=2))


if __name__=='__main__':main()
