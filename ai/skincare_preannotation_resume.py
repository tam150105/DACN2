"""Resume inference from verified completed chunks; this module never trains."""
import hashlib
import json
from collections import Counter
from pathlib import Path
from ai.skincare_teacher_draft import ASPECTS,merge_draft


def atomic_json(path,obj):
    tmp=path.with_name(path.name+'.tmp')
    tmp.write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')
    tmp.replace(path)


def run_chunks(drafts,output,contract,predict_chunk,chunk_size=512):
    output=Path(output);output.mkdir(parents=True,exist_ok=True)
    signature=hashlib.sha256(json.dumps(contract,sort_keys=True).encode()).hexdigest()
    provenance=output/'provenance.json'
    if provenance.exists():
        if json.loads(provenance.read_text(encoding='utf-8'))!={'signature':signature,'contract':contract}:
            raise ValueError('Prior inference has different inputs/checkpoint/settings; use a new PASS_ID.')
    else:
        if any(output.iterdir()):raise ValueError('Output has files without provenance; preserve and choose new PASS_ID.')
        atomic_json(provenance,{'signature':signature,'contract':contract})
    results=[]
    for n,start in enumerate(range(0,len(drafts),chunk_size),1):
        batch=drafts[start:start+chunk_size];path=output/f'chunk_{n:04d}.json'
        expected=[[r['pilot_id'],r['text_hash']] for r in batch]
        if path.exists():
            saved=json.loads(path.read_text(encoding='utf-8'))
            if saved['signature']!=signature or saved['identities']!=expected:raise ValueError('Stale chunk: '+str(path))
            rows=saved['records']
            if hashlib.sha256(json.dumps(rows,ensure_ascii=False,sort_keys=True).encode()).hexdigest()!=saved['records_sha256']:
                raise ValueError('Modified completed chunk: '+str(path))
            print('Reuse chunk',n,flush=True)
        else:
            rows=predict_chunk(batch)
            if [[r['pilot_id'],r['text_hash']] for r in rows]!=expected:raise ValueError('Prediction order/identity mismatch')
            # Save only after a full chunk succeeds; incomplete chunk is recomputed.
            atomic_json(path,{'signature':signature,'identities':expected,'records':rows,
                'records_sha256':hashlib.sha256(json.dumps(rows,ensure_ascii=False,sort_keys=True).encode()).hexdigest()})
        if len(rows)!=len(batch):raise ValueError('Incomplete chunk')
        for draft,row in zip(batch,rows):
            if row['content']!=draft['content'] or row['labels'].keys()!=draft['labels'].keys():raise ValueError('Changed content/taxonomy')
            if any(v not in ('not_mentioned','negative','neutral','positive','uncertain') for v in row['labels'].values()):
                raise ValueError('Invalid proposed label')
            if any(row.get(flag) is not False for flag in ('eligible_for_training','gold','reviewed')):
                raise ValueError('Preannotation cannot auto-accept records')
        results.extend(rows)
        print('Drafts:',len(results),'/',len(drafts),flush=True)
    return results


def teacher_pass(model,tokenizer,config,drafts,output,contract,batch_size=32,threshold=.90):
    import torch
    model.eval();device=next(model.parameters()).device
    indices=[config['aspects'].index(a) for a in ASPECTS]
    def predict(batch):
        rows=[]
        with torch.inference_mode():
            for start in range(0,len(batch),batch_size):
                part=batch[start:start+batch_size]
                texts=[r['content'] for r in part]
                lengths=[len(ids) for ids in tokenizer(texts,padding=False,truncation=False)['input_ids']]
                encoded=tokenizer(texts,padding=True,truncation=True,max_length=config['max_length'],return_tensors='pt')
                probs=model(**{k:v.to(device) for k,v in encoded.items()}).float().softmax(-1)[:,indices,:].cpu().tolist()
                for draft,p,length in zip(part,probs,lengths):
                    r=merge_draft(draft,dict(zip(ASPECTS,p)),threshold=threshold)
                    r.update(teacher_input_token_length=length,teacher_input_truncated=length>config['max_length'])
                    if r['teacher_input_truncated']:
                        r['labels']={a:'uncertain' for a in ASPECTS}
                        r['review_reasons'].append('teacher_only_saw_truncated_prefix')
                    rows.append(r)
        return rows
    results=run_chunks(drafts,output,contract,predict)
    output=Path(output)
    for n,start in enumerate(range(0,len(results),500),1):
        atomic_json(output/f'draft_batch_{n:02d}.json',{'schema_version':1,
            'dataset_id':f'skincare35k-teacher-{n:02d}-20261027','taxonomy':'skincare-v1','records':results[start:start+500]})
    import random
    rng=random.Random(42);random_ids=set(rng.sample(range(len(results)),min(300,len(results))))
    priority=sorted(range(len(results)),key=lambda i:(-len(results[i]['review_reasons']),i))[:300]
    atomic_json(output/'review_sample.json',{'random_sample_rows':len(random_ids),'priority_sample_rows':len(priority),
        'random_sample_ids':[results[i]['pilot_id'] for i in sorted(random_ids)],
        'priority_sample_ids':[results[i]['pilot_id'] for i in priority],
        'records':[results[i] for i in sorted(random_ids|set(priority))]})
    summary={'candidate_rows':len(results),'accepted_new_train_rows':0,'existing_skincare_train':19784,
        'target_after_review':35000,'training_started':False,'new_rows_training_ready':False,
        'rows_with_uncertain_cells':sum('uncertain' in r['labels'].values() for r in results),
        'truncated_rows':sum(r['teacher_input_truncated'] for r in results),
        'proposed_distribution':{a:dict(Counter(r['labels'][a] for r in results)) for a in ASPECTS},
        'all_rows_require_review':True,'threshold_is_calibrated_accuracy':False,
        'limitation':'R15 teacher and phrase rules are fallible draft suggestions; confidence/agreement is not correctness or human review.'}
    atomic_json(output/'summary.json',summary)
    return summary
