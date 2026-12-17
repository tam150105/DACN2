"""Rule-assisted annotation of every candidate/cell, with explicit provenance.

Only the audit IDs in direct_decisions.json were read directly by the assistant.
Processing all rows does not mean manual/human verification of all rows.
"""
from collections import Counter
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import random
import re

from ai.skincare_teacher_draft import ASPECTS, CLASSES
from ai.skincare35k_context_revision import revise, digest
from ai.review_skincare_full_pass_r15 import decision, content_hold, fold, SCOPES

VERSION = 'skincare35k-full-proposals-v2'

# Directly read from the original full texts (not inferred from keywords).
CONTENT_DECISIONS = {
    'SKIN-35K-00241': ('exclude', 'Copied telecom renewal/cancellation SMS, not product experience.'),
    'SKIN-35K-00509': ('exclude', 'Copied telecom D7/MAX70 data-package SMS.'),
    'SKIN-35K-02692': ('exclude', 'English translation homework, not a skincare review.'),
    'SKIN-35K-04239': ('keep', 'Actual shipping delay, wrong skincare gift and dry-skin suitability complaint; lexical QC flag is a false positive.'),
    'SKIN-35K-04904': ('exclude', 'Toothbrush review, outside moisturizer/serum/sunscreen scope.'),
    'SKIN-35K-05728': ('exclude', 'Copied history text about Minh Mang administrative reforms.'),
    'SKIN-35K-08506': ('exclude', 'Copied mooncake advertisement dominates generic skincare form fields.'),
    'SKIN-35K-09255': ('exclude', 'Copied pregnancy/HPV vaccination advice contaminates skincare review.'),
    'SKIN-35K-10967': ('exclude', 'Copied lamp installation review mixed with generic sunscreen fields.'),
    'SKIN-35K-11082': ('exclude', 'Public-administration AI multiple-choice question mixed into generic review fields.'),
    'SKIN-35K-12535': ('exclude', 'Copied public-official assessment-system title.'),
    'SKIN-35K-14135': ('exclude', 'Copied landscape prose about rice fields.'),
    'SKIN-35K-14555': ('exclude', 'Copied vaccination-center advertisement.'),
    'SKIN-35K-04048': ('exclude', 'Internal uniform inventory/responsibility message, not a skincare review.'),
    'SKIN-35K-10172': ('pending', 'Generic praise followed by substantial gibberish; cannot establish usable review context.'),
    'SKIN-35K-06214': ('pending', 'Generic product form values followed by incoherent copied text; requires content review.'),
}


def safe_decision(row, aspect):
    text = row['content']
    # Remove accent-folding homographs before the legacy engine folds text.
    cleaned = re.sub(r'\bkem\b', 'cream', text, flags=re.I)
    cleaned = re.sub(r'\bhơi\b', 'khá', cleaned, flags=re.I)
    cleaned = re.sub(r'\bhương thơm\s*:', 'mùi hương:', cleaned, flags=re.I)
    label, reason, quotes = decision({**row, 'content': cleaned}, aspect)
    normalized = fold(cleaned)
    if reason == 'aspect_cue_without_safe_polarity_or_reference':
        scope = SCOPES[aspect]
        scoped_text = normalized
        if aspect == 'price':
            scoped_text = re.sub(r'\b(?:danh gia|gia dinh|tieng)\b', ' ', scoped_text)
        if aspect == 'smell':
            scope = r'mui|huong|thom|hoi|hac|fragrance'
        if aspect == 'skin_suitability':
            scoped_text = re.sub(r'\b(?:hon hop|ket hop|truong hop|hop ly|hop li)\b', ' ', scoped_text)
        if not re.search(r'\b(?:'+scope+r')\b', scoped_text):
            return 'not_mentioned', 'word_bounded_scope_absence_weak_proposal', []
    if aspect == 'skin_reaction' and reason == 'tolerance_claim_and_adverse_cue_coexist':
        remainder = normalized
        for q in quotes:
            if q['label'] == 'positive':
                remainder = remainder.replace(q['quote'], ' ')
        if not re.search(r'\b(?:bi|gay|de)\s+(?:kich ung|cham chich|len mun|noi mun)\b', remainder):
            return 'positive', 'explicit_tolerance_without_unnegated_adverse_cue', quotes
    return label, reason, quotes


