"""Verify candidate reservation artifacts without generating labels or training."""
import csv
import json
from collections import Counter

from ai.prepare_skincare_evaluation import OUT, RAW, STAGE, ROOT, GROUPS, PrefixNearIndex, jsonlines, dump
from ai.prepare_skincare_pilot import tokens
from ai.audit_skincare import fingerprint
from ai.prepare_skincare_v2_stage import sha


def main():
    manifest = json.loads((OUT/'manifest.json').read_text(encoding='utf-8'))
    for relative, digest in manifest['inputs_sha256'].items():
        assert sha(ROOT/relative) == digest, relative
    selected = list(jsonlines(OUT/'selection_provenance.jsonl'))
    byid = {r['pilot_id']: r for r in selected}
    assert len(byid) == len(selected) == 1500
    assert len({r['text_hash'] for r in selected}) == 1500
    counts = Counter((r['public_original_split'], r['group']) for r in selected)
    assert all(counts[(s, g)] == 250 for s in ['validation', 'test'] for g in GROUPS)
    for split in ['validation', 'test']:
        public = json.loads((OUT/f'{split}_annotation_750.json').read_text(encoding='utf-8'))
        assert len(public['records']) == 750
        for row in public['records']:
            p = byid[row['pilot_id']]
            assert p['public_original_split'] == split
            assert all(row[k] == p[k] for k in ['content', 'text_hash', 'group', 'product_name'])
            assert fingerprint(row['content']).hex() == row['text_hash']
            assert row['labels'] == {} and row['reviewed'] is False
            assert not {'sampling_rating', 'rating_star', 'original_labels', 'label', 'selection_hints'} & row.keys()
    index = PrefixNearIndex(selected)
    for i, words in enumerate(index.sets):
        assert index.find(words) == [i], 'Near duplicate in selected evaluation candidates'
    development = json.loads((ROOT/'data/processed/skincare_pilot_v1/pilot_300.json').read_text(encoding='utf-8'))
    development += list(jsonlines(STAGE/'batch2_selection_provenance.jsonl'))
    for row in development:
        assert not index.find(tokens(row['content']))
    exclusions = {r['text_hash'] for r in jsonlines(OUT/'training_exclusions.jsonl')}
    assert {r['text_hash'] for r in selected}.issubset(exclusions)
    # Verify raw row identities, including review/item IDs, against the unchanged CSV.
    wanted = {r['raw_row']: r for r in selected}
    verified = 0
    csv.field_size_limit(10_000_000)
    with RAW.open(encoding='utf-8-sig', newline='') as stream:
        for line, row in enumerate(csv.DictReader(stream), 2):
            if line not in wanted:
                continue
            p = wanted[line]
            assert row['comment'] == p['content'] and row['product_name'] == p['product_name']
            assert row['item_id'] == p['item_id'] and row['review_id'] == p['review_id']
            verified += 1
    assert verified == 1500
    result = {'records_verified': verified, 'input_hashes_verified': len(manifest['inputs_sha256']),
              'labels_all_blank': True, 'selected_exact_and_token_near_duplicates': 0,
              'near_overlap_with_800_development_rows': 0, 'source_row_identities_verified': True,
              'all_selected_reserved_against_future_training': True, 'no_training': True}
    dump(OUT/'verification.json', result)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    main()
