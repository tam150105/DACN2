"""Package 15,000 leak-screened candidates into 30 isolated web annotation batches."""
import hashlib
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'artifacts/skincare50k_delta_20261112'
PUBLIC = ROOT / 'frontend/public/annotation/skincare50delta-20261112'
BATCH_SIZE = 500
TOTAL_BATCHES = 30


def sha(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def main():
    report = json.loads((BASE / 'selection_report.json').read_text(encoding='utf-8'))
    source_file = (
        BASE / 'assistant_natural_review_15000.jsonl'
        if (BASE / 'assistant_natural_review_15000.jsonl').is_file()
        else BASE / 'weak_drafts_15000.jsonl'
    )
    drafts = [
        json.loads(x)
        for x in source_file.read_text(encoding='utf-8').splitlines()
        if x.strip()
    ]
    assert len(drafts) == 15000, f'Expected 15000 drafts, got {len(drafts)}'
    assert report['candidate_new_rows'] == 15000

    PUBLIC.mkdir(parents=True, exist_ok=True)
    for n in range(1, TOTAL_BATCHES + 1):
        start = (n - 1) * BATCH_SIZE
        end = start + BATCH_SIZE
        rows = drafts[start:end]
        ident = f'skincare50delta-{n:02d}-20261112'
        base = {'schema_version': 1, 'dataset_id': ident, 'taxonomy': 'skincare-v1'}

        data = [
            {
                'pilot_id': r['pilot_id'],
                'group': r['group'],
                'product_name': r['product_name'],
                'content': r['content'],
                'text_hash': r['text_hash'],
                'labels': {},
                'reviewed': False,
                'reviewer': '',
                'notes': '',
                'evidence': '',
                'status': 'unlabeled',
                'gold': False,
                'purpose': 'skincare50k_delta_train_annotation',
            }
            for r in rows
        ]

        proposed = [
            {
                **r,
                'rule_evidence': r.get('evidence', {}),
                'evidence': json.dumps(r.get('evidence', {}), ensure_ascii=False)[:19000],
                'label_origin': 'ai_draft',
                'reviewed': False,
                'reviewer': '',
                'eligible_for_training': False,
                'notes': (
                    f"[Lô 50k · mục tiêu {r.get('selection_target', 'natural')}] "
                    'Nháp quy tắc, chưa được rà/duyệt thủ công.'
                ),
            }
            for r in rows
        ]

        for name, rs in [('data', data), ('draft', proposed)]:
            (PUBLIC / f'{name}_{n:02d}.json').write_text(
                json.dumps({**base, 'records': rs}, ensure_ascii=False, indent=2),
                encoding='utf-8',
            )

    sample = random.Random(20261112).sample(drafts, 100)
    (BASE / 'check_100_rule_drafts.json').write_text(
        json.dumps({'records': sample}, ensure_ascii=False, indent=2),
        encoding='utf-8',
    )
    print(f'Successfully packaged 15,000 drafts into {TOTAL_BATCHES} batches in {PUBLIC}')


if __name__ == '__main__':
    main()
