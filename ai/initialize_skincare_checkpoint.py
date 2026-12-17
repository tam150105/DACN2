"""Offline 13→17-head migration and old-logit equivalence check; no optimizer steps."""
import argparse
import copy
import json
import shutil
from pathlib import Path

import torch
from torch import nn

from ai.train_absa import checkpoint_dir, transfer_classifier, validate_aspects, atomic_json
from ai.workflow_models import load_encoder
from ai.prepare_skincare_v2_stage import sha


def initialize(source, output, taxonomy, examples):
    source, output = Path(source).resolve(), Path(output).resolve()
    if output.exists():
        raise FileExistsError('Use a new initialization directory.')
    if output.is_relative_to(source) or source.is_relative_to(output):
        raise ValueError('Initialization must be separate from baseline.')
    selected = checkpoint_dir(source)
    target = validate_aspects(json.loads(Path(taxonomy).read_text(encoding='utf-8'))['aspects'])
    paths = [p for p in selected.rglob('*') if p.is_file()]
    before = {str(p.relative_to(selected)): sha(p) for p in paths}
    torch.manual_seed(42)
    torch.set_num_threads(4)
    model, tokenizer, original_config = load_encoder(source)
    device = next(model.parameters()).device
    model.eval()
    old_aspects = list(model.aspects)
    old_state = copy.deepcopy(model.classifier.state_dict())
    rows = [json.loads(line) for line in Path(examples).read_text(encoding='utf-8').splitlines() if line.strip()][:8]
    texts = [r['text'] for r in rows]
    if not texts:
        raise ValueError('Equivalence check needs real example texts.')
    inputs = tokenizer(texts, padding=True, truncation=True, max_length=original_config['max_length'], return_tensors='pt')
    inputs = {k: v.to(device) for k, v in inputs.items()}
    with torch.inference_mode():
        old_logits = model(**inputs).cpu()
    model.aspects = target
    model.classifier = nn.Linear(model.encoder.config.hidden_size, len(target)*4).to(device)
    transfer = transfer_classifier(model, old_state, old_aspects, original_config['classes'])
    model.eval()
    with torch.inference_mode():
        new_logits = model(**inputs).cpu()
    copied = torch.stack([new_logits[:, target.index(a)] for a in old_aspects], dim=1)
    max_delta = float((old_logits-copied).abs().max())
    torch.testing.assert_close(old_logits, copied, atol=1e-6, rtol=1e-6)
    assert torch.equal(old_logits.argmax(-1), copied.argmax(-1))
    config = {k: original_config[k] for k in ['model', 'classes', 'word_segmenter', 'max_length']}
    config.update(aspects=target, init_checkpoint=str(source), smoke=False,
                  training_complete=False, initialization_only=True,
                  new_heads_trained=False, optimizer_steps=0,
                  untrained_aspects=transfer['new_heads'],
                  evaluation_status='untrained_expansion_not_quality_evaluated', seed=42)
    output.mkdir(parents=True)
    # Copy the frozen encoder/tokenizer byte-for-byte; do not download or overwrite baseline.
    shutil.copytree(selected/'encoder', output/'encoder')
    shutil.copytree(selected/'tokenizer', output/'tokenizer')
    torch.save(model.classifier.state_dict(), output/'classifier.pt')
    atomic_json(output/'config.json', config)
    restored, _, restored_config = load_encoder(output)
    restored.eval()
    with torch.inference_mode():
        restored_logits = restored(**{k: v.to(next(restored.parameters()).device) for k, v in inputs.items()}).cpu()
    torch.testing.assert_close(new_logits, restored_logits, atol=0, rtol=0)
    after = {str(p.relative_to(selected)): sha(p) for p in paths}
    assert before == after, 'Baseline changed during initialization.'
    report = {**transfer, 'source': str(source), 'source_files_sha256': before,
              'taxonomy_sha256': sha(taxonomy), 'examples_sha256': sha(examples),
              'real_text_examples_checked': len(texts), 'max_old_logit_absolute_difference': max_delta,
              'old_predictions_identical': True, 'save_reload_logits_identical': True,
              'baseline_files_unchanged': True, 'optimizer_steps': 0,
              'new_heads_trained': False, 'quality_metrics_computed': False}
    atomic_json(output/'initialization_report.json', report)
    print(json.dumps({k: report[k] for k in ['real_text_examples_checked', 'max_old_logit_absolute_difference',
          'old_predictions_identical', 'save_reload_logits_identical', 'baseline_files_unchanged', 'optimizer_steps']}, indent=2))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', default='bamibert_source_sqrt_capped')
    parser.add_argument('--output', default='models/bamibert_skincare_17_initialized_20261023')
    parser.add_argument('--taxonomy', default='data/processed/skincare_batch2_checked_20261023/taxonomy_v2.json')
    parser.add_argument('--examples', default='data/processed/skincare_batch2_checked_20261023/combined_development_780.jsonl')
    args = parser.parse_args()
    initialize(args.source, args.output, args.taxonomy, args.examples)
