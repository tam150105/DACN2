"""Explicitly separated silver experiment; sample checks are not gold accuracy."""
import copy
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path

CLASSES=['not_mentioned','negative','neutral','positive']


def build(cells, source_rows, decisions):
    lookup={(c['pilot_id'],c['aspect']):c for c in cells}
    checked={};groups=defaultdict(list)
    for d in decisions:
        key=(d['id'],d['aspect']);c=lookup[key]
        if key in checked or (c['text_hash'],c['content'])!=(d['text_hash'],d['text']):
            raise ValueError('Audit identity mismatch')
        if c['risk_flags']:raise ValueError('Expected unflagged audit pool')
        checked[key]=d
        groups[(c['aspect'],c['r15_proposal'])].append(d['assistant_label']==c['r15_proposal'])
    passed={g for g,v in groups.items() if len(v)>=5 and all(v)}
    pending_ids={c['pilot_id'] for c in cells}
    rows={r['pilot_id']:copy.deepcopy(r) for r in source_rows if r['pilot_id'] in pending_ids}
    if len(rows)!=len(pending_ids):raise ValueError('Missing source review')
    ledger=[]
    excluded={d['id'] for d in decisions if d['assistant_label']=='uncertain' and d.get('content_exclude')}
    for ident,r in rows.items():
        r['cell_weights']={a:1.0 if v in CLASSES else 0.0 for a,v in r['labels'].items()}
        r['label_sources']={a:'previous_annotation_unchanged' if v in CLASSES else 'masked' for a,v in r['labels'].items()}
        r.update(reviewed=False,gold=False,eligible_for_training=False)
    for key,c in lookup.items():
        r=rows[c['pilot_id']];a=c['aspect']
        if (r['text_hash'],r['content'])!=(c['text_hash'],c['content']) or r['labels'][a]!='uncertain':
            raise ValueError('Source changed or overwriting known label')
        d=checked.get(key);label='uncertain';origin='masked';weight=0.0
        if d and d['assistant_label'] in CLASSES:
            label=d['assistant_label'];origin='assistant_sample_read_not_gold';weight=.5
        elif not d and not c['risk_flags'] and (a,c['r15_proposal']) in passed:
            label=c['r15_proposal'];origin='r15_silver_sample_screened';weight=.25
        if c['pilot_id'] in excluded:label='uncertain';origin='content_excluded';weight=0.0
        r['labels'][a]=label;r['cell_weights'][a]=weight;r['label_sources'][a]=origin
        ledger.append({'pilot_id':c['pilot_id'],'aspect':a,'text_hash':c['text_hash'],
            'before':'uncertain','after':label,'origin':origin,'weight':weight,
            'r15_proposal':c['r15_proposal'],'risk_flags':c['risk_flags']})
    for r in rows.values():
        if r['pilot_id'] in excluded:
            r['labels']={a:'uncertain' for a in r['labels']};r['cell_weights']={a:0 for a in r['labels']}
            r['content_disposition']='excluded_by_assistant_sample_read'
        r['inspection_codes']={a:CLASSES.index(v) if v in CLASSES else -100 for a,v in r['labels'].items()}
        r['eligible_for_silver_experiment']=any(w>0 and r['label_sources'][a]!='previous_annotation_unchanged' for a,w in r['cell_weights'].items())
    report={'input_reviews':len(rows),'input_pending_cells':len(cells),'sample_cells_read':len(checked),
        'new_silver_cells':sum(x['origin']=='r15_silver_sample_screened' for x in ledger),
        'assistant_read_resolved_cells':sum(x['origin']=='assistant_sample_read_not_gold' for x in ledger),
        'remaining_masked_input_cells':sum(x['after']=='uncertain' for x in ledger),
        'reviews_with_new_labels':sum(r['eligible_for_silver_experiment'] for r in rows.values()),
        'excluded_sample_reviews':len(excluded),
        'group_checks':[{'aspect':g[0],'label':g[1],'sample_n':len(v),'matches':sum(v),'silver_enabled':g in passed} for g,v in sorted(groups.items())],
        'training_started':False,'independent_gold':False,
        'warning':'Small development samples only. Silver cells were not individually read. Use cell_weights in loss; not compatible with unweighted gold loading.'}
    return list(rows.values()),ledger,report


def run(source, audit_path, output):
    source,audit_path,output=map(Path,(source,audit_path,output))
    if output.exists():raise FileExistsError('Preserve published snapshot')
    def read(p):return [json.loads(s) for s in p.read_text(encoding='utf-8').splitlines() if s.strip()]
    cells=read(source/'r15_fast_review_v1/all_proposals.jsonl')
    raw=source/'r15_sample397_direct_v1/pending_subset_draft.jsonl'
    rows,ledger,report=build(cells,read(raw),json.loads(audit_path.read_text(encoding='utf-8')))
    output.mkdir(parents=True)
    def save(n,rr):(output/n).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rr),encoding='utf-8')
    save('silver_review_snapshot.jsonl',rows);save('cell_ledger.jsonl',ledger)
    save('silver_experiment_candidates.jsonl',[r for r in rows if r['eligible_for_silver_experiment']])
    report['source_sha256']=hashlib.sha256(raw.read_bytes()).hexdigest()
    (output/'summary.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    return report
