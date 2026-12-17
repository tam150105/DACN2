"""Create a truthful 50k snapshot copy and a deterministic stratified audit queue."""
import argparse
import hashlib
import json
import random
import shutil
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'data/processed/bamibert_skincare_50k_reviewed_20261112'
PARENT = ROOT / 'data/processed/bamibert_skincare_35k_reviewed_20261108'
LEDGER = ROOT / 'artifacts/skincare50k_delta_20261112/assistant_natural_review_15000.jsonl'
ASPECTS = ('skin_suitability', 'skin_reaction', 'skincare_effectiveness', 'skincare_texture', 'smell', 'price', 'packing', 'shipping')


def records(path):
    with path.open(encoding='utf-8') as stream:
        for line in stream:
            if line.strip():
                yield json.loads(line)


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    if output.exists():
        raise FileExistsError(output)
    manifest = json.loads((SOURCE / 'manifest.json').read_text(encoding='utf-8'))
    parent = json.loads((PARENT / 'manifest.json').read_text(encoding='utf-8'))
    ledger = list(records(LEDGER))
    if len(ledger) != 15000 or len({r['pilot_id'] for r in ledger}) != 15000:
        raise ValueError('Delta ledger must contain 15,000 unique IDs')
    for split in ('train', 'validation', 'test'):
        if sha(SOURCE / f'{split}.jsonl') != manifest['files'][split]['sha256']:
            raise ValueError(f'{split} hash mismatch')
    if manifest['files']['train']['sources']['skincare'] != 50000 or parent['files']['train']['sources']['skincare'] != 35000:
        raise ValueError('Unexpected skincare counts')

    # Check heldouts and new delta without rewriting any data or opening heldout contents.
    if any(sha(SOURCE / f'{split}.jsonl') != sha(PARENT / f'{split}.jsonl') for split in ('validation', 'test')):
        raise ValueError('Heldout split changed')
    delta = [r for r in records(SOURCE / 'train.jsonl') if r.get('annotation_origin') == 'reviewed_skincare50k_delta_20261112']
    if len(delta) != 15000 or len({r['id'] for r in delta}) != 15000:
        raise ValueError('Train delta count/identity mismatch')
    by_id = {r['pilot_id']: r for r in ledger}
    for row in delta:
        source = by_id[row['id']]
        if row['text_hash'] != source['text_hash'] or row['text'] != source['content']:
            raise ValueError(f'Identity mismatch: {row["id"]}')
        if row['gold'] or row['human_confirmed'] or row['reviewer_type'] != 'assistant':
            raise ValueError(f'Unsupported provenance: {row["id"]}')
        if len(row['labels']) != 17 or len(row['cell_weights']) != 17:
            raise ValueError(f'Invalid head vector: {row["id"]}')
    rng = random.Random(20261112)
    buckets = {
        'reaction_negative': [r for r in ledger if r['labels']['skin_reaction'] == 'negative'],
        'reaction_positive': [r for r in ledger if r['labels']['skin_reaction'] == 'positive'],
        'suitability_negative': [r for r in ledger if r['labels']['skin_suitability'] == 'negative'],
        'suitability_positive': [r for r in ledger if r['labels']['skin_suitability'] == 'positive'],
        'effectiveness_neutral': [r for r in ledger if r['labels']['skincare_effectiveness'] == 'neutral'],
        'rare_negative': [r for r in ledger if any(r['labels'][a] == 'negative' for a in ASPECTS[3:])],
        'random': ledger,
    }
    targets = {'reaction_negative': 85, 'reaction_positive': 65, 'suitability_negative': 60, 'suitability_positive': 70,
               'effectiveness_neutral': 65, 'rare_negative': 65, 'random': 90}
    chosen = {}
    for name, population in buckets.items():
        candidates = [r for r in population if r['pilot_id'] not in chosen]
        rng.shuffle(candidates)
        if len(candidates) < targets[name]:
            raise ValueError(f'Insufficient {name}: {len(candidates)}')
        for row in candidates[:targets[name]]:
            chosen[row['pilot_id']] = name
    queue = []
    for r in ledger:
        if r['pilot_id'] in chosen:
            queue.append({'id': r['pilot_id'], 'group': r['group'], 'selection_stratum': chosen[r['pilot_id']],
                          'content': r['content'], 'current_labels': r['labels'], 'reviewer_type': r['reviewer_type'],
                          'human_confirmed': False, 'direct_semantic_review': r.get('direct_semantic_review', False),
                          'evidence_status': 'requires_independent_read', 'audit_labels': None, 'audit_notes': None})
    if len(queue) != 500:
        raise ValueError(len(queue))

    output.mkdir(parents=True)
    for split in ('train', 'validation', 'test'):
        shutil.copyfile(SOURCE / f'{split}.jsonl', output / f'{split}.jsonl')
    protocol = manifest['protocol']
    protocol['experiment'] = 'skincare50000_v2_metadata_and_audit_20261112'
    protocol['skincare_train_components'] = {'parent_skincare_train': 35000, 'reviewed_silver_delta': 15000}
    protocol['added_rows'] = 15000
    protocol['added_dispositions'] = dict(Counter(r['content_disposition'] for r in ledger))
    protocol['previous_35k_added_rows'] = parent['protocol'].get('added_rows')
    protocol['previous_35k_excluded_rows'] = parent['protocol'].get('excluded_rows')
    protocol['excluded_rows'] = 0
    protocol['excluded_dispositions'] = {}
    protocol['overlap_audit'] = {'scope': '50k delta exact hashes against parent train/validation/test', 'accepted_rows': 15000, 'rejected_overlaps': 0}
    protocol['annotation_acceptance'] = {'mode': 'assistant_and_rule_silver_pending_independent_audit', 'assistant_reviewed_flag': True,
                                         'direct_semantic_review_confirmed': False, 'user_confirmed_sample': False,
                                         'independent_human_gold': False, 'labels_are_silver': True,
                                         'ledger_eligible_for_training_flag': False, 'snapshot_contains_delta': True}
    protocol['label_limitations'] = '15,000 new rows are silver: ledger claims full review, while direct_semantic_review=false and rule adjudication was used. Independent 500-row audit is pending.'
    protocol['audit_queue'] = {'file': 'audit_500.jsonl', 'rows': 500, 'human_confirmed': 0, 'status': 'pending'}
    protocol['training_started'] = False
    protocol['web_model_changed'] = False
    protocol['snapshot_data_sha256'] = {s: sha(output / f'{s}.jsonl') for s in ('train', 'validation', 'test')}
    with (output / 'audit_500.jsonl').open('w', encoding='utf-8', newline='\n') as stream:
        for row in queue:
            stream.write(json.dumps(row, ensure_ascii=False) + '\n')
    protocol['audit_queue']['sha256'] = sha(output / 'audit_500.jsonl')
    (output / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'output': str(output), 'train': manifest['files']['train']['rows'], 'skincare': 50000,
                      'audit': len(queue), 'strata': dict(Counter(chosen.values())), 'manifest_sha256': sha(output / 'manifest.json')}, ensure_ascii=False))


if __name__ == '__main__':
    main()
