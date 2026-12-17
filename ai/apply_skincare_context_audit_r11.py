"""Apply the 25 explicit audit proposals, preserving the pre-correction findings."""
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_context_r10_20261025'
OUT=ROOT/'data/processed/skincare_15000_context_r11_20261025'

def read(path):return [json.loads(l) for l in path.read_text(encoding='utf-8').splitlines()]

def main():
    if OUT.exists():raise FileExistsError('Preserve revisions')
    rows=read(SOURCE/'context_15000.jsonl')
    audit={r['pilot_id']:r for r in read(SOURCE/'final_reviewed_25.jsonl')}
    changes=[]
    for r in rows:
        if r['pilot_id'] not in audit:continue
        a=audit[r['pilot_id']]
        assert r['text_hash']==a['text_hash'] and r['content']==a['content']
        changes.append({'pilot_id':r['pilot_id'],'before':r['labels'],'after':a['audit_proposal'],'note':a['audit_note']})
        r['labels']=a['audit_proposal']
        r['assistant_development_review']={'note':a['audit_note'],'independent_human_gold':False}
        r['inspection_codes']={k:(['not_mentioned','negative','neutral','positive'].index(v) if v!='uncertain' and not r['excluded_pending_content_review'] else -100) for k,v in r['labels'].items()}
    OUT.mkdir(parents=True)
    def save(name,data):(OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in data),encoding='utf-8')
    save('context_15000.jsonl',rows)
    save('audit_corrections_25.jsonl',changes)
    excluded=[r for r in rows if r['excluded_pending_content_review']]
    active=[r for r in rows if not r['excluded_pending_content_review']]
    save('content_quarantine.jsonl',excluded)
    save('non_quarantined_candidates.jsonl',active)
    save('cell_review_queue.jsonl',[r for r in active if 'uncertain' in r['labels'].values()])
    save('masked_labels_inspection.jsonl',[{'pilot_id':r['pilot_id'],'text_hash':r['text_hash'],'labels':r['inspection_codes'],'excluded':r['excluded_pending_content_review'],'eligible_for_training':False} for r in rows])
    report=json.loads((SOURCE/'report.json').read_text(encoding='utf-8'))
    report.update({'revision':'r11','assistant_development_reviewed_rows':sum(bool(r.get('assistant_development_review')) for r in rows),
        'non_quarantined_rows_with_masked_cells':sum('uncertain' in r['labels'].values() for r in active),
        'masked_cells_non_quarantined':sum(v=='uncertain' for r in active for v in r['labels'].values()),
        'latest_audit_pre_correction':str(SOURCE/'final_audit_report.json'),
        'latest_audit_status':'25 reviewed; corrections applied as development labels. No claim of independent post-repair accuracy.',
        'source_sha256':hashlib.sha256((SOURCE/'context_15000.jsonl').read_bytes()).hexdigest(),
        'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'quality_gate':'NOT_READY_TO_FREEZE_20000'})
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
