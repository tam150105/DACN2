"""Offline data contracts and immutable experiments for the Colab workflow.

No crawling and no automatic gold labels. Original source adapters live in
combined_data; own data must be annotated and adjudicated by people.
"""
import csv
import hashlib
import json
import random
from collections import Counter, defaultdict
from pathlib import Path

from ai.combined_data import ASPECT_NAMES, EXPANDED_ASPECT_NAMES, CLASSES, IGNORE
from ai.prepare_fashion import fingerprint

SPLITS = ('train', 'validation', 'test')


def read_jsonl(path):
    return [json.loads(line) for line in Path(path).read_text(encoding='utf-8').splitlines() if line.strip()]


def write_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def validate(rows, aspects=None):
    aspects=list(aspects or ASPECT_NAMES)
    if aspects not in (ASPECT_NAMES, EXPANDED_ASPECT_NAMES):
        raise ValueError('Unsupported snapshot taxonomy.')
    if not rows:
        raise ValueError('Empty split: collect/annotate more data before continuing.')
    keys = set()
    for row in rows:
        key = (row['source'], row['id'])
        if key in keys:
            raise ValueError(f'Duplicate identity: {key}')
        keys.add(key)
        if row['industry'] not in ('fashion', 'beauty', 'skincare') or not row['text'].strip():
            raise ValueError('Invalid text or industry.')
        if row['text_hash'] != fingerprint(row['text']):
            raise ValueError('text_hash does not match text.')
        labels = row['labels']
        if len(labels) != len(aspects) or any(type(y) is not int or y not in (IGNORE, 0, 1, 2, 3) for y in labels):
            raise ValueError('Invalid aspect label vector.')
        if all(y == IGNORE for y in labels):
            raise ValueError('A review has no supervised labels.')


def freeze(splits, destination, protocol, aspects=None):
    """Never overwrite a snapshot. Change its name to create another version."""
    destination = Path(destination)
    aspects=list(aspects or ASPECT_NAMES)
    if destination.exists():
        raise FileExistsError(f'Snapshot already exists: {destination}')
    hashes = {}
    for split in SPLITS:
        validate(splits[split], aspects)
        hashes[split] = {r['text_hash'] for r in splits[split]}
    for a, b in [('train', 'validation'), ('train', 'test'), ('validation', 'test')]:
        if hashes[a] & hashes[b]:
            raise ValueError(f'Text leakage: {a}/{b}')
    destination.mkdir(parents=True)
    manifest = {'protocol': protocol, 'aspects': aspects, 'classes': CLASSES, 'files': {}}
    for split in SPLITS:
        path = destination / f'{split}.jsonl'
        path.write_text(''.join(json.dumps(dict(r, split=split), ensure_ascii=False) + '\n'
                                for r in splits[split]), encoding='utf-8')
        manifest['files'][split] = {'sha256': digest(path), 'rows': len(splits[split]),
                                  'sources': dict(Counter(r['source'] for r in splits[split])),
                                  'industries': dict(Counter(r['industry'] for r in splits[split]))}
    write_json(destination / 'manifest.json', manifest)
    return manifest


def verify_snapshot(folder):
    folder = Path(folder)
    manifest = json.loads((folder / 'manifest.json').read_text(encoding='utf-8'))
    if manifest['aspects'] not in (ASPECT_NAMES, EXPANDED_ASPECT_NAMES) or manifest['classes'] != CLASSES:
        raise ValueError('Snapshot taxonomy changed.')
    for split in SPLITS:
        if digest(folder / f'{split}.jsonl') != manifest['files'][split]['sha256']:
            raise ValueError(f'Snapshot changed: {split}')
    return manifest


