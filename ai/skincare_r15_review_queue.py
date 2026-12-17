"""Reuse pinned R15 predictions as sidecar suggestions; never accept labels."""
import hashlib
import json
import math
import random
from collections import Counter
from pathlib import Path

ASPECTS = ['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction','smell','price','packing','shipping']
CLASSES = ['not_mentioned','negative','neutral','positive']
R15_SHA = 'f85aff9a5c97e6c859077da7f26cdbc700dc53229dda893e32c7a1f9419f1264'


def cached_predictions(folder):
    folder = Path(folder)
    provenance = json.loads((folder/'provenance.json').read_text(encoding='utf-8'))
    contract = provenance['contract']
    signature = hashlib.sha256(json.dumps(contract,sort_keys=True).encode()).hexdigest()
    if provenance['signature'] != signature or contract['classifier_sha256'] != R15_SHA:
        raise ValueError('Unverified R15 provenance')
    rows = []
    for path in sorted(folder.glob('chunk_*.json')):
        obj = json.loads(path.read_text(encoding='utf-8'))
        records = obj['records']
        checksum = hashlib.sha256(json.dumps(records,ensure_ascii=False,sort_keys=True).encode()).hexdigest()
        if obj['signature'] != signature or obj['records_sha256'] != checksum:
            raise ValueError('Changed teacher chunk')
        if obj['identities'] != [[r['pilot_id'],r['text_hash']] for r in records]:
            raise ValueError('Changed teacher identities')
        rows.extend(records)
    if len(rows) != contract['rows'] or len({r['pilot_id'] for r in rows}) != len(rows):
        raise ValueError('Incomplete or repeated teacher predictions')
    return {r['pilot_id']:r for r in rows}


def build_queue(rows, teachers):
    cells = []
    seen = set()
    for row in rows:
        ident = row['pilot_id']
        if ident in seen:
            raise ValueError('Duplicate input')
        seen.add(ident)
        if row.get('content_disposition') != 'candidate':
            continue
        teacher = teachers[ident]
        if (row['text_hash'],row['content']) != (teacher['text_hash'],teacher['content']):
            raise ValueError('Teacher text mismatch')
        for aspect in ASPECTS:
            if row['labels'][aspect] != 'uncertain':
                continue
            p = teacher['teacher_suggestions'][aspect]['probabilities']
            if len(p) != 4 or any(not math.isfinite(x) or x < 0 or x > 1 for x in p) or abs(sum(p)-1) > .001:
                raise ValueError('Invalid probabilities')
            order = sorted(range(4),key=lambda i:p[i],reverse=True)
            truncated = bool(teacher.get('teacher_input_truncated'))
            cells.append({'pilot_id':ident,'text_hash':row['text_hash'],'content':row['content'],
                          'aspect':aspect,'label':'uncertain','inspection_code':-100,
                          'r15_proposal':CLASSES[order[0]],'probabilities':p,'score':p[order[0]],
                          'margin':p[order[0]]-p[order[1]],'teacher_input_truncated':truncated,
                          'review_priority':'truncated' if truncated else 'needs_review',
                          'reviewed':False,'gold':False,'eligible_for_training':False})
    return sorted(cells,key=lambda c:(not c['teacher_input_truncated'],c['margin'],c['pilot_id'],c['aspect']))


def export(rows, teachers, output):
    output = Path(output)
    if output.exists():
        raise FileExistsError('Preserve previous output; choose a new folder')
    cells = build_queue(rows,teachers)
    output.mkdir(parents=True)
    def save(name, records):
        (output/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in records),encoding='utf-8')
    save('remaining_cells.jsonl',cells)
    # Keep original proposals intact: this export does not promote R15 predictions.
    save('annotations_unchanged.jsonl',rows)
    for aspect in ASPECTS:
        save(aspect+'.jsonl',[c for c in cells if c['aspect']==aspect])
    rng = random.Random(42)
    sample_ids = set(rng.sample(range(len(cells)),min(100,len(cells))))
    for aspect in ASPECTS:
        for label in CLASSES:
            candidates = [i for i,c in enumerate(cells) if c['aspect']==aspect and c['r15_proposal']==label]
            sample_ids.update(rng.sample(candidates,min(10,len(candidates))))
    save('review_sample.jsonl',[cells[i] for i in sorted(sample_ids)])
    summary = {'input_rows':len(rows),'rows_with_pending_cells':len({c['pilot_id'] for c in cells}),
               'pending_cells':len(cells),'by_aspect':dict(Counter(c['aspect'] for c in cells)),
               'sample_cells':len(sample_ids),'training_started':False,'accepted_new_rows':0,
               'labels_changed':False,'gpu_inference_started':False,'teacher_classifier_sha256':R15_SHA,
               'warning':'R15 suggestions only; scores are not calibrated accuracy. Unknown cells remain -100.'}
    (output/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    return summary
