"""Measure raw tokenizer lengths without truncation; never read heldout test."""
from collections import defaultdict
import numpy as np


def audit_lengths(parts, tokenizer, candidates=(256, 384, 512), batch_size=256, progress=None):
    if not parts or set(parts) - {'train', 'validation'}:
        raise ValueError('Length selection may use train/validation only.')
    if batch_size < 1 or not candidates or any(n < 1 for n in candidates):
        raise ValueError('Positive batch size and candidate lengths required.')
    groups = defaultdict(list)
    for split, rows in parts.items():
        if not rows:
            raise ValueError(f'Empty {split}.')
        for start in range(0, len(rows), batch_size):
            batch = rows[start:start + batch_size]
            encoded = tokenizer([r['text'] for r in batch], add_special_tokens=True,
                                truncation=False, padding=False,
                                return_attention_mask=False, return_token_type_ids=False)
            for row, ids in zip(batch, encoded['input_ids']):
                length = len(ids)
                groups[(split, 'all', 'all')].append(length)
                groups[(split, 'source', row['source'])].append(length)
                groups[(split, 'industry', row['industry'])].append(length)
            if progress:
                progress(split, min(start + batch_size, len(rows)), len(rows))
    report = []
    for (split, kind, name), lengths in sorted(groups.items()):
        values = np.asarray(lengths)
        item = dict(split=split, group_type=kind, group=name, reviews=len(values),
                    max_tokens=int(values.max()))
        item.update({f'p{p}': float(np.percentile(values, p)) for p in (50, 90, 95, 99)})
        for limit in candidates:
            item[f'truncated_count_{limit}'] = int((values > limit).sum())
            item[f'truncated_pct_{limit}'] = float((values > limit).mean() * 100)
        report.append(item)
    return report


def recommend_length(report, candidates=(256, 384, 512), max_truncated_pct=1.0):
    """Smallest candidate meeting budget for EVERY split/source, not just pooled data."""
    groups = [r for r in report if r['group_type'] == 'source']
    if not groups or not 0 <= max_truncated_pct <= 100:
        raise ValueError('Source groups and a percentage in [0, 100] required.')
    candidates = sorted(set(candidates))
    for limit in candidates:
        if all(r[f'truncated_pct_{limit}'] <= max_truncated_pct for r in groups):
            return limit, True
    return candidates[-1], False
