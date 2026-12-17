"""Inventory all raw reviews and reserve unlabeled, seen-product evaluation candidates."""
import csv
import hashlib
import heapq
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from ai.audit_skincare import ROOT, DATA, fingerprint
from ai.prepare_skincare_pilot import category, GROUPS, tokens, ascii_text
from ai.prepare_skincare_v2_stage import sha

OUT = ROOT/'data/processed/skincare_evaluation_candidates_20261023'
RAW = DATA/'raw_source/reviews_final_cleaned.csv'
STAGE = ROOT/'data/processed/skincare_v2_preparation_20261022'
SEED = 'skincare-eval-candidates-20261023-v1'
QUOTA = 250  # each of three groups in each split


def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')


def jsonlines(path):
    with path.open(encoding='utf-8') as stream:
        for line in stream:
            if line.strip():
                yield json.loads(line)


class PrefixNearIndex:
    """Exact token-set Jaccard >= .9 via a deterministic prefix filter.

    All sets share one total token order. Any matching pair must have overlapping
    prefixes of length n-ceil(.9*n)+1; final verification uses integer arithmetic.
    Accent folding/token sets deliberately over-group some distinct sentences.
    """
    def __init__(self, records):
        self.sets = [tokens(r['content']) for r in records]
        self.frequency = Counter(t for words in self.sets for t in words)
        self.postings = defaultdict(set)
        for index, words in enumerate(self.sets):
            for token in self.prefix(words):
                self.postings[token].add(index)

    def prefix(self, words):
        length = len(words) - (9*len(words)+9)//10 + 1
        return sorted(words, key=lambda t: (self.frequency.get(t, 0), t))[:length] if words else []

    def find(self, words):
        possible = set()
        for token in self.prefix(words):
            possible.update(self.postings.get(token, ()))
        result = []
        for index in possible:
            other = self.sets[index]
            if 10*min(len(words), len(other)) < 9*max(len(words), len(other)):
                continue
            overlap = len(words & other)
            if overlap and 10*overlap >= 9*(len(words)+len(other)-overlap):
                result.append(index)
        return result


def triage(text):
    """Conservative flags, not a guarantee that remaining reviews are clean."""
    if not text.strip() or '\ufffd' in text or len(re.findall(r'\w+', text)) < 4:
        return 'short_empty_or_encoding'
    flat = ascii_text(text)
    if re.search(r'https?://|\b(zalo|telegram|inbox|hotline|lien he|can pass|minh pass|nhuong lai|em gom)\b', flat):
        return 'contact_or_resale_hint'
    if re.search(r'(?:\d[\s.\-]*){9,}', text):
        return 'phone_like_sequence'
    if len(text) > 1800 or len(re.findall(r'[✅✔👉🚚💖✈]', text)) >= 5:
        return 'long_or_advertisement_hint'
    return None


