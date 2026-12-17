import json, csv, zipfile, re
from pathlib import Path
from ai.prepare_skincare_pilot import tokens
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_evaluation import PrefixNearIndex

snap = Path('data/processed/bamibert_skincare_50k_v2_audit_20261112')
all_hashes = set()
holdout_records = []
all_records_for_near = []

for s in ('train', 'validation', 'test'):
    with (snap / f'{s}.jsonl').open(encoding='utf-8') as f:
        for line in f:
            if line.strip():
                r = json.loads(line)
                all_hashes.add(r['text_hash'])
                all_hashes.add(fingerprint(r['text']))
                if s in ('validation', 'test'):
                    holdout_records.append({'content': r['text']})

# Check Pool A: FashionReviews.csv and ViCloABSA
fr_csv = Path('data/raw/fashionreviews/54f371b59744_FashionReviews.csv')
fr_unused = []
seen_h = set()
with fr_csv.open(encoding='utf-8-sig', newline='') as f:
    for idx, row in enumerate(csv.DictReader(f), 2):
        txt = row.get('Nội dung review', '').strip()
        h = fingerprint(txt) if txt else ''
        if txt and h not in all_hashes and h not in seen_h:
            seen_h.add(h)
            fr_unused.append({'id': f'fashionreviews:raw:{idx}', 'text': txt, 'text_hash': h, 'row': row})

print('Unique unused FashionReviews:', len(fr_unused))
for r in fr_unused[:15]:
    print(' ', r['id'], '| Service=', r['row'].get('Dịch vụ'), '|', r['text'][:100])
