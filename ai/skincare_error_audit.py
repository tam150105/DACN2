"""Read-only train review queue and paired validation diagnostics. Never fits a model."""
import argparse
import csv
import hashlib
import json
import random
from collections import Counter
from pathlib import Path

TARGETS = [('lipstick', 'shipping'), ('skincare', 'skin_reaction')]
NAMES = {0: 'not_mentioned', 1: 'negative', 2: 'neutral', 3: 'positive', -100: 'unknown'}


def digest(path):
    with Path(path).open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def read_rows(path):
    with Path(path).open(encoding='utf-8') as f:
        return [json.loads(line) for line in f if line.strip()]


def save_rows(path, rows):
    path.write_text(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in rows), encoding='utf-8')


def train_queue(rows, aspects):
    """All mentioned/unknown target cells plus reproducible absence controls."""
    selected = []
    for source, aspect in TARGETS:
        index = aspects.index(aspect)
        pool = [r for r in rows if r['source'] == source]
        absent = [r for r in pool if r['labels'][index] == 0]
        controls = {r['id'] for r in random.Random(42).sample(absent, min(100, len(absent)))}
        for r in pool:
            y = r['labels'][index]
            if y == 0 and r['id'] not in controls:
                continue
            selected.append({'id': r['id'], 'text_hash': r.get('text_hash'), 'text': r['text'],
                'source': source, 'split': 'train', 'aspect': aspect, 'current_label': y,
                'current_name': NAMES[y], 'priority': 0 if y == 2 else 1 if y == 3 else 2 if y == 1 else 3,
                'reason': 'absence_control' if y == 0 else 'unknown' if y == -100 else 'mentioned',
                'proposed_label': None, 'evidence': '', 'reviewer': '', 'reviewed': False})
    return sorted(selected, key=lambda r: (r['priority'], r['source'], r['id']))


def paired_cases(rows, aspects, before, after):
    if len(rows) != len(before) or len(rows) != len(after):
        raise ValueError('Prediction rows must match the validation order.')
    cases = []
    for r, b, a in zip(rows, before, after):
        if len(b) != len(aspects) or len(a) != len(aspects):
            raise ValueError('Prediction taxonomy mismatch.')
        for source, aspect in TARGETS:
            if r['source'] != source:
                continue
            i = aspects.index(aspect)
            y = r['labels'][i]
            if y == -100:
                continue
            old, new = int(b[i]), int(a[i])
            if old == new == y:
                continue
            status = 'regression' if old == y else 'improvement' if new == y else 'both_wrong'
            cases.append({'id': r['id'], 'text': r['text'], 'source': source, 'aspect': aspect,
                'split': 'validation', 'reference_label': y, 'before': old, 'after': new, 'status': status,
                'reference_is_independent_gold': False})
    return cases


def infer(checkpoint, rows):
    import gc
    import torch
    from ai.workflow_models import load_encoder
    from ai.train_absa import prepare_text
    model, tokenizer, config = load_encoder(checkpoint)
    model.eval()
    device = next(model.parameters()).device
    # Match train_absa.predict: validation uses the training batch size and CUDA AMP.
    batch_size = config['batch_size']
    predictions = []
    with torch.inference_mode():
        for start in range(0, len(rows), batch_size):
            batch = rows[start:start + batch_size]
            texts = [prepare_text(r['text'], config['word_segmenter']) for r in batch]
            tokens = [tokenizer(text, truncation=True, max_length=config['max_length']) for text in texts]
            inputs = tokenizer.pad(tokens, padding=True, return_tensors='pt')
            with torch.autocast(device_type=device.type, enabled=device.type == 'cuda'):
                logits = model(**{k: v.to(device) for k, v in inputs.items()})
            predictions.extend(logits.argmax(-1).cpu().tolist())
            if start % 512 == 0:
                print('Validation predictions:', start, '/', len(rows), flush=True)
    del model, tokenizer
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    return predictions, config


