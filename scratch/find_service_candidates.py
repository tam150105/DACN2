import csv, json, re
from pathlib import Path
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_pilot import tokens
from ai.prepare_skincare_evaluation import PrefixNearIndex

snap = Path('data/processed/bamibert_skincare_50k_v2_audit_20261112')
all_hashes = set()
used_products = set()
all_existing_records = []

for s in ('train', 'validation', 'test'):
    with (snap / f'{s}.jsonl').open(encoding='utf-8') as f:
        for line in f:
            if line.strip():
                r = json.loads(line)
                all_hashes.add(r['text_hash'])
                all_hashes.add(fingerprint(r['text']))
                if r.get('product_name'):
                    used_products.add(r['product_name'])
                all_existing_records.append({'content': r['text']})

print('Building near-duplicate index over all existing train/val/test...')
near_index = PrefixNearIndex(all_existing_records)

# Check FashionReviews unused that are NOT near-duplicates of train/val/test
fr_csv = Path('data/raw/fashionreviews/54f371b59744_FashionReviews.csv')
fr_clean = []
seen = set()
with fr_csv.open(encoding='utf-8-sig', newline='') as f:
    for idx, row in enumerate(csv.DictReader(f), 2):
        txt = row.get('Nội dung review', '').strip()
        if not txt:
            continue
        h = fingerprint(txt)
        if h in all_hashes or h in seen:
            continue
        if near_index.find(tokens(txt)):
            continue
        seen.add(h)
        fr_clean.append({'id': f'fr_unused_{idx}', 'text': txt, 'text_hash': h, 'raw_service': row.get('Dịch vụ', '')})

print('Clean non-near-duplicate FashionReviews unused:', len(fr_clean))
for r in fr_clean[:10]:
    print(' ', r['id'], 'raw_service=', r['raw_service'], '|', r['text'][:100])