def own_annotation_template(path):
    """Header only; never generate examples that could be mistaken for real data."""
    path = Path(path)
    if path.exists():
        raise FileExistsError(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('w', encoding='utf-8-sig', newline='') as stream:
        csv.writer(stream).writerow(['review_id', 'text', 'industry', 'product_group', 'data_type',
                                    'annotator_a', 'labels_a_json', 'annotator_b', 'labels_b_json',
                                    'adjudicator', 'final_labels_json'])


def load_own_annotations(path):
    """Missing key = unknown (-100); explicitly annotated absence = 0.

    Use pseudonymous reviewer IDs and a product_group unique across shops.
    Synthetic and seed rows must go into a separate exploratory dataset.
    This validates provenance declarations; it cannot prove annotators are human.
    """
    rows, agreements, compared = [], 0, 0
    with Path(path).open(encoding='utf-8-sig', newline='') as stream:
        for item in csv.DictReader(stream):
            if item['data_type'] != 'real':
                raise ValueError('The confirmatory own-data workflow accepts real reviews only.')
            if not item['product_group'].strip():
                raise ValueError('product_group is required for grouped splitting.')
            if not item['annotator_a'] or not item['annotator_b'] or item['annotator_a'] == item['annotator_b']:
                raise ValueError('Two distinct human annotator IDs are required.')
            a, b, final = (json.loads(item[k]) for k in ('labels_a_json', 'labels_b_json', 'final_labels_json'))
            for labels in (a, b, final):
                if not isinstance(labels, dict) or set(labels) - set(ASPECT_NAMES):
                    raise ValueError('Labels must be an aspect-name dictionary.')
                if any(type(v) is not int or v not in (0, 1, 2, 3) for v in labels.values()):
                    raise ValueError('Annotation values must be integers 0..3; omit unknown aspects.')
            if a != b and not item['adjudicator'].strip():
                raise ValueError('Disagreement requires a human adjudicator.')
            if not item['adjudicator'].strip() and final != a:
                raise ValueError('Unadjudicated final labels must match the agreed labels.')
            for key in set(a) & set(b):
                agreements += int(a[key] == b[key])
                compared += 1
            text = item['text'].strip()
            rows.append({'id': fingerprint(item['review_id']), 'text': text,
                         'text_hash': fingerprint(text), 'source': 'own_real', 'industry': item['industry'],
                         'product_group': fingerprint(item['product_group']), 'gold': True,
                         'annotation_method': 'two_humans_and_adjudication', 'data_type': 'real',
                         'labels': [final.get(k, IGNORE) for k in ASPECT_NAMES]})
    validate(rows)
    return rows, {'agreement_rate_on_shared_annotations': agreements / compared if compared else None,
                  'compared_aspect_labels': compared, 'note': 'Raw agreement, not Cohen kappa.'}


def group_own_split(rows, seed=42):
    """Keep product groups AND exact duplicate texts together; no resampling yet."""
    validate(rows)
    parent = list(range(len(rows)))
    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    seen = {}
    for i, r in enumerate(rows):
        for key in [('product', r['product_group']), ('text', r['text_hash'])]:
            if key in seen:
                parent[root(i)] = root(seen[key])
            seen[key] = i
    groups = defaultdict(list)
    for i, r in enumerate(rows):
        groups[root(i)].append(r)
    units = list(groups.values())
    if len(units) < 7:
        raise ValueError('Need at least seven independent product/duplicate groups; collect more.')
    random.Random(seed).shuffle(units)
    n_val = max(1, round(len(units) * .15))
    n_test = max(1, round(len(units) * .15))
    result = {'test': sum(units[:n_test], []), 'validation': sum(units[n_test:n_test+n_val], []),
              'train': sum(units[n_test+n_val:], [])}
    for split, items in result.items():
        if {r['industry'] for r in items} != {r['industry'] for r in rows}:
            raise ValueError(f'{split} misses a collected industry. Add groups; do not search seeds using test scores.')
    return result


def stage2_snapshot(own_folder, public_folder, destination, replay_per_source=0, seed=42):
    verify_snapshot(own_folder)
    verify_snapshot(public_folder)
    own = {s: read_jsonl(Path(own_folder) / f'{s}.jsonl') for s in SPLITS}
    public = {s: read_jsonl(Path(public_folder) / f'{s}.jsonl') for s in SPLITS}
    # The stage-1 model has already seen public train AND selected on public val.
    exposed = {r['text_hash'] for s in ('train', 'validation') for r in public[s]}
    own_test = {r['text_hash'] for r in own['test']}
    if exposed & own_test:
        raise ValueError('Own test overlaps stage-1 exposure. Rebuild public snapshot and retrain stage 1.')
    public_heldout = {r['text_hash'] for s in ('validation', 'test') for r in public[s]}
    if public_heldout & {r['text_hash'] for r in own['train']}:
        raise ValueError('Own train overlaps public heldout: resolve split ownership before training.')
    forbidden = {r['text_hash'] for s in SPLITS for r in own[s]}
    candidates = defaultdict(list)
    for r in public['train']:
        if r['text_hash'] not in forbidden:
            candidates[r['source']].append(r)
    rng = random.Random(seed)
    if replay_per_source < 0:
        raise ValueError('replay_per_source must be nonnegative.')
    for items in candidates.values():
        rng.shuffle(items)
        own['train'].extend(items[:replay_per_source])
    return freeze(own, destination, {'stage': 2, 'seed': seed, 'replay_per_source': replay_per_source,
                                    'own_manifest': digest(Path(own_folder) / 'manifest.json'),
                                    'public_manifest': digest(Path(public_folder) / 'manifest.json')})


def near_duplicate_candidates(rows, max_candidates=200):
    """Exploratory token-bigram inverted index; manual review, not a leakage proof.

    Bound buckets to avoid quadratic generic-review comparisons. No automatic
    changes to test labels or official splits. Check flags before freezing.
    """
    buckets = defaultdict(list)
    candidates = []
    signatures = []
    for i, r in enumerate(rows):
        words = r['text'].casefold().split()
        shingles = set(zip(words, words[1:]))
        signatures.append(shingles)
        if len(words) < 8:
            continue
        keys = sorted(shingles, key=lambda x: hashlib.sha256(repr(x).encode()).hexdigest())[:3]
        possible = {j for k in keys for j in buckets[k]}
        for j in sorted(possible):
            if rows[j]['split'] == r['split'] or rows[j]['text_hash'] == r['text_hash']:
                continue
            other = signatures[j]
            score = len(shingles & other) / max(1, len(shingles | other))
            if score >= .85:
                candidates.append({'a': rows[j]['id'], 'b': r['id'], 'source_a': rows[j]['source'],
                                   'source_b': r['source'], 'split_a': rows[j]['split'],
                                   'split_b': r['split'], 'jaccard': score,
                                   'text_a': rows[j]['text'], 'text_b': r['text']})
                if len(candidates) >= max_candidates:
                    return candidates
        for key in keys:
            if len(buckets[key]) < 100:
                buckets[key].append(i)
    return candidates
