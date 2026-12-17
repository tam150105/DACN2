"""Freeze user-accepted pilot labels and select an unlabeled development batch; no training."""
import csv
import hashlib
import heapq
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from ai.audit_skincare import ROOT, DATA, fingerprint
from ai.prepare_skincare_pilot import ASPECTS, GROUPS, ascii_text, tokens

OUT = ROOT / 'data/processed/skincare_v2_preparation_20261022'
QC = ROOT / 'outputs/skincare-content-qc-20261022-v2/final1_content_qc_all300.json'
PILOT = ROOT / 'data/processed/skincare_pilot_v1/pilot_300.json'
POOL = ROOT / 'data/processed/skincare_pilot_v1/candidate_pool.jsonl'
CONFIG = ROOT / 'bamibert_source_sqrt_capped/config.json'
NEW_HEADS = ['skincare_texture', 'skincare_effectiveness', 'skin_suitability', 'skin_reaction']
CLASSES = ['not_mentioned', 'negative', 'neutral', 'positive']
IGNORE = -100
SEED = 'skincare-batch2-20261022-v1'
CUES = {
    'skin_reaction': r'\b(kich ung|cham chich|ngua|noi man|noi mun|len mun|di ung|cay mat|rat da)\b',
    'skin_suitability': r'\b(khong hop|ko hop|k hop|hop da|hop voi da|phu hop voi da|hop da mat|hop voi minh)\b',
    'skincare_effectiveness': r'\b(hieu qua|tac dung|cai thien|cap am|duong am|kiem dau|giam tham|sang da|thu nho lo chan long)\b',
    'skincare_texture': r'\b(tham nhanh|tham cham|kho tham|de tan|kho tan|nhon rit|bet dinh|von cuc|mong nhe)\b',
    'smell': r'\b(mui|huong thom|khong mui|ko mui)\b',
    'price': r'\b(gia re|gia dat|gia hop|gia chat|gia tot|qua dat|qua re|dang tien|phi tien|xung dang)\b',
}
QUOTA = {'skin_reaction': 40, 'skin_suitability': 35, 'skincare_effectiveness': 30,
         'skincare_texture': 20, 'smell': 15, 'price': 12, 'natural': 15}


def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def vector(labels, aspects):
    if set(labels) != set(ASPECTS):
        raise ValueError('Expected exactly the eight accepted skincare annotation fields')
    if len(aspects) != 17 or len(set(aspects)) != 17:
        raise ValueError('Expected 17 unique head names')
    if any(value not in CLASSES + ['uncertain'] for value in labels.values()):
        raise ValueError('Unknown semantic label; source numeric labels must never be mapped directly')
    return [CLASSES.index(labels[a]) if a in labels and labels[a] != 'uncertain' else IGNORE for a in aspects]


class NearIndex:
    """Exact token-set Jaccard >= .9 for selected/pilot texts, not all holdouts."""
    def __init__(self):
        self.sets = []
        self.inverted = defaultdict(set)

    def close(self, wordset):
        candidates = set()
        for word in wordset:
            candidates.update(self.inverted.get(word, ()))
        for index in candidates:
            previous = self.sets[index]
            if min(len(previous), len(wordset)) < .9 * max(len(previous), len(wordset)):
                continue
            if len(previous & wordset) / max(1, len(previous | wordset)) >= .9:
                return True
        return False

    def add(self, wordset):
        index = len(self.sets)
        self.sets.append(wordset)
        for word in wordset:
            self.inverted[word].add(index)


