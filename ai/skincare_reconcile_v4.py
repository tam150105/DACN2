"""CPU-only per-cell reconciliation. Content flags cannot erase aspect proposals."""
import json
from pathlib import Path
from collections import Counter
from ai import skincare_llm_batch as base
from ai.skincare_llm_spans_v3 import segments

EXCLUDED={'SKIN-35K-00911':'3867d2bec0bd3ee28ae3ca32284a311efce01344f6e6bfdf9f8a93f34f09a61d'}

def cell(row,a,c,span=False):
    if not isinstance(c,dict):raise ValueError('cell missing')
    if span:
        if set(c)!={'label','evidence_ids','reason'}:raise ValueError('cell schema')
        ids=c['evidence_ids'];ss=segments(row['content'])
        if not isinstance(ids,list) or any(type(i)!=int or not 0<=i<len(ss) for i in ids) or len(ids)!=len(set(ids)):raise ValueError('invalid span ids')
        if c['label']=='not_mentioned' and ids:raise ValueError('absence with spans')
        quote=row['content'][min(ss[i]['start'] for i in ids):max(ss[i]['end'] for i in ids)] if ids else ''
        c={'label':c['label'],'evidence':quote,'reason':c['reason']}
    single={**row,'labels':{k:(row['labels'][k] if k==a else 'not_mentioned') for k in base.ASPECTS}}
    return base.validate(single,json.dumps({'id':row['pilot_id'],'cells':{a:c}},ensure_ascii=False))['cells'][a]

def reconcile(row,v2,v3):
    # Identity checks are row-level; malformed cells are rejected independently.
    for obj in (v2,v3):
        if not isinstance(obj,dict) or obj.get('id')!=row['pilot_id'] or not isinstance(obj.get('cells'),dict):raise ValueError('identity mismatch')
    labels=dict(row['labels']);ledger=[];flags=[]
    flag=v3.get('content_status')
    if flag!='review':flags.append('untrusted_content_flag:'+str(flag))
    for a in base.ASPECTS:
        if row['labels'][a]!='uncertain':continue
        proposals=[];errors=[]
        for name,obj,span in [('v2',v2,False),('v3',v3,True)]:
            try:proposals.append({'source':name,**cell(row,a,obj['cells'].get(a),span)})
            except (ValueError,TypeError,KeyError) as e:errors.append(name+':'+str(e))
        values={c['label'] for c in proposals}
        # Single-source proposals stay unknown; agreement is still only draft.
        value=next(iter(values)) if len(proposals)==2 and len(values)==1 else 'uncertain'
        labels[a]=value
        ledger.append({'aspect':a,'proposals':proposals,'errors':errors,'merged':value,'method':'two_draft_agreement_not_gold'})
    disposition='candidate_requires_review'
    if row['pilot_id'] in EXCLUDED:
        if row['text_hash']!=EXCLUDED[row['pilot_id']]:raise ValueError('manual exclusion hash mismatch')
        disposition='assistant_read_nonreview_exclusion';labels={a:'uncertain' for a in base.ASPECTS}
        flags.append('directly_read_poem_not_product_review')
    return {'pilot_id':row['pilot_id'],'text_hash':row['text_hash'],'content':row['content'],'previous_labels':row['labels'],'labels':labels,
            'inspection_codes':{a:(base.LABELS.index(v) if v!='uncertain' else -100) for a,v in labels.items()},
            'cell_ledger':ledger,'content_flag':flag,'content_reason':v3.get('content_reason'),'review_reasons':flags,
            'content_disposition':disposition,'reviewed':False,'gold':False,'eligible_for_training':False}

def run(source,pass2,pass3,output):
    source,pass2,pass3,output=map(Path,(source,pass2,pass3,output))
    if output.exists():raise FileExistsError('Preserve published result; use another output')
    with source.open(encoding='utf-8') as f:rows={r['pilot_id']:r for r in map(json.loads,f)}
    old={}
    for p in sorted((pass2/'chunks').glob('*.json')):
        chunk=json.loads(p.read_text(encoding='utf-8'))
        if chunk['sha256']!=base.canonical(chunk['records']):raise ValueError('v2 chunk checksum')
        for r in chunk['records']:old[r['id']]=r
    result=[];raw_errors=[]
    for p in sorted((pass3/'raw_span_outputs').glob('*.json')):
        raw=json.loads(p.read_text(encoding='utf-8'));ident=raw['id'];row=rows[ident]
        if raw['text_hash']!=row['text_hash'] or old[ident]['text_hash']!=row['text_hash']:raise ValueError('source identity/hash changed')
        try:
            v2=json.loads(old[ident]['raw_output']);v3=json.loads(raw['raw_output'])
            result.append(reconcile(row,v2,v3))
        except (ValueError,TypeError,KeyError) as e:raw_errors.append({'id':ident,'error':str(e)})
    output.mkdir(parents=True)
    base.write_rows(output/'proposals.jsonl',result)
    base.write_rows(output/'content_flags_untrusted_queue.jsonl',[r for r in result if r['review_reasons']])
    base.write_rows(output/'cell_review_queue.jsonl',[{'pilot_id':r['pilot_id'],'content':r['content'],**c} for r in result for c in r['cell_ledger'] if c['merged']=='uncertain'])
    base.write_rows(output/'raw_errors.jsonl',raw_errors)
    summary={'rows_reprocessed':len(result),'raw_errors':len(raw_errors),'content_flags':sum(bool(r['review_reasons']) for r in result),
             'direct_content_exclusions':sum(r['content_disposition']=='assistant_read_nonreview_exclusion' for r in result),
             'target_cells':sum(len(r['cell_ledger']) for r in result),'merged_cell_distribution':dict(Counter(c['merged'] for r in result for c in r['cell_ledger'])),
             'source_sha256':base.sha(source),'gpu_inference_started':False,'training_started':False,'accepted_rows':0,
             'warning':'Draft agreement is not independent accuracy. Content model flags are queues only; no automatic exclusion.'}
    base.dump(output/'summary.json',summary);return summary
