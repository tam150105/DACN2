"""Compare published ABSA integers to raw per-aspect ratings; do not relabel."""
import csv
import json
import random
from collections import Counter, defaultdict
from pathlib import Path
from ai.audit_skincare import DATA, FILES, ROOT, fingerprint

ASPECT_COL = {'product_quality': 'product_quality', 'service': 'seller_service',
              'delivery': 'delivery_service'}

def main():
    csv.field_size_limit(10_000_000)
    absa = defaultdict(set)
    samples = defaultdict(list)
    seen = Counter()
    rng = random.Random(42)
    for split, name in FILES.items():
        with (DATA/name).open(encoding='utf-8-sig', newline='') as stream:
            for row in csv.DictReader(stream):
                key = fingerprint(row['content'])
                absa[key].add((row['aspect'], row['label']))
                group = (row['aspect'], row['label'])
                seen[group] += 1
                sample = dict(row, split=split)
                if len(samples[group]) < 8:
                    samples[group].append(sample)
                else:
                    index = rng.randrange(seen[group])
                    if index < 8:
                        samples[group][index] = sample
    tables = {aspect: Counter() for aspect in ASPECT_COL}
    text_ratings = defaultdict(set)
    exact_examples = []
    rating_rule_counts = Counter()
    raw_value_counts = {column: Counter() for column in ASPECT_COL.values()}
    with (DATA/'raw_source/reviews_final_cleaned.csv').open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream):
            key = fingerprint(row['comment'])
            for column in raw_value_counts:
                raw_value_counts[column][row[column]] += 1
            if key not in absa:
                continue
            for aspect, label in absa[key]:
                value = row[ASPECT_COL[aspect]]
                tables[aspect][(value, label)] += 1
                text_ratings[(key, aspect)].add(value)
                try:
                    star = float(value)
                    predicted = '0' if star >= 4 else ('1' if star <= 2 else '2')
                    rating_rule_counts['matched' if predicted == label else 'mismatched'] += 1
                except ValueError:
                    rating_rule_counts['missing_or_invalid'] += 1
            if len(exact_examples) < 12 and len(row['comment']) < 100:
                exact_examples.append({'content': row['comment'],
                    'raw_ratings': {a: row[c] for a,c in ASPECT_COL.items()},
                    'absa': sorted(absa[key])})
    unambiguous = Counter()
    for (key, aspect), values in text_ratings.items():
        observed = {label for a,label in absa[key] if a == aspect}
        if len(values) != 1 or len(observed) != 1:
            unambiguous['excluded_ambiguous_pairs'] += 1
            continue
        value, label = next(iter(values)), next(iter(observed))
        if value not in {'1','2','3','4','5'}:
            unambiguous['excluded_non_1_to_5_pairs'] += 1
            continue
        predicted = '0' if int(value) >= 4 else ('1' if int(value) <= 2 else '2')
        unambiguous['matched' if predicted == label else 'mismatched'] += 1
    report = {
        'interpretation': 'Evidence of numerical conversion from per-aspect raw ratings; not proof of annotation authorship.',
        'comparison_unit': 'raw row x distinct ABSA (aspect,label) for matching normalized text; ambiguous duplicate texts may multiply comparisons',
        'proposed_rule': 'raw aspect score 4/5 -> 0; 1/2 -> 1; 3 -> 2',
        'rule_comparison': dict(rating_rule_counts),
        'unique_unambiguous_text_aspect_pair_comparison': dict(unambiguous),
        'cross_tables': {a:{f'raw={v}/label={l}':n for (v,l),n in sorted(c.items())} for a,c in tables.items()},
        'raw_value_counts': {c:dict(v) for c,v in raw_value_counts.items()},
        'text_aspect_pairs_with_multiple_raw_values': sum(len(v)>1 for v in text_ratings.values()),
        'short_examples': exact_examples,
        'sample_method': 'Seed 42 reservoir, 8 rows per aspect/label across all splits; qualitative inspection only',
        'samples': {f'{a}/{l}': rows for (a,l),rows in samples.items()}}
    (ROOT/'artifacts/skincare_label_investigation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    sample_path = ROOT/'artifacts/skincare_label_samples.csv'
    with sample_path.open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=['split','aspect','label','content'])
        writer.writeheader()
        writer.writerows(row for rows in samples.values() for row in rows)
    print(json.dumps({k:v for k,v in report.items() if k != 'samples'},ensure_ascii=False,indent=2))

if __name__ == '__main__':
    main()