def protected_texts():
    csv.field_size_limit(10_000_000)
    result, files = set(), []
    sources = [(DATA / f, 'content') for f in ['absa/val_3class_balanced.csv', 'tests/absa/test_3class_balanced.csv']]
    sources += [(ROOT / f'data/processed/{folder}/{split}.jsonl', 'text')
                for folder in ['combined', 'public_v2_grouped'] for split in ['validation', 'test']]
    for filename, key in sources:
        if not filename.exists():
            raise FileNotFoundError(f'Required holdout file missing: {filename}')
        with filename.open(encoding='utf-8-sig', newline='') as stream:
            rows = csv.DictReader(stream) if filename.suffix == '.csv' else (json.loads(line) for line in stream)
            for row in rows:
                result.add(fingerprint(row[key]).hex())
        files.append({'path': str(filename.relative_to(ROOT)), 'sha256': sha(filename)})
    return result, files


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main():
    if OUT.exists():
        raise FileExistsError('Output exists; preserve the accepted snapshot and use a new version for later changes')
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    old = config['aspects']
    assert len(old) == 13 and config['classes'] == CLASSES
    aspects = old + NEW_HEADS
    assert len(set(aspects)) == 17 and aspects[:13] == old
    source = json.loads(QC.read_text(encoding='utf-8'))
    pilot = json.loads(PILOT.read_text(encoding='utf-8'))
    provenance = {r['pilot_id']: r for r in pilot}
    accepted = [r for r in source['records'] if r['content_qc']['decision'] == 'retain']
    excluded = [r['pilot_id'] for r in source['records'] if r['content_qc']['decision'] == 'exclude']
    assert len(accepted) == 288 and len(excluded) == 12 and 'SKIN-P0036' in excluded
    protected, holdout_files = protected_texts()
    distributions = {a: Counter() for a in ASPECTS}
    examples, by_group = [], Counter()
    for r in accepted:
        original = provenance[r['pilot_id']]
        assert r['content'] == original['content'] and r['text_hash'] == fingerprint(r['content']).hex()
        labels = vector(r['labels'], aspects)
        for a, value in r['labels'].items():
            distributions[a][value] += 1
        by_group[r['group']] += 1
        examples.append({'id': r['pilot_id'], 'text': r['content'], 'text_hash': r['text_hash'],
                         'source': 'skincare', 'industry': 'skincare', 'split': 'development_pilot',
                         'labels': labels, 'semantic_labels': r['labels'], 'gold': False,
                         'annotation_status': 'user_accepted_not_independently_adjudicated',
                         'original_reviewed': r['reviewed'], 'original_label_origin': r['label_origin'],
                         'item_id': original['item_id'], 'review_id': original['review_id'], 'group': r['group'],
                         'product_name': r['product_name'], 'content_qc': r['content_qc'],
                         'protected_holdout_exact_conflict': r['text_hash'] in protected,
                         'purpose': 'format_and_guideline_development_not_final_test'})
    assert len({r['text_hash'] for r in examples}) == len(examples)
    assert all(len(r['labels']) == 17 for r in examples)

    pilot_hashes = {r['text_hash'] for r in pilot}  # exclude all 300, including the rejected 12
    pilot_items = {r['item_id'] for r in pilot}
    near = NearIndex()
    for r in pilot:
        near.add(tokens(r['content']))
    counters, pool_items, reservoir = Counter(), set(), defaultdict(list)
    regex = {name: re.compile(pattern) for name, pattern in CUES.items()}
    noise = re.compile(r'\b(tivi|tu lanh|may giat|cong nghiep hoa|hien dai hoa|mat phang|duong thang|day them|hop chat vo co|hua quang han|tuong tac thuoc)\b')
    with POOL.open(encoding='utf-8') as stream:
        for line in stream:
            r = json.loads(line)
            counters['pool_scanned'] += 1
            pool_items.add(r['item_id'])
            if r['text_hash'] != fingerprint(r['content']).hex():
                raise ValueError('Stale candidate text hash')
            if r['text_hash'] in pilot_hashes:
                counters['skip_pilot_all300_exact'] += 1
                continue
            if r['text_hash'] in protected:
                counters['skip_protected_holdout_exact'] += 1
                continue
            text = ascii_text(r['content'])
            if noise.search(text) or '\ufffd' in text or len(r['content']) > 2000:
                counters['quarantine_content_or_length_hint'] += 1
                continue
            hints = [a for a, pattern in regex.items() if pattern.search(text)]
            rank = int(hashlib.sha256((SEED + r['text_hash']).encode()).hexdigest(), 16)
            # Stars only stratify selection. They never create labels or appear in the annotator file.
            for target in hints + ['natural']:
                bucket = (r['group'], target, r['sampling_band'])
                heap = reservoir[bucket]
                entry = (-rank, r['text_hash'], r, hints)
                if len(heap) < 300:
                    heapq.heappush(heap, entry)
                elif rank < -heap[0][0]:
                    heapq.heapreplace(heap, entry)
    selected, used_hashes, used_items = [], set(), Counter()
    target_counts, fallback_counts = Counter(), Counter()
    for group in GROUPS:
        quota = dict(QUOTA)
        if group == 'serum':
            quota['natural'] -= 1
        for target, number in quota.items():
            bands = [('low', round(number * .3)), ('middle', round(number * .2))]
            bands.append(('high', number - sum(n for _, n in bands)))
            for band, need in bands:
                candidates = list(reservoir[(group, target, band)])
                chosen = 0
                for fallback in [False, True]:
                    if chosen >= need:
                        break
                    if fallback:
                        candidates = [entry for b in ['low', 'middle', 'high'] for entry in reservoir[(group, target, b)]]
                    candidates.sort(key=lambda e: (used_items[e[2]['item_id']], -e[0]))
                    for _, key, r, hints in candidates:
                        if chosen >= need:
                            break
                        if key in used_hashes or used_items[r['item_id']] >= 6:
                            continue
                        wordset = tokens(r['content'])
                        if near.close(wordset):
                            counters['near_duplicate_selection_skips'] += 1
                            continue
                        row = dict(r, selection_target=target, selection_hints=hints,
                                   sampling_requested_band=band, band_fallback=fallback)
                        selected.append(row)
                        chosen += 1
                        used_hashes.add(key)
                        used_items[r['item_id']] += 1
                        near.add(wordset)
                        target_counts[target] += 1
                        fallback_counts[str(fallback)] += 1
                if chosen != need:
                    raise ValueError(f'Cannot fill diverse quota {group}/{target}/{band}: {chosen}/{need}')
    assert len(selected) == 500 and len(used_hashes) == 500
    assert not (used_hashes & (protected | pilot_hashes))
    selected.sort(key=lambda r: hashlib.sha256((SEED + ':order:' + r['text_hash']).encode()).hexdigest())
    annotator = []
    for index, r in enumerate(selected, 1):
        r['annotation_id'] = f'SKIN-B2-{index:04d}'
        annotator.append({'pilot_id': r['annotation_id'], 'group': r['group'],
                          'product_name': r['product_name'], 'content': r['content'],
                          'text_hash': r['text_hash'], 'labels': {}, 'reviewed': False,
                          'reviewer': '', 'notes': '', 'evidence': '',
                          'status': 'unlabeled', 'purpose': 'development_annotation_batch_not_gold_test'})
    count_labels = Counter(v for r in examples for v in r['labels'])
    report = {'pilot_rows': 288, 'excluded_ids': excluded, 'pilot_groups': dict(by_group),
              'pilot_label_distribution': {a: {v: distributions[a][v] for v in CLASSES + ['uncertain']} for a in ASPECTS},
              'new_head_support_excluding_not_mentioned_and_unknown': {a: sum(distributions[a][v] for v in CLASSES[1:]) for a in NEW_HEADS},
              'vector_label_counts': dict(count_labels),
              'protected_holdout_exact_conflict_ids': [r['id'] for r in examples if r['protected_holdout_exact_conflict']],
              'batch2_rows': 500, 'batch2_groups': dict(Counter(r['group'] for r in selected)),
              'batch2_targets': dict(target_counts), 'batch2_rating_band_fallbacks': dict(fallback_counts),
              'batch2_products': len(used_items), 'batch2_max_per_item': max(used_items.values()),
              'candidate_products': len(pool_items), 'pilot_products': len(pilot_items),
              'candidate_products_not_seen_in_pilot': len(pool_items - pilot_items),
              'counters': dict(counters), 'holdout_files': holdout_files,
              'limitations': ['Pilot labels accepted by user in chat; original reviewed flags are preserved, not rewritten as independent gold.',
                             'Pilot has already touched every candidate product; neither pilot nor batch2 is a fresh product-independent final test.',
                             'All batch2 labels remain unknown; regex cues only route sampling, not sentiment or aspect labels.',
                             'Near-duplicate Jaccard check covers pilot+selected batch only; near-duplicate holdouts/full-corpus clustering remain pending.',
                             'Content and product grouping are heuristic and require annotation review; selection does not certify 500 clean reviews.',
                             'No train/validation/test split or model training performed.']}
    inputs = {str(p.relative_to(ROOT)): sha(p) for p in [QC, PILOT, POOL, CONFIG]}
    OUT.mkdir(parents=True)
    write_json(OUT / 'taxonomy_v2.json', {'version': 'skincare-17heads-v1', 'aspects': aspects,
               'classes': CLASSES, 'ignore_index': IGNORE, 'old_head_count': 13,
               'old_head_order_unchanged': True, 'new_heads': NEW_HEADS})
    (OUT / 'pilot_development_288.jsonl').write_text(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in examples), encoding='utf-8')
    write_json(OUT / 'batch2_annotation_500.json', {'schema_version': 1, 'dataset_id': 'skincare-batch2-v1-20261022',
               'taxonomy': 'skincare-v1', 'records': annotator})
    (OUT / 'batch2_selection_provenance.jsonl').write_text(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in selected), encoding='utf-8')
    write_json(OUT / 'preparation_report.json', report)
    write_json(OUT / 'manifest.json', {'date': '2026-10-22', 'seed': SEED, 'inputs_sha256': inputs,
               'accepted_label_source': str(QC.relative_to(ROOT)),
               'user_decision': 'User explicitly accepted final1 labels and rejected assistant label revision; exclude 12 content-QC records only.',
               'proposal_revision_used': False, 'training_started': False})
    for filename, digest in inputs.items():
        assert sha(ROOT / filename) == digest, 'Input changed during preparation'
    print(json.dumps({k: v for k, v in report.items() if k not in ['holdout_files', 'pilot_label_distribution', 'excluded_ids']}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