def annotate(row):
    if any(row.get(k) for k in ('reviewed', 'gold', 'eligible_for_training')):
        raise ValueError('Only unaccepted candidates may enter this pass')
    r = revise(row)
    weak = row.get('weak_rule_labels', row['labels'])
    r['original_weak_labels'] = deepcopy(weak)
    content = CONTENT_DECISIONS.get(r['pilot_id'])
    disposition = 'exclude_from_training' if content and content[0] == 'exclude' else 'candidate'
    qc = list(r['content_qc_flags'])
    if content and content[0] == 'keep':
        r['content_qc_overridden'] = qc
        qc = []
    if content and content[0] == 'pending':
        disposition = 'content_review_pending'
    hold = content_hold(row)
    if hold and not (content and content[0] == 'keep'):
        qc.append(hold)
    if qc and disposition == 'candidate':
        disposition = 'content_review_pending'
    r['content_qc_flags'] = qc
    s = fold(row['content'])
    if re.search(r'\bcau\s+\d+\s*:.*\b(?:dap an|lua chon)\b|'
                 r'\b(?:bitcoin|free upsize|banh trung thu|co mat vien)\b', s):
        if disposition == 'candidate':
            disposition = 'content_review_pending'
            r['content_qc_flags'].append('unrelated_copy_context')
    events = []
    revision = {f['aspect']: f for f in r['revision_findings']}
    labels = {}
    for a in ASPECTS:
        if disposition != 'candidate':
            value, reason, quotes = 'uncertain', 'content_excluded_or_pending', []
        else:
            proposed, why, quotes = safe_decision(row, a)
            value, reason = proposed, why
            # The contextual engine may abstain even when old broad rules agreed.
            # A mixed/temporal/referent warning is never filled by an old label.
            if a in revision:
                change = revision[a]
                if change['reason'] == 'context_requires_review':
                    value, reason = 'uncertain', 'context_revision_requires_review'
                elif change['reason'] == 'explicit_negated_outcome':
                    value, reason = r['labels'][a], 'explicit_context_negation_proposal'
                    quotes = [{'quote': q, 'label': value} for q in change['negative_evidence']]
            if value == 'not_mentioned' and weak[a] != 'not_mentioned':
                value, reason = 'uncertain', 'absence_conflicts_with_previous_scope'
        labels[a] = value
        events.append({'pilot_id': row['pilot_id'], 'text_hash': row['text_hash'], 'aspect': a,
                       'previous_weak': weak[a], 'proposed': value, 'reason': reason,
                       'evidence': quotes[:8], 'method': 'assistant_authored_context_rules_not_manual_review'})
    r.update(labels=labels, annotation_ledger=events, content_disposition=disposition,
             content_direct_decision={'action': content[0], 'note': content[1]} if content else None,
             inspection_codes={a: CLASSES.index(v) if v != 'uncertain' else -100 for a, v in labels.items()},
             review_method='automatic_context_rules_plus_separately_logged_assistant_audit',
             direct_semantic_review=False, reviewed=False, gold=False, eligible_for_training=False,
             requires_review=True, status='full_rule_pass_draft_not_training_accepted',
             label_origin='assistant_authored_rule_proposals', annotation_version=VERSION)
    return r


def write_rows(path, rows):
    with Path(path).open('w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False)+'\n')


def run(source, output):
    source, output = Path(source), Path(output)
    if output.exists():
        raise FileExistsError('Never overwrite a published pass')
    rows = [json.loads(x) for x in source.read_text(encoding='utf-8').splitlines()]
    assert len(rows) == 15216 and len({r['pilot_id'] for r in rows}) == 15216
    result = []
    for i, row in enumerate(rows, 1):
        result.append(annotate(row))
        if i % 1000 == 0:
            print('Processed', i, '/', len(rows), flush=True)
    output.mkdir(parents=True)
    write_rows(output/'annotated_candidates.jsonl', result)
    write_rows(output/'cell_ledger.jsonl', (e for r in result for e in r['annotation_ledger']))
    write_rows(output/'content_excluded.jsonl', (r for r in result if r['content_disposition']=='exclude_from_training'))
    write_rows(output/'content_pending.jsonl', (r for r in result if r['content_disposition']=='content_review_pending'))
    active = [r for r in result if r['content_disposition']=='candidate']
    write_rows(output/'unresolved_queue.jsonl', (r for r in active if 'uncertain' in r['labels'].values()))
    ids = random.Random(350027).sample(range(len(active)), 120)
    # Audit includes unselected known cells; do not audit only abstentions.
    write_rows(output/'random_audit_120.jsonl', [active[i] for i in ids])
    for n, start in enumerate(range(0, len(result), 500), 1):
        (output/f'draft_batch_{n:02d}.json').write_text(json.dumps({
            'schema_version':1, 'dataset_id':f'{VERSION}-{n:02d}', 'taxonomy':'skincare-v1',
            'records':result[start:start+500]}, ensure_ascii=False), encoding='utf-8')
    report = {'revision': VERSION, 'processed_rows':len(result), 'processed_cells':len(result)*len(ASPECTS),
              'unprocessed_rows':0, 'content_disposition':dict(Counter(r['content_disposition'] for r in result)),
              'proposed_known_cells_active':sum(v!='uncertain' for r in active for v in r['labels'].values()),
              'remaining_masked_cells_active':sum(v=='uncertain' for r in active for v in r['labels'].values()),
              'fully_proposed_rows_active':sum('uncertain' not in r['labels'].values() for r in active),
              'source_sha256':digest(source), 'script_sha256':digest(Path(__file__)),
              'training_started':False, 'accepted_new_train_rows':0, 'snapshot_frozen':False,
              'manual_annotation_of_all_rows':False, 'independent_human_gold':False,
              'distribution_active':{a:dict(Counter(r['labels'][a] for r in active)) for a in ASPECTS}}
    (output/'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    return report


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(run(args.input, args.output), ensure_ascii=False, indent=2))
