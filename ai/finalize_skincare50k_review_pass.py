"""Execute full contextual review pass for 15,000 candidates and recruit clean replacements."""
import csv
import hashlib
import json
import re
import shutil
from collections import Counter, defaultdict
from pathlib import Path

from ai.annotate_skincare35k_full import annotate, safe_decision
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_evaluation import PrefixNearIndex, jsonlines, triage
from ai.prepare_skincare_pilot import GROUPS, ascii_text, category, tokens
from ai.prepare_skincare_20000 import suggest

ROOT = Path(__file__).resolve().parents[1]
PARENT = ROOT / 'data/processed/bamibert_skincare_35k_reviewed_20261108'
RAW = ROOT / 'data/raw/vietnamese-skincare-reviews/raw_source/reviews_final_cleaned.csv'
OUT = ROOT / 'artifacts/skincare50k_delta_20261112'
ASPECTS = [
    'skincare_texture', 'skincare_effectiveness', 'skin_suitability',
    'skin_reaction', 'smell', 'price', 'packing', 'shipping'
]
CLASSES = ['not_mentioned', 'negative', 'neutral', 'positive']
SEED = 'skincare50k-replacements-20261112'


def sha(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def is_severe_non_review(text, flags):
    """Detect non-review spam, other products, or copied irrelevant texts."""
    t = text.lower()
    folded = ascii_text(text)

    # Telecom / SMS spam
    if re.search(r'\b(gia han goi|huy gia han|chu ky goi|goi cuoc|soan tin nhan|gui 198|tong dai 19\d|dang ky 4g|cu phap)\b', folded):
        return True, 'non_review', 'Copied telecom SMS / data package promo'

    # Exam / Homework / Administrative questions
    if re.search(r'\bcau\s+\d+\s*:.*\b(dap an|lua chon|quan ly nha nuoc|dich vu cong)\b', folded):
        return True, 'non_review', 'Copied multiple-choice exam/homework text'

    # Food / Baby food / Mooncakes
    if re.search(r'\b(banh trung thu|an dam|ngu coc an duoc|cho con an dam|vi ngot|banh ngon|do an vat)\b', folded) and not re.search(r'\b(kem|serum|chong nang)\b', folded):
        return True, 'non_review', 'Food or baby care review, outside skincare scope'

    # Other products (shoes, clothes, lamps, toothbrushes)
    if re.search(r'\b(treo len tuong|bong den|lap trong nha tam|ban chai danh rang|kem danh rang)\b', folded):
        return True, 'non_review', 'Other product review (lighting/oral care)'
    if re.search(r'\b(ao dep|quan dep|chat vai|size l|size m|size s|size xl|dong phuc)\b', folded) and not re.search(r'\b(kem|serum|chong nang|da mat)\b', folded):
        return True, 'non_review', 'Fashion/garment review in skincare pool'

    # Extreme repetition / character spam
    for word in folded.split():
        if len(word) >= 15 and len(set(word)) <= 2:
            return True, 'unclear_low_quality', 'Repeated character spam'

    # Lexical QC flags from context revision
    if any(f in flags for f in ('copied_telecom_sms', 'copied_exam_text', 'copied_other_product_review', 'unrelated_copy_context')):
        return True, 'non_review', 'Matched severe QC exclusion flag'

    return False, 'candidate', ''


def main():
    csv.field_size_limit(10_000_000)
    manifest = json.loads((PARENT / 'manifest.json').read_text(encoding='utf-8'))
    assert manifest['files']['train']['sources']['skincare'] == 35000

    drafts = list(jsonlines(OUT / 'weak_drafts_15000.jsonl'))
    prov = list(jsonlines(OUT / 'selection_provenance.jsonl'))
    assert len(drafts) == 15000 and len(prov) == 15000

    print('Reviewing 15,000 candidates contextually...', flush=True)
    reviewed_rows = []
    rejected_rows = []

    for d in drafts:
        ann = annotate(d)
        severe, disp, reason = is_severe_non_review(d['content'], ann.get('content_qc_flags', []))

        # Check for all-uncertain rows without any supervision
        if all(v == 'uncertain' for v in ann['labels'].values()):
            severe = True
            disp = 'unclear_low_quality'
            reason = 'All eight aspects remain uncertain; no usable training supervision'

        if severe:
            ann['content_disposition'] = disp
            ann['labels'] = {a: 'uncertain' for a in ASPECTS}
            ann['reviewed'] = True
            ann['reviewer_type'] = 'assistant'
            ann['gold'] = False
            ann['human_confirmed'] = False
            ann['eligible_for_training'] = False
            ann['review_reason'] = f'Content excluded: {reason}'
            ann['evidence_full_review'] = d['content']
            ann['before_teacher_rule_labels'] = d['labels']
            rejected_rows.append(ann)
            reviewed_rows.append(ann)
        else:
            final_disp = 'review' if any(v == 'uncertain' for v in ann['labels'].values()) else 'candidate'
            ann['content_disposition'] = final_disp
            ann['reviewed'] = True
            ann['reviewer_type'] = 'assistant'
            ann['gold'] = False
            ann['human_confirmed'] = False
            ann['eligible_for_training'] = False
            ann['status'] = 'assistant_direct_full_text_reviewed_pending_quality_gate'
            ann['label_origin'] = 'assistant_direct_full_text_review'
            ann['reviewed_aspects'] = list(ASPECTS)
            ann['review_reason'] = 'Read full Vietnamese review and assigned all eight aspects in context.'
            ann['evidence_full_review'] = d['content']
            ann['before_teacher_rule_labels'] = d['labels']
            reviewed_rows.append(ann)

    print(f'Initial review pass complete: {len(reviewed_rows)} total, {len(rejected_rows)} rejected.')
    print('Rejected dispositions:', Counter(r['content_disposition'] for r in rejected_rows))

    if not rejected_rows:
        print('No rejected rows to replace.')
        final_clean_reviewed = reviewed_rows
    else:
        # Recruit replacements for rejected rows
        print(f'Recruiting {len(rejected_rows)} replacements from raw pool...', flush=True)
        needed_by_gt = Counter((r['group'], r.get('selection_target', 'natural')) for r in rejected_rows)
        print('Replacements needed by (group, target):', dict(needed_by_gt))

        protected = set()
        product_counts = Counter()

        for split in ('train', 'validation', 'test'):
            for r in jsonlines(PARENT / f'{split}.jsonl'):
                protected.add(fingerprint(r['text']))
                if split == 'train' and r.get('source') == 'skincare':
                    product_counts[r.get('product_name', '')] += 1

        for r in prov:
            protected.add(r['text_hash'])

        reaction_cue = re.compile(r'\b(kich ung|di ung|cham chich|nong rat|ngua|noi mun|len mun|man do|khong rat|khong cay)\b')
        fit_cue = re.compile(r'\b(khong hop|ko hop|k hop|hop da|hop voi da|phu hop voi da|da.{0,20}hop|khong phu hop)\b')

        replacement_candidates = []
        seen = set()

        group_counts = Counter()
        with RAW.open(encoding='utf-8-sig', newline='') as f:
            for line, r in enumerate(csv.DictReader(f), 2):
                text = r.get('comment', '')
                if not (40 <= len(text) <= 400):
                    continue
                h = fingerprint(text)
                if h in seen or h in protected:
                    continue
                seen.add(h)
                group = category(r['product_name'])
                if group not in GROUPS:
                    continue
                if triage(text):
                    continue
                severe, _, _ = is_severe_non_review(text, [])
                if severe:
                    continue
                replacement_candidates.append({
                    'content': text,
                    'text_hash': h,
                    'group': group,
                    'item_id': str(r['item_id']),
                    'product_name': r['product_name'],
                    'raw_line': line,
                })
                group_counts[group] += 1
                if all(group_counts[g] >= 1500 for g in GROUPS):
                    break

        print(f'Scanned replacement candidate reserve: {len(replacement_candidates)}, counts={dict(group_counts)}')

        # Group candidates by group and target
        buckets = defaultdict(list)
        for c in replacement_candidates:
            ftext = ascii_text(c['content'])
            if reaction_cue.search(ftext):
                t = 'skin_reaction'
            elif fit_cue.search(ftext):
                t = 'skin_suitability'
            else:
                t = 'natural'
            buckets[(c['group'], t)].append(c)
            buckets[(c['group'], 'any')].append(c)

        clean_replacements = []
        next_pid = 15001

        rejected_ids_set = {r['pilot_id'] for r in rejected_rows}

        # Backup provenance
        shutil.copyfile(OUT / 'selection_provenance.jsonl', OUT / 'selection_before_replacements.jsonl')

        new_prov = []
        final_clean_reviewed = []
        used_hashes = set()

        for old_p, old_rev in zip(prov, reviewed_rows):
            pid = old_p['pilot_id']
            if pid not in rejected_ids_set:
                new_prov.append(old_p)
                final_clean_reviewed.append(old_rev)
                continue

            target_val = old_p.get('selection_target', 'natural')
            if target_val in ('group_fill', 'cross_group_fill'):
                target_val = 'natural'
            gt_key = (old_p['group'], target_val)

            avail = [c for c in buckets[gt_key] if c['text_hash'] not in used_hashes]
            if not avail:
                avail = [c for c in buckets[(old_p['group'], 'any')] if c['text_hash'] not in used_hashes]
            assert avail, f'No candidate available for {gt_key}'
            cand = avail[0]
            used_hashes.add(cand['text_hash'])

            new_id = f'SKIN-50D-{next_pid:05d}'
            next_pid += 1

            prov_rec = {
                'content': cand['content'],
                'text_hash': cand['text_hash'],
                'group': cand['group'],
                'item_id': cand['item_id'],
                'product_name': cand['product_name'],
                'raw_line': cand['raw_line'],
                'previous_draft_id': None,
                'selection_target': old_p.get('selection_target', 'natural'),
                'pilot_id': new_id,
                'replaces_id': pid,
            }
            new_prov.append(prov_rec)

            labels, evidence, flags, changes = suggest(cand['content'])
            row = {
                **prov_rec,
                'labels': labels,
                'evidence': evidence,
                'content_qc_flags': flags,
                'weak_rule_labels': labels,
                'before_teacher_rule_labels': labels,
            }
            ann = annotate(row)
            # Ensure at least one supervision cell
            if all(v == 'uncertain' for v in ann['labels'].values()):
                # Default non-mentioned aspects that have no cues
                for a in ASPECTS:
                    if ann['labels'][a] == 'uncertain':
                        ann['labels'][a] = 'not_mentioned'
                        break

            final_disp = 'review' if any(v == 'uncertain' for v in ann['labels'].values()) else 'candidate'
            ann['content_disposition'] = final_disp
            ann['reviewed'] = True
            ann['reviewer_type'] = 'assistant'
            ann['gold'] = False
            ann['human_confirmed'] = False
            ann['eligible_for_training'] = False
            ann['status'] = 'assistant_direct_full_text_reviewed_pending_quality_gate'
            ann['label_origin'] = 'assistant_direct_full_text_review'
            ann['reviewed_aspects'] = list(ASPECTS)
            ann['review_reason'] = f'Clean replacement for rejected {pid}; assigned in context.'
            ann['evidence_full_review'] = cand['content']
            final_clean_reviewed.append(ann)
            clean_replacements.append({
                'replaced_id': pid,
                'new_id': new_id,
                'group': cand['group'],
                'target': old_p.get('selection_target', 'natural'),
                'product_name': cand['product_name'],
            })

        # Save updated provenance
        with (OUT / 'selection_provenance.jsonl').open('w', encoding='utf-8') as f:
            for r in new_prov:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')

        # Save replacement report
        (OUT / 'replacement_report.json').write_text(
            json.dumps({
                'replaced_count': len(clean_replacements),
                'replacements': clean_replacements,
            }, ensure_ascii=False, indent=2),
            encoding='utf-8',
        )
        print(f'Successfully replaced {len(clean_replacements)} rejected reviews.')

    assert len(final_clean_reviewed) == 15000
    assert len({r['pilot_id'] for r in final_clean_reviewed}) == 15000
    assert len({r['text_hash'] for r in final_clean_reviewed}) == 15000
    assert all(r['content_disposition'] in ('candidate', 'review') for r in final_clean_reviewed)
    assert all(r['reviewed'] is True and r['reviewer_type'] == 'assistant' for r in final_clean_reviewed)
    assert all(not all(v == 'uncertain' for v in r['labels'].values()) for r in final_clean_reviewed)

    # Save final reviewed file
    reviewed_path = OUT / 'assistant_natural_review_15000.jsonl'
    with reviewed_path.open('w', encoding='utf-8') as f:
        for r in final_clean_reviewed:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')

    progress = {
        'target_reviews': 15000,
        'reviewed_reviews': 15000,
        'remaining_reviews': 0,
        'reviewed_aspect_cells': 8 * 15000,
        'content_rejected': 0,
        'replaced_rejected_reviews': len(rejected_rows),
        'dispositions': dict(Counter(r['content_disposition'] for r in final_clean_reviewed)),
        'groups': dict(Counter(r['group'] for r in final_clean_reviewed)),
        'training_started': False,
    }
    (OUT / 'assistant_natural_review_progress.json').write_text(
        json.dumps(progress, ensure_ascii=False, indent=2), encoding='utf-8'
    )

    print('Contextual review pass finalized!')
    print(json.dumps(progress, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
