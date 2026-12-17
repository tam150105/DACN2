import csv, json
from pathlib import Path
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_pilot import tokens
from ai.prepare_skincare_evaluation import PrefixNearIndex

snap = Path('data/processed/bamibert_skincare_50k_v2_audit_20261112')
all_hashes = set()
holdout_records = []

for s in ('train', 'validation', 'test'):
    with (snap / f'{s}.jsonl').open(encoding='utf-8') as f:
        for line in f:
            if line.strip():
                r = json.loads(line)
                all_hashes.add(r['text_hash'])
                all_hashes.add(fingerprint(r['text']))
                if s in ('validation', 'test'):
                    holdout_records.append({'content': r['text']})

fr_csv = Path('data/raw/fashionreviews/54f371b59744_FashionReviews.csv')
fr_unused = []
seen = set()
with fr_csv.open(encoding='utf-8-sig', newline='') as f:
    for idx, row in enumerate(csv.DictReader(f), 2):
        txt = row.get('Nội dung review', '').strip()
        if not txt:
            continue
        h = fingerprint(txt)
        if h in all_hashes or h in seen:
            continue
        seen.add(h)
        fr_unused.append({'id': f'fr_unused_{idx}', 'text': txt, 'text_hash': h, 'row': row})

print('Total fr_unused:', len(fr_unused))
service_kw = ['giao', 'ship', 'đóng gói', 'shop', 'nhân viên', 'tư vấn', 'đổi', 'trả', 'hoàn', 'thiếu', 'nhầm', 'phục vụ', 'dịch vụ', 'hỗ trợ', 'quà']
for r in fr_unused:
    tl = r['text'].lower()
    if any(k in tl for k in service_kw) or r['row'].get('Dịch vụ', '') not in ('', '0', '0.0'):
        print(f"{r['id']} | Dv={r['row'].get('Dịch vụ','')} | {r['text']}")
