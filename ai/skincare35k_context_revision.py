"""Versioned draft-only revision. No training, held-out reads or auto-acceptance."""
import argparse
from collections import Counter
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import re
import unicodedata

from ai.skincare_teacher_draft import ASPECTS, merge_draft

VERSION = 'skincare35k-context-v3'


def fold(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text.casefold().replace('đ', 'd'))
                   if not unicodedata.combining(c))


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def revise(row):
    """Only propose changes supported by explicit scoped phrases; preserve uncertainty."""
    if any(row.get(k) for k in ('reviewed', 'gold', 'eligible_for_training')):
        raise ValueError('Refuse to revise accepted or reviewed records')
    r = deepcopy(row)
    # A teacher record carries original weak labels separately.
    r['labels'] = deepcopy(row.get('weak_rule_labels', row['labels']))
    before = deepcopy(r['labels'])
    text = fold(r['content'])
    flags = list(r.get('content_qc_flags', []))
    # Require multiple SMS-specific cues. Product discounts and ordinary shop
    # messages must not be rejected for merely mentioning a phone or "gói".
    sms = [bool(re.search(p, text)) for p in (
        r'\b(?:gia han goi|huy gia han|chu ky goi|goi cuoc)\b',
        r'\bsoan\s+[a-z0-9]+\s+gui\s+\d{3,5}\b',
        r'\b(?:yeu cau cua quy khach|lh 198|tong dai 19\d)\b')]
    if sum(sms) >= 2:
        flags.append('copied_telecom_sms')
    if re.search(r'\bcau\s+\d+\s*:', text) and re.search(
            r'\b(?:tat ca dap an|dich vu cong|quan ly nha nuoc)\b', text):
        flags.append('copied_exam_text')
    if re.search(r'\b(?:phi thue lap dat|treo len tuong)\b', text) and re.search(
            r'\b(?:den nay|lap trong nha tam)\b', text):
        flags.append('copied_other_product_review')
    r['content_qc_flags'] = sorted(set(flags))
    findings = []
    # Deliberately narrow effectiveness rules. A product-purpose header alone
    # is not an observed result. Never infer suitability/reaction from this.
    negative = []
    for pattern in (
        r'\b(?:khong|ko|k|chua|chang|cha)\s+(?:(?:thay|co)\s+){0,2}(?:hieu qua|tac dung|cai thien)\b',
        r'\b(?:trang|sang|mo tham|mo nam|lam sang|mo tham nam)\s*:?\s*(?:khong|ko|k|chua)(?:\s+(?:thay|co))?\s*(?:trang|sang|mo|hieu qua)\b',
    ):
        negative.extend(m.group() for m in re.finditer(pattern, text)
                        if not re.match(r'\s+phu\b', text[m.end():]))
    # Preserve Vietnamese accents: folded "kém" also means "kem" (cream).
    negative.extend(m.group() for m in re.finditer(
        r'\b(?:chống nắng|kiềm dầu|cấp ẩm|dưỡng ẩm)\s+(?:rất\s+)?kém\b', r['content'].casefold()))
    # Contrasting actual improvements mean mixed evidence; abstain rather than
    # impose negative on a review with both hydration and whitening outcomes.
    positive_pattern = (
        r'\b(?:thay\s+(?:da\s+)?(?:sang|min|mem)\s+hon|co\s+cai thien|'
        r'(?:kiem dau|cap am|duong am)\s*(?::|thi)?\s*(?:rat\s+)?(?:tot|on)|'
        r'(?:da\s+)?(?:giam mun|giam tham|mo tham)\s+(?:ro|nhieu|hon)|'
        r'co hieu qua|cap am cuc tot|giu am tot|mem min hon|mem nhu|'
        r'cai thien ro|kiem dau dinh|giup da cang bong)\b')
    positive = [m.group() for m in re.finditer(positive_pattern, text)
                if not re.search(r'\b(?:khong|ko|k|chua|chang|cha)(?:\s+\w+){0,2}\s*$',
                                 text[max(0, m.start()-25):m.start()])]
    if negative:
        updates = list(re.finditer(r'\bsau\s+(?:[2-9]|\d{2,})\s+tuan\b', text))
        context = text[updates[-1].start():] if updates else text
        long_use = re.search(r'\b(?:[2-9]|\d{2,}|may|m[a-z]*y)\s+tuan\b|'
                             r'\b(?:het chai|het hu|het lo|may lo|hop thu 3|gan thang)\b', text)
        pending_context = re.search(r'\b(?:chua su dung|chua dung|chua xai|chua biet|'
                                    r'chua su dung dai ngay|chua dung lau|chac phai|se theo doi|'
                                    r'de xem|dung them|sai them|chua khang dinh|khong the noi)\b', context)
        referent = re.search(r'\b(?:cho toi khi|loai khac|ban khac|con serum|ban cu|'
                            r'nghe noi|nghe bao|so rang|so la)\b', text)
        only_not_yet = all(n.startswith('chua') or 'chua' in n for n in negative)
        ambiguous = bool(positive or pending_context or referent or (only_not_yet and not long_use))
        r['labels']['skincare_effectiveness'] = 'uncertain' if ambiguous else 'negative'
        findings.append({'aspect': 'skincare_effectiveness',
                         'reason': 'context_requires_review' if ambiguous else 'explicit_negated_outcome',
                         'negative_evidence': negative, 'positive_evidence': positive})
    # Expectation/future and product-copy language can be mistaken for positive
    # effect. Only remove an unsupported positive suggestion, never infer absence.
    pending = re.search(r'\bchua (?:dung|su dung|xai)\b', text)
    actual = re.search(r'\b(?:sau\s+\d+\s*(?:ngay|tuan|thang)|da dung|dung duoc\s+\d+|'
                       r'da xai|minh dung|thay da|dung thay)\b', text)
    if not negative and pending and not actual and r['labels']['skincare_effectiveness'] == 'positive':
        r['labels']['skincare_effectiveness'] = 'uncertain'
        findings.append({'aspect': 'skincare_effectiveness', 'reason': 'expectation_is_not_observed_effect',
                         'evidence': pending.group()})
    if flags:
        r['labels'] = {a: 'uncertain' for a in ASPECTS}
    changes = {a: {'before': before[a], 'after': r['labels'][a]}
               for a in ASPECTS if before[a] != r['labels'][a]}
    r.update(revision_version=VERSION, revision_findings=findings, revision_changes=changes,
             requires_review=True, reviewed=False, gold=False, eligible_for_training=False,
             label_origin='context_rule_proposal_not_human_gold',
             status='context_revision_requires_review',
             content_disposition='quarantine_pending_review' if flags else 'candidate_requires_review')
    return r


