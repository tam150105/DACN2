"""Audit cached original datasets; does not alter their published splits."""
import csv
import json
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from ai.prepare_fashion import fingerprint

root = Path(__file__).resolve().parents[1]
raw = root / 'data/raw'
sets = {}
report = {}
with zipfile.ZipFile(raw / 'vicloabsa/ViCloABSA.zip') as archive:
    for name in ('train_data.json', 'dev_data.json', 'test_data.json'):
        records = json.loads(archive.read(name).decode('utf-8-sig'))
        sets['viclo:' + name] = {fingerprint(record['comment']) for record in records}
        categories = Counter()
        mixed = 0
        for record in records:
            polarities = defaultdict(set)
            for start, end, label in record['aspect-sentiment']:
                category, polarity = label.split('#')
                categories[category] += 1
                polarities[category].add(polarity)
            mixed += any(len(values) > 1 for values in polarities.values())
        report[name] = {'rows': len(records), 'unique_normalized_texts': len(sets['viclo:' + name]),
                        'span_category_counts': dict(categories),
                        'reviews_with_multiple_polarities_for_same_category': mixed}

for name in ('data_train.csv', 'data_val.csv', 'data_test.csv'):
    with (raw / 'lipstick' / name).open(encoding='utf-8-sig', newline='') as stream:
        rows = list(csv.DictReader(stream))
    sets['lipstick:' + name] = {fingerprint(record['data']) for record in rows}
    report[name] = {'rows': len(rows), 'unique_normalized_texts': len(sets['lipstick:' + name]),
                    'label_values': {column: dict(Counter(row[column] for row in rows))
                                     for column in rows[0] if column != 'data'}}

with next((raw / 'fashionreviews').glob('*.csv')).open(encoding='utf-8-sig', newline='') as stream:
    rows = list(csv.DictReader(stream))
sets['fashionreviews:all'] = {fingerprint(row['Nội dung review']) for row in rows}
report['fashionreviews'] = {'rows': len(rows), 'unique_normalized_texts': len(sets['fashionreviews:all'])}
overlaps = []
keys = list(sets)
for index, left in enumerate(keys):
    for right in keys[index + 1:]:
        count = len(sets[left] & sets[right])
        if count:
            overlaps.append({'left': left, 'right': right, 'normalized_text_overlap': count})
report['overlaps'] = overlaps
report['limitation'] = 'Exact normalized text only; no near-duplicate or augmentation lineage detection.'
destination = root / 'artifacts/absa_audit.json'
destination.parent.mkdir(exist_ok=True)
destination.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report, ensure_ascii=False, indent=2))
