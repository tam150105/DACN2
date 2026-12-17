"""CPU-only audit of saved choices and bulk R15 review queues, never training."""
import hashlib
import itertools
import json
from collections import Counter
from pathlib import Path

LABELS = ['not_mentioned', 'negative', 'neutral', 'positive', 'uncertain']


def read(path):
    return [json.loads(s) for s in Path(path).read_text(encoding='utf-8').splitlines() if s.strip()]


def analyze(audit):
    clear = [r for r in audit if r['expected'] != 'uncertain']
    matrix = [[sum(r['expected'] == a and r['proposal'] == b for r in clear)
               for b in LABELS] for a in LABELS[:4]]
    permutations = [(sum(p[LABELS.index(r['proposal'])] == r['expected'] for r in clear), p)
                    for p in itertools.permutations(LABELS)]
    best, mapping = max(permutations)
    return {'clear_cells': len(clear), 'matches': sum(r['match'] for r in clear),
            'class_order': LABELS, 'confusion_matrix': matrix,
            'best_permuted_matches_diagnostic_only': best,
            'best_permutation_diagnostic_only': dict(zip(LABELS, mapping)),
            'neutral_errors': sum(r['proposal'] == 'neutral' and r['expected'] != 'neutral' for r in clear),
            'independent_gold_accuracy': False,
            'warning': 'Best permutation is a diagnostic fit on this sample, not a mapping fix or validation score.'}


def bucket(cell, disagreements):
    if cell.get('teacher_input_truncated'):
        return '01_truncated'
    if (cell['pilot_id'], cell['aspect']) in disagreements:
        return '02_pilot_disagreement'
    if cell['r15_proposal'] in ('negative', 'neutral'):
        return '03_rare_or_neutral'
    if cell['margin'] < .2:
        return '04_low_margin'
    return '05_remaining'


def run(base, output):
    base, output = Path(base), Path(output)
    if output.exists():
        raise FileExistsError('Preserve previous diagnostics')
    source = base/'annotation/skincare35000_20261101'
    audit_file = source/'fast_choice_pilot160_v1/assistant_audit.json'
    audit = json.loads(audit_file.read_text(encoding='utf-8'))['cells']
    remaining_file = source/'r15_sample397_direct_v1/remaining_cells.jsonl'
    cells = read(remaining_file)
    keys = [(r['pilot_id'], r['aspect']) for r in cells]
    if len(set(keys)) != len(keys) or len(audit) != 160:
        raise ValueError('Unexpected repeated or missing cells')
    disagreements = {(r['id'], r['aspect']) for r in audit if not r['match']}
    groups = {}
    for c in cells:
        name = bucket(c, disagreements) + '__' + c['aspect'] + '__' + c['r15_proposal']
        groups.setdefault(name, []).append({**c, 'review_group': name,
            'label': 'uncertain', 'inspection_code': -100, 'reviewed': False,
            'gold': False, 'eligible_for_training': False})
    output.mkdir(parents=True)
    def save(name, rows):
        (output/name).write_text(''.join(json.dumps(r, ensure_ascii=False)+'\n' for r in rows), encoding='utf-8')
    ordered = []
    for name in sorted(groups):
        group = sorted(groups[name], key=lambda c: (c['margin'], c['pilot_id']))
        save(name+'.jsonl', group)
        ordered.extend(group)
    # One full queue plus large sequential review packs, no clicks required per 160.
    save('all_pending_grouped.jsonl', ordered)
    for start in range(0, len(ordered), 2000):
        save(f'review_pack_{start//2000+1:02d}.jsonl', ordered[start:start+2000])
    report = analyze(audit)
    report.update(pending_cells=len(cells), pending_reviews=len({c['pilot_id'] for c in cells}),
        groups=len(groups), review_packs=(len(cells)+1999)//2000,
        buckets=dict(Counter(bucket(c, disagreements) for c in cells)),
        source_sha256=hashlib.sha256(remaining_file.read_bytes()).hexdigest(),
        audit_sha256=hashlib.sha256(audit_file.read_bytes()).hexdigest(),
        training_started=False, labels_changed=False, accepted_rows=0,
        gpu_inference_started=False, root_cause_confirmed=False)
    (output/'summary.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    return report