def remerge_teacher(row):
    r = revise(row)
    merged = merge_draft(r, {a: row['teacher_suggestions'][a]['probabilities'] for a in ASPECTS})
    for k in ('teacher_input_token_length', 'teacher_input_truncated'):
        if k in row:
            merged[k] = row[k]
    if row.get('teacher_input_truncated'):
        merged['labels'] = {a: 'uncertain' for a in ASPECTS}
        merged['review_reasons'].append('teacher_only_saw_truncated_prefix')
    return merged


def write_pass(rows, output, source_contract, teacher=False):
    output = Path(output)
    if output.exists():
        raise FileExistsError('Preserve previous pass; use a new output directory')
    revised = [(remerge_teacher(r) if teacher else revise(r)) for r in rows]
    if len({r['pilot_id'] for r in revised}) != len(revised):
        raise ValueError('Duplicate candidate IDs')
    output.mkdir(parents=True)
    counts = Counter()
    for r in revised:
        counts.update(f['reason'] for f in r['revision_findings'])
    def jsonl(name, items):
        with (output/name).open('w', encoding='utf-8') as f:
            for item in items:
                f.write(json.dumps(item, ensure_ascii=False)+'\n')
    jsonl('revised_drafts.jsonl', revised)
    jsonl('quarantine_candidates.jsonl', [r for r in revised if r['content_qc_flags']])
    jsonl('changed_rows.jsonl', [r for r in revised if r['revision_changes']])
    for n, start in enumerate(range(0, len(revised), 500), 1):
        (output/f'draft_batch_{n:02d}.json').write_text(json.dumps({
            'schema_version': 1, 'dataset_id': f'{VERSION}-{n:02d}',
            'taxonomy': 'skincare-v1', 'records': revised[start:start+500]}, ensure_ascii=False), encoding='utf-8')
    summary = {'revision': VERSION, 'rows': len(revised), 'teacher_reused': teacher,
               'changed_weak_label_rows': sum(bool(r['revision_changes']) for r in revised),
               'quarantine_pending_review_rows': sum(bool(r['content_qc_flags']) for r in revised),
               'reasons': dict(counts), 'accepted_new_train_rows': 0, 'training_started': False,
               'all_rows_require_review': True, 'source_contract': source_contract,
               'distribution': {a: dict(Counter(r['labels'][a] for r in revised)) for a in ASPECTS}}
    (output/'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    return summary


def revise_saved_pass(source, candidates, output):
    """Re-use checksummed teacher chunks; never load a model or infer again."""
    source, candidates = Path(source), Path(candidates)
    drafts = [json.loads(x) for x in candidates.read_text(encoding='utf-8').splitlines()]
    prov = json.loads((source/'provenance.json').read_text(encoding='utf-8'))
    if hashlib.sha256(json.dumps(prov['contract'], sort_keys=True).encode()).hexdigest() != prov['signature']:
        raise ValueError('Invalid teacher provenance signature')
    if prov['contract']['input_sha256'] != digest(candidates):
        raise ValueError('Teacher source input differs from candidates')
    rows = []
    for chunk in sorted(source.glob('chunk_*.json')):
        d = json.loads(chunk.read_text(encoding='utf-8'))
        if d['signature'] != prov['signature']:
            raise ValueError('Chunk provenance mismatch')
        checksum = hashlib.sha256(json.dumps(d['records'], ensure_ascii=False, sort_keys=True).encode()).hexdigest()
        if checksum != d['records_sha256']:
            raise ValueError('Modified teacher chunk')
        rows.extend(d['records'])
    if [(r['pilot_id'], r['text_hash'], r['content']) for r in rows] != [
            (r['pilot_id'], r['text_hash'], r['content']) for r in drafts]:
        raise ValueError('Missing or reordered teacher records')
    return write_pass(rows, output, {'teacher_provenance_sha256': digest(source/'provenance.json'),
                                   'candidate_sha256': digest(candidates)}, teacher=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    rows = [json.loads(x) for x in args.input.read_text(encoding='utf-8').splitlines()]
    print(json.dumps(write_pass(rows, args.output, {'input_sha256': digest(args.input)}), ensure_ascii=False, indent=2))
