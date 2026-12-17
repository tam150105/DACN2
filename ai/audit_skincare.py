"""Read-only structural audit of the downloaded skincare CSVs; no training."""
import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data/raw/vietnamese-skincare-reviews'
FILES = {'train': 'absa/train_3class_balanced.csv',
         'validation': 'absa/val_3class_balanced.csv',
         'test': 'tests/absa/test_3class_balanced.csv'}

def fingerprint(text):
    normalized = ' '.join(unicodedata.normalize('NFC', text).casefold().split())
    return hashlib.sha256(normalized.encode('utf-8')).digest()

def audit():
    csv.field_size_limit(10_000_000)
    report = {'normalization': 'NFC + casefold + whitespace collapse; SHA256',
              'label_mapping': 'UNVERIFIED: numeric labels retained verbatim',
              'files': {}, 'overlaps': []}
    text_sets, keyed_labels = {}, {}
    for split, filename in FILES.items():
        path = DATA / filename
        labels, aspects, triples = Counter(), Counter(), Counter()
        pairs, texts, examples = {}, set(), []
        rows = empty = malformed = replacement = suspicious = 0
        with path.open(encoding='utf-8-sig', newline='') as stream:
            reader = csv.DictReader(stream)
            if reader.fieldnames != ['content', 'aspect', 'label']:
                raise ValueError(f'Unexpected columns: {path}: {reader.fieldnames}')
            for row in reader:
                rows += 1
                if None in row or any(row.get(k) is None for k in reader.fieldnames):
                    malformed += 1
                    continue
                text, aspect, label = row['content'], row['aspect'], row['label']
                if not text.strip():
                    empty += 1
                replacement += '\ufffd' in text
                suspicious += bool(re.search(r'Ã.|Â.|â€', text))
                key = fingerprint(text)
                texts.add(key)
                pairs.setdefault((key, aspect), set()).add(label)
                triples[(key, aspect, label)] += 1
                labels[label] += 1
                aspects[(aspect, label)] += 1
                if len(examples) < 3:
                    examples.append(row)
        summary = {'path': str(path.relative_to(ROOT)), 'bytes': path.stat().st_size,
                   'sha256': hashlib.file_digest(path.open('rb'), 'sha256').hexdigest(),
                   'utf8_decode': 'PASS (strict)', 'rows': rows,
                   'unique_normalized_texts': len(texts), 'empty_text_rows': empty,
                   'malformed_rows': malformed, 'replacement_character_rows': replacement,
                   'possible_mojibake_rows_heuristic': suspicious,
                   'label_counts': dict(labels),
                   'aspect_label_counts': {f'{a}/{l}': n for (a,l),n in sorted(aspects.items())},
                   'duplicate_normalized_text_aspect_label_rows': sum(n-1 for n in triples.values()),
                   'conflicting_text_aspect_pairs': sum(len(v)>1 for v in pairs.values()),
                   'first_three_examples': examples}
        report['files'][split] = summary
        text_sets[split], keyed_labels[split] = texts, pairs
        print(f'{split}: {rows:,} rows, {len(texts):,} normalized texts', flush=True)
    for left, right in combinations(FILES, 2):
        common = text_sets[left] & text_sets[right]
        pairs = keyed_labels[left].keys() & keyed_labels[right].keys()
        report['overlaps'].append({
            'left': left, 'right': right, 'shared_normalized_texts': len(common),
            'pct_of_left_texts': round(100*len(common)/len(text_sets[left]), 4),
            'pct_of_right_texts': round(100*len(common)/len(text_sets[right]), 4),
            'shared_text_aspect_pairs': len(pairs),
            'shared_pairs_with_different_label_sets': sum(
                keyed_labels[left][key] != keyed_labels[right][key] for key in pairs)})
    raw_path = DATA / 'raw_source/reviews_final_cleaned.csv'
    all_absa = set.union(*text_sets.values())
    raw_texts, products, ratings = set(), set(), Counter()
    matched, rows, empty = set(), 0, 0
    with raw_path.open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream)
        columns = reader.fieldnames
        for row in reader:
            rows += 1
            text = row['comment'] or ''
            empty += not text.strip()
            key = fingerprint(text)
            raw_texts.add(key)
            if key in all_absa:
                matched.add(key)
            if row.get('item_id'):
                products.add(row['item_id'])
            ratings[row.get('rating_star', '')] += 1
    report['raw'] = {'path': str(raw_path.relative_to(ROOT)), 'rows': rows,
                     'utf8_decode': 'PASS (strict)', 'columns': columns,
                     'unique_normalized_texts': len(raw_texts), 'empty_text_rows': empty,
                     'distinct_nonempty_item_ids': len(products), 'rating_counts': dict(ratings),
                     'unique_absa_texts_across_splits': len(all_absa),
                     'absa_texts_found_in_raw': len(matched),
                     'absa_texts_not_found_in_raw': len(all_absa-matched)}
    target = ROOT / 'artifacts/skincare_audit.json'
    target.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({'raw': report['raw'], 'overlaps': report['overlaps']}, ensure_ascii=False), flush=True)
    print(f'Saved {target}', flush=True)

if __name__ == '__main__':
    audit()