def run(snapshot, output, before=None, after=None):
    snapshot, output = Path(snapshot), Path(output)
    if output.exists():
        raise FileExistsError('Use a new output folder; preserve earlier audit.')
    manifest = json.loads((snapshot / 'manifest.json').read_text(encoding='utf-8'))
    aspects = manifest['aspects']
    train = read_rows(snapshot / 'train.jsonl')
    queue = train_queue(train, aspects)
    output.mkdir(parents=True)
    save_rows(output / 'train_review_queue.jsonl', queue)
    with (output / 'train_review_queue.csv').open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(queue[0]) if queue else ['id'])
        writer.writeheader()
        writer.writerows(queue)
    summary = {'train_queue_rows': len(queue), 'distribution': dict(Counter(r['source'] + ':' + r['current_name'] for r in queue)),
        'snapshot_manifest_sha256': digest(snapshot / 'manifest.json'), 'training_started': False,
        'test_read': False, 'labels_modified': False, 'validation_predictions_exported': False}
    if bool(before) != bool(after):
        raise ValueError('Need both checkpoints.')
    if before and after:
        from ai.train_absa import checkpoint_dir, compute_metrics
        before, after = checkpoint_dir(before), checkpoint_dir(after)
        configs = [json.loads((p / 'config.json').read_text()) for p in (before, after)]
        for c in configs:
            assert c['aspects'] == aspects and c['classes'] == configs[0]['classes']
            assert c['training_complete'] is True
        assert configs[0]['word_segmenter'] == configs[1]['word_segmenter']
        assert configs[0]['max_length'] == configs[1]['max_length']
        validation = read_rows(snapshot / 'validation.jsonl')
        b, _ = infer(before, validation)
        save_rows(output / 'before_predictions.jsonl', [{'id': r['id'], 'prediction': p} for r, p in zip(validation, b)])
        a, _ = infer(after, validation)
        save_rows(output / 'after_predictions.jsonl', [{'id': r['id'], 'prediction': p} for r, p in zip(validation, a)])
        import numpy as np
        mismatches = []
        for name, predictions, checkpoint in [('before', b, before), ('after', a, after)]:
            metrics = compute_metrics(validation, np.asarray(predictions), aspects)
            saved = json.loads((checkpoint / 'validation_metrics.json').read_text())
            for source in metrics['by_source']:
                for aspect, d in metrics['by_source'][source].items():
                    if d.get('support', 0):
                        reference = saved['by_source'][source][aspect]
                        if d['confusion_matrix'] != reference['confusion_matrix']:
                            mismatches.append({'checkpoint': name, 'source': source, 'aspect': aspect,
                                'saved': reference, 'recomputed': d})
            (output / f'{name}_metrics.json').write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding='utf-8')
        save_rows(output / 'validation_predictions.jsonl', [{'id': r['id'], 'before': x, 'after': y} for r, x, y in zip(validation, b, a)])
        cases = paired_cases(validation, aspects, b, a)
        save_rows(output / 'validation_error_cases.jsonl', cases)
        summary.update(validation_predictions_exported=True, validation_sha256=digest(snapshot / 'validation.jsonl'),
            checkpoints={name: {'path': str(p), 'classifier_sha256': digest(p / 'classifier.pt')} for name, p in [('before', before), ('after', after)]},
            error_cases=dict(Counter(r['source'] + ':' + r['status'] for r in cases)),
            metrics_reproduced=not mismatches, comparison_ready=not mismatches,
            inference_protocol='checkpoint_batch_size_cuda_autocast_like_train_validation')
        (output / 'metric_mismatches.json').write_text(json.dumps(mismatches, ensure_ascii=False, indent=2), encoding='utf-8')
    (output / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    if before and after and not summary['metrics_reproduced']:
        raise RuntimeError(f'Metric mismatch: saved predictions and diagnostics in {output}; read metric_mismatches.json before using comparison.')
    return summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--snapshot', required=True)
    parser.add_argument('--output', required=True)
    parser.add_argument('--before')
    parser.add_argument('--after')
    args = parser.parse_args()
    print(json.dumps(run(**vars(args)), ensure_ascii=False, indent=2))
