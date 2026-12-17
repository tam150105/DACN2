"""Publish a balanced 100-review inspection batch from the 10,650 reviewed skincare delta."""
import json
import random
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'artifacts/skincare35k_delta_20261108/teacher_selected_epoch2_pass1/assistant_natural_review_10650.jsonl'
OUT_DIR = ROOT / 'frontend/public/annotation/skincare35delta-final-100-20261112'
DATASET_ID = 'skincare35delta-final-100-20261112'
ASPECTS = (
    'skincare_texture',
    'skincare_effectiveness',
    'skin_suitability',
    'skin_reaction',
    'smell',
    'price',
    'packing',
    'shipping',
)
VALUES = {'not_mentioned', 'negative', 'neutral', 'positive', 'uncertain'}
GROUPS = ('moisturizer', 'serum', 'sunscreen')
GROUP_QUOTAS = {'moisturizer': 34, 'serum': 33, 'sunscreen': 33}


def pick_balanced(pool, quota_by_group, seen_ids, rng):
    """Sample records matching per-group quotas without duplicating pilot_id."""
    picked = []
    for group in GROUPS:
        need = quota_by_group[group]
        if need <= 0:
            continue
        candidates = [r for r in pool if r['group'] == group and r['pilot_id'] not in seen_ids]
        candidates.sort(key=lambda r: r['pilot_id'])
        chosen = rng.sample(candidates, need)
        for row in chosen:
            seen_ids.add(row['pilot_id'])
            picked.append(row)
    return picked


def main():
    rows = [json.loads(line) for line in SOURCE.read_text(encoding='utf-8').splitlines() if line.strip()]
    assert len(rows) == 10650, f'Expected 10650 clean rows, got {len(rows)}'
    rng = random.Random(20261112)
    seen_ids = set()

    replacements = [r for r in rows if r.get('replaces_id')]
    adjudicate_rows = [r for r in rows if r.get('content_disposition') == 'review' and not r.get('replaces_id')]
    rich_candidates = [
        r for r in rows
        if r.get('content_disposition') == 'candidate'
        and not r.get('replaces_id')
        and sum(1 for v in r['labels'].values() if v != 'not_mentioned') >= 2
    ]
    general_candidates = [r for r in rows if r.get('content_disposition') == 'candidate' and not r.get('replaces_id')]

    selected = []
    # 24 clean replacements (8 per group)
    selected.extend(pick_balanced(replacements, {'moisturizer': 8, 'serum': 8, 'sunscreen': 8}, seen_ids, rng))
    # 15 uncertain/review rows (5 per group)
    selected.extend(pick_balanced(adjudicate_rows, {'moisturizer': 5, 'serum': 5, 'sunscreen': 5}, seen_ids, rng))
    # 45 multi-aspect candidate rows (15 per group)
    selected.extend(pick_balanced(rich_candidates, {'moisturizer': 15, 'serum': 15, 'sunscreen': 15}, seen_ids, rng))
    # Remaining 16 to match overall group quotas (34 moisturizer, 33 serum, 33 sunscreen)
    current_groups = Counter(r['group'] for r in selected)
    rem_quotas = {g: GROUP_QUOTAS[g] - current_groups[g] for g in GROUPS}
    selected.extend(pick_balanced(general_candidates, rem_quotas, seen_ids, rng))

    assert len(selected) == 100
    assert len({r['pilot_id'] for r in selected}) == 100
    assert len({r['text_hash'] for r in selected}) == 100
    selected.sort(key=lambda r: (0 if not r.get('replaces_id') else 1, r['pilot_id']))

    data_records = []
    draft_records = []
    for idx, row in enumerate(selected, 1):
        assert set(row['labels']) == set(ASPECTS)
        assert all(v in VALUES for v in row['labels'].values())
        data_records.append({
            'pilot_id': row['pilot_id'],
            'group': row['group'],
            'product_name': row['product_name'],
            'content': row['content'],
            'text_hash': row['text_hash'],
            'labels': {},
            'reviewed': False,
            'reviewer': '',
            'notes': '',
            'evidence': '',
            'status': 'unlabeled',
            'gold': False,
            'purpose': 'manual_delta_sample100_user_review',
        })
        origin_tag = (
            f"Tuyển bù thay thế {row['replaces_id']}"
            if row.get('replaces_id')
            else f"Rà ngữ cảnh · mục tiêu {row.get('selection_target', 'natural')}"
        )
        disp_tag = 'có ô Phân xử (-100)' if row.get('content_disposition') == 'review' else 'đủ 8 khía cạnh'
        notes = f"[{origin_tag} · {disp_tag}] Đề xuất đã rà toàn văn, chờ bạn xem/xác nhận trên web (chưa dùng train)."
        evidence = str(row.get('evidence_full_review') or row['content'])[:19000]
        draft_records.append({
            'pilot_id': row['pilot_id'],
            'text_hash': row['text_hash'],
            'labels': {aspect: row['labels'][aspect] for aspect in ASPECTS},
            'reviewed': False,
            'reviewer': '',
            'notes': notes,
            'evidence': evidence,
            'label_origin': 'ai_draft',
            'draft_id': f'delta10650-sample100-{idx:03d}',
            'gold': False,
            'human_confirmed': False,
            'eligible_for_training': False,
        })

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    data_payload = {
        'schema_version': 1,
        'dataset_id': DATASET_ID,
        'taxonomy': 'skincare-v1',
        'revision_summary': '100 mẫu rút từ 10.650 câu delta đã rà & tuyển bù · chờ bạn kiểm tra xác nhận · chưa dùng train',
        'records': data_records,
    }
    draft_payload = {
        'schema_version': 1,
        'dataset_id': DATASET_ID,
        'taxonomy': 'skincare-v1',
        'records': draft_records,
    }
    (OUT_DIR / 'data.json').write_text(json.dumps(data_payload, ensure_ascii=False, indent=2), encoding='utf-8')
    (OUT_DIR / 'draft.json').write_text(json.dumps(draft_payload, ensure_ascii=False, indent=2), encoding='utf-8')

    summary = {
        'count': len(selected),
        'groups': dict(Counter(r['group'] for r in selected)),
        'targets': dict(Counter(r.get('selection_target') for r in selected)),
        'dispositions': dict(Counter(r.get('content_disposition') for r in selected)),
        'replacements_included': sum(1 for r in selected if r.get('replaces_id')),
        'out_dir': str(OUT_DIR.relative_to(ROOT)).replace('\\', '/'),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
