"""Snapshot the user's batch 2 export and prepare development candidates; never train."""
import json
from collections import Counter
from pathlib import Path

from ai.prepare_skincare_v2_stage import ROOT, OUT, ASPECTS, vector, sha

DEST = ROOT / 'data/processed/skincare_batch2_checked_20261023'
SOURCE = Path('C:/Users/adm/Downloads/final2.json')
QC = {
    35: 'Quảng cáo sản phẩm uống, ngoài phạm vi skincare.',
    49: 'Nội dung trộn nhận xét với quảng cáo/đặt hàng; cần xác định phần review.',
    173: 'Đoạn giới thiệu sản phẩm bị cắt, chưa rõ là trải nghiệm người mua.',
    249: 'Trộn trải nghiệm không hợp với rao bán lại và thông tin liên hệ.',
    303: 'Quảng cáo son môi, ngoài phạm vi đợt skincare.',
    348: 'Review dưỡng thể, lệch phạm vi kem dưỡng mặt/serum/chống nắng đang tuyển.',
    406: 'Quảng cáo kính mắt, ngoài phạm vi skincare.',
    442: 'Trộn rao bán với các đoạn đánh giá chưa rõ tính nhất quán.',
}


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main():
    original = read(SOURCE)
    dataset = read(OUT / 'batch2_annotation_500.json')
    draft = read(OUT / 'ai_draft_batch2_500.json')
    known = {r['pilot_id']: r for r in dataset['records']}
    drafts = {r['pilot_id']: r for r in draft['records']}
    rows = original['records']
    assert original['schema_version'] == 1 and original['dataset_id'] == dataset['dataset_id']
    assert len(rows) == 500 and len({r['pilot_id'] for r in rows}) == 500
    assert {r['pilot_id'] for r in rows} == set(known)
    taxonomy = read(OUT / 'taxonomy_v2.json')
    provenance = {r['annotation_id']: r for r in map(json.loads, (OUT / 'batch2_selection_provenance.jsonl').read_text(encoding='utf-8').splitlines())}
    pilot = list(map(json.loads, (OUT / 'pilot_development_288.jsonl').read_text(encoding='utf-8').splitlines()))
    normalized, quarantine, changed_rows, changed_cells = [], [], [], 0
    for r in rows:
        baseline = known[r['pilot_id']]
        assert all(r[key] == baseline[key] for key in ['content', 'text_hash', 'product_name', 'group'])
        labels = vector(r['labels'], taxonomy['aspects'])
        changes = [a for a in ASPECTS if r['labels'][a] != drafts[r['pilot_id']]['labels'][a]]
        changed_cells += len(changes)
        if changes:
            changed_rows.append({'id': r['pilot_id'], 'changed_aspects': changes})
        number = int(r['pilot_id'].split('-')[-1])
        if number in QC:
            quarantine.append({**r, 'content_qc': {
                'decision': 'quarantine_pending_content_review', 'reason': QC[number],
                'origin': 'assistant_content_triage', 'human_confirmed': False,
                'labels_unchanged': True,
            }})
            continue
        p = provenance[r['pilot_id']]
        normalized.append({
            'id': r['pilot_id'], 'text': r['content'], 'text_hash': r['text_hash'],
            'source': 'skincare', 'industry': 'skincare', 'split': 'development_batch2',
            'labels': labels, 'semantic_labels': r['labels'], 'gold': False,
            'annotation_status': 'user_reported_review_complete_not_independently_adjudicated',
            'original_reviewed': r.get('reviewed'), 'original_label_origin': r.get('label_origin'),
            'item_id': p['item_id'], 'review_id': p['review_id'], 'group': p['group'],
            'product_name': p['product_name'],
            'content_qc': 'not_flagged_by_current_triage_not_certified_clean',
        })
    combined = pilot + normalized
    assert len(normalized) == 492 and len(combined) == 780
    assert len({r['id'] for r in combined}) == 780
    assert len({r['text_hash'] for r in combined}) == 780
    # Reuse frozen holdout checks from the selection manifest. Exact ID/text matches
    # above guarantee final2 has not introduced new text; this is not near-duplicate QA.
    distribution = {a: dict(Counter(r['semantic_labels'][a] for r in combined)) for a in ASPECTS}
    report = {
        'batch2_records': 500, 'valid_complete_records': 500,
        'original_reviewed_true': sum(r.get('reviewed') is True for r in rows),
        'original_status_counts': dict(Counter(r.get('status') for r in rows)),
        'uncertain_cells': sum(v == 'uncertain' for r in rows for v in r['labels'].values()),
        'rows_changed_from_ai_draft': len(changed_rows), 'cells_changed_from_ai_draft': changed_cells,
        'changed_rows': changed_rows, 'quarantined_pending_content_review': len(quarantine),
        'batch2_development_candidates': len(normalized), 'combined_development_candidates': len(combined),
        'combined_label_distribution': distribution,
        'remaining_to_nominal_5000': 5000 - len(combined),
        'training_started': False, 'independent_test_ready': False,
        'limits': ['No independent second annotator or final gold status.',
                   'All existing pool products were touched during pilot development.',
                   'Current triage does not guarantee the other 492 rows are clean.',
                   'No full near-duplicate holdout audit in this step.'],
    }
    manifest = {
        'source_path': str(SOURCE), 'source_sha256': sha(SOURCE),
        'user_completion_statement': 'xong rồi giờ sao',
        'interpretation': 'User reports review complete; original reviewed flags and label provenance preserved.',
        'inputs_sha256': {str(p.relative_to(ROOT)): sha(p) for p in [
            OUT / 'batch2_annotation_500.json', OUT / 'ai_draft_batch2_500.json',
            OUT / 'batch2_selection_provenance.jsonl', OUT / 'pilot_development_288.jsonl',
            OUT / 'taxonomy_v2.json']},
        'labels_modified_by_this_script': False, 'training_started': False,
    }
    DEST.mkdir(exist_ok=False)
    (DEST / 'final2_original.json').write_bytes(SOURCE.read_bytes())
    write(DEST / 'manifest.json', manifest)
    write(DEST / 'report.json', report)
    write(DEST / 'content_quarantine_8.json', {'records': quarantine})
    write(DEST / 'taxonomy_v2.json', taxonomy)
    for name, values in [('batch2_development_492.jsonl', normalized), ('combined_development_780.jsonl', combined)]:
        (DEST / name).write_text(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in values), encoding='utf-8')
    assert sha(DEST / 'final2_original.json') == manifest['source_sha256'] == sha(SOURCE)
    print(json.dumps({k: report[k] for k in ['batch2_records', 'rows_changed_from_ai_draft', 'cells_changed_from_ai_draft', 'uncertain_cells', 'batch2_development_candidates', 'combined_development_candidates']}, ensure_ascii=False))


if __name__ == '__main__':
    main()