def main():
    if OUT.exists():
        raise FileExistsError('Preserve existing evaluation reservation; use a new version.')
    csv.field_size_limit(10_000_000)
    inputs = [RAW, ROOT/'data/processed/skincare_pilot_v1/pilot_300.json',
              STAGE/'batch2_selection_provenance.jsonl']
    pilot = json.loads(inputs[1].read_text(encoding='utf-8'))
    development = pilot + list(jsonlines(inputs[2]))
    development_hashes = {r['text_hash'] for r in development}
    development_items = {r['item_id'] for r in development}
    heldout = {}
    for split, relative in [('validation', 'absa/val_3class_balanced.csv'),
                            ('test', 'tests/absa/test_3class_balanced.csv')]:
        path = DATA/relative
        inputs.append(path)
        with path.open(encoding='utf-8-sig', newline='') as stream:
            heldout[split] = {fingerprint(r['content']).hex() for r in csv.DictReader(stream)}
    ambiguous = heldout['validation'] & heldout['test']
    raw_hash = sha(RAW)
    inventory = defaultdict(lambda: {'rows': 0, 'groups': Counter(), 'names': Counter()})
    counts, unique, buckets = Counter(), set(), defaultdict(list)
    seen_products_by_group = defaultdict(set)
    name_groups = {}
    with RAW.open(encoding='utf-8-sig', newline='') as stream:
        for line, r in enumerate(csv.DictReader(stream), 2):
            counts['raw_rows'] += 1
            item, text, name = r['item_id'], r['comment'] or '', r['product_name']
            if name not in name_groups:
                name_groups[name] = category(name)
            group = name_groups[name]
            product = inventory[item]
            product['rows'] += 1
            product['groups'][group] += 1
            product['names'][name] += 1
            counts['raw_group_'+group] += 1
            key = fingerprint(text).hex()
            if key in unique:
                counts['duplicate_normalized_raw_rows'] += 1
                continue
            unique.add(key)
            if group not in GROUPS:
                continue
            seen_products_by_group[group].add(item)
            if key in development_hashes:
                counts['excluded_development_text'] += 1
                continue
            if key in ambiguous:
                counts['excluded_shared_public_validation_test'] += 1
                continue
            split = 'validation' if key in heldout['validation'] else ('test' if key in heldout['test'] else None)
            if split is None:
                continue
            reason = triage(text)
            if reason:
                counts['candidate_triage_'+reason] += 1
                continue
            counts[f'eligible_{split}_{group}'] += 1
            record = {'raw_row': line, 'review_id': r['review_id'], 'item_id': item,
                      'group': group, 'product_name': name, 'content': text, 'text_hash': key,
                      'public_original_split': split, 'product_seen_in_development': item in development_items}
            rank = int(hashlib.sha256((SEED+key).encode()).hexdigest(), 16)
            bucket = buckets[(split, group, item)]
            entry = (-rank, key, record)
            if len(bucket) < 24:
                heapq.heappush(bucket, entry)
            elif rank < -bucket[0][0]:
                heapq.heapreplace(bucket, entry)
    print(f'Inventory: {counts["raw_rows"]} rows, {len(unique)} unique texts, {len(inventory)} products.', flush=True)
    # Oversample by product, then screen against both current and historical exposure.
    candidates = [r for heap in buckets.values() for _, _, r in heap]
    index = PrefixNearIndex(candidates)
    rejected = set()
    exposure_counts = Counter()
    for record in development:
        rejected.update(index.find(tokens(record['content'])))
    legacy_paths = [ROOT/f'data/processed/{folder}/{split}.jsonl'
                    for folder in ['combined', 'public_v2_grouped'] for split in ['train', 'validation', 'test']]
    for path in legacy_paths:
        if not path.exists():
            raise FileNotFoundError(path)
        inputs.append(path)
        for row in jsonlines(path):
            exposure_counts[str(path.relative_to(ROOT))] += 1
            rejected.update(index.find(tokens(row['text'])))
    print(f'Exposure screening: {len(candidates)} candidates, {len(rejected)} flagged near previous exposure.', flush=True)
    available = defaultdict(list)
    for i, record in enumerate(candidates):
        if i not in rejected:
            available[(record['public_original_split'], record['group'], record['item_id'])].append(record)
    for rows in available.values():
        rows.sort(key=lambda r: hashlib.sha256((SEED+r['text_hash']).encode()).hexdigest())
    selected = []
    # Rebuild the tiny index periodically; exact pairwise check for selected only.
    selected_tokens = []
    for split in ['validation', 'test']:
        for group in GROUPS:
            keys = sorted(k for k in available if k[:2] == (split, group))
            count = 0
            while count < QUOTA:
                progress = False
                for key in keys:
                    while available[key]:
                        record = available[key].pop()
                        words = tokens(record['content'])
                        if any(10*len(words & old) >= 9*len(words | old) for old in selected_tokens):
                            counts['skipped_selected_near_duplicate'] += 1
                            continue
                        selected.append(record)
                        selected_tokens.append(words)
                        count += 1
                        progress = True
                        break
                    if count == QUOTA:
                        break
                if not progress:
                    raise ValueError(f'Insufficient candidates for {split}/{group}: {count}; do not relax protection silently.')
    assert len(selected) == 1500 and len({r['text_hash'] for r in selected}) == 1500
    for split in ['validation', 'test']:
        serial = 0
        for r in selected:
            if r['public_original_split'] == split:
                serial += 1
                r['pilot_id'] = f'SKIN-{split.upper()}-{serial:04d}'
    OUT.mkdir(parents=True)
    # Reserve all near matches throughout raw, including those in future train pools.
    reserve_index = PrefixNearIndex(selected)
    reserved, near_rows = set(), 0
    with RAW.open(encoding='utf-8-sig', newline='') as stream, (OUT/'training_exclusions.jsonl').open('w', encoding='utf-8') as excluded:
        for r in csv.DictReader(stream):
            text = r['comment'] or ''
            matches = reserve_index.find(tokens(text))
            if matches:
                key = fingerprint(text).hex()
                near_rows += 1
                if key not in reserved:
                    reserved.add(key)
                    excluded.write(json.dumps({'text_hash': key, 'reason': 'exact_or_token_jaccard_ge_0.9_to_reserved_evaluation',
                        'reserved_ids': sorted(selected[i]['pilot_id'] for i in matches)}, ensure_ascii=False)+'\n')
    assert {r['text_hash'] for r in selected}.issubset(reserved)
    assert not reserved & development_hashes
    product_rows = [{'item_id': item, 'raw_reviews': data['rows'],
                     'product_name': data['names'].most_common(1)[0][0], 'group_counts': dict(data['groups']),
                     'seen_in_development': item in development_items} for item, data in sorted(inventory.items())]
    dump(OUT/'product_inventory.json', product_rows)
    for split in ['validation', 'test']:
        records = [{k: r[k] for k in ['pilot_id', 'group', 'product_name', 'content', 'text_hash']} |
                   {'labels': {}, 'reviewed': False, 'purpose': 'evaluation_candidate_unlabeled_not_gold'}
                   for r in selected if r['public_original_split'] == split]
        dump(OUT/f'{split}_annotation_750.json', {'schema_version': 1,
             'dataset_id': f'skincare-{split}-candidate-v1-20261023', 'taxonomy': 'skincare-v1', 'records': records})
    (OUT/'selection_provenance.jsonl').write_text(''.join(json.dumps(r, ensure_ascii=False)+'\n' for r in selected), encoding='utf-8')
    report = {'counts': dict(counts), 'raw_unique_texts': len(unique), 'raw_products': len(inventory),
        'development_items': len(development_items), 'unseen_products_all_categories': sum(r['item_id'] not in development_items for r in product_rows),
        'unseen_products_in_current_three_groups': sorted(set.union(*seen_products_by_group.values())-development_items),
        'candidate_reservoir_size': len(candidates), 'candidate_near_exposure_rejected': len(rejected),
        'legacy_exposure_rows_scanned': dict(exposure_counts), 'development_rows_protected': len(development),
        'selected_counts': dict(Counter(r['public_original_split']+'/'+r['group'] for r in selected)),
        'selected_unique_products': {s: len({r['item_id'] for r in selected if r['public_original_split']==s}) for s in ['validation','test']},
        'selected_unseen_product_reviews': sum(not r['product_seen_in_development'] for r in selected),
        'training_exclusion_unique_texts': len(reserved), 'training_exclusion_raw_rows': near_rows,
        'protocol': 'seen_product_review_level_public_split_preserved_candidates_not_gold',
        'sampling': 'deterministic_product_round_robin_250_each_group_no_rating_or_source_label_used',
        'near_duplicate_rule': 'accent-folded token-set Jaccard >=0.9, exact prefix-filter verification',
        'label_status': 'all_empty_requires_human_review', 'training_started': False,
        'limits': ['No unseen products in current three-group scope; not product-independent evaluation.',
            'Equal group quotas and product round robin differ from natural review traffic.',
            'Name-based categories and content flags need human review; not certified clean.',
            'Token-set Jaccard does not catch every semantic paraphrase.',
            'Legacy local copies scanned; Colab baseline training snapshot manifest is not available locally for identity verification.',
            'Existing source labels and rating stars were not used as annotation labels or sampling strata.',
            'Test candidates must be sealed before training; do not tune prompts or models on their annotations.']}
    dump(OUT/'report.json', report)
    assert sha(RAW) == raw_hash
    dump(OUT/'manifest.json', {'seed': SEED, 'inputs_sha256': {str(p.relative_to(ROOT)): sha(p) for p in inputs},
                             'raw_unchanged': True, 'no_training': True, 'candidate_labels_generated': False})
    print(json.dumps({k: report[k] for k in ['selected_counts', 'selected_unique_products',
          'selected_unseen_product_reviews', 'training_exclusion_unique_texts']}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
