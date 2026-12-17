"""Shared Vietnamese text encoder with masked aspect supervision."""
import json
import random
import math
import gc
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support
from torch import nn
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from transformers import AutoModel, AutoTokenizer, get_linear_schedule_with_warmup

from ai.combined_data import ASPECT_NAMES, CLASSES, IGNORE, smoke_subset
from ai.source_sampling import SourceCoverageSampler

MODEL_PREPROCESSING = {'vinai/phobert-base':'underthesea',
                       'Qualcomm-AI-Research/BamiBERT':'none'}


def prepare_text(text, word_segmenter):
    if word_segmenter == 'none':
        return text
    if word_segmenter == 'underthesea':
        return segment(text)
    raise ValueError(f'Unsupported preprocessing: {word_segmenter}')


def checkpoint_dir(path):
    """Resolve the last completely written best checkpoint, including interrupted runs."""
    path = Path(path)
    pointer = path / 'best_checkpoint.json'
    if pointer.exists():
        relative = Path(json.loads(pointer.read_text(encoding='utf-8'))['directory'])
        resolved = (path / relative).resolve()
        if not resolved.is_relative_to(path.resolve()):
            raise ValueError('Checkpoint pointer must stay inside its run folder.')
        return resolved
    return path  # Backward compatible with older flat checkpoints.


def atomic_json(path, value):
    path = Path(path)
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')
    temporary.replace(path)


def segment(text):
    from underthesea import word_tokenize
    return word_tokenize(text, format='text')


def load_records(path):
    with Path(path).open(encoding='utf-8') as stream:
        return [json.loads(line) for line in stream if line.strip()]


def metric_detail(truth, prediction, labels):
    if len(truth) == 0:
        return {'support': 0}
    p, r, f, _ = precision_recall_fscore_support(truth, prediction, labels=labels, average='macro', zero_division=0)
    matrix_labels = sorted(set(labels) | set(truth.tolist()) | set(prediction.tolist()))
    return {'support': len(truth), 'accuracy': float(accuracy_score(truth, prediction)),
            'precision_macro': float(p), 'recall_macro': float(r), 'f1_macro': float(f),
            'class_support': {str(label): int(np.sum(truth == label)) for label in labels},
            'confusion_matrix_labels': matrix_labels,
            'confusion_matrix': confusion_matrix(truth, prediction, labels=matrix_labels).tolist()}


def compute_metrics(records, predictions, aspects=None):
    aspects = list(aspects or ASPECT_NAMES)
    labels = np.array([item['labels'] for item in records])
    if labels.shape != predictions.shape or labels.shape[1:] != (len(aspects),):
        raise ValueError('Metric taxonomy and prediction/label shapes differ.')
    result = {}
    domains = list(dict.fromkeys(['all', 'fashion', 'beauty'] + [r['industry'] for r in records]))
    for domain in domains:
        selection = np.array([domain == 'all' or item['industry'] == domain for item in records])
        details = {}
        for index, aspect in enumerate(aspects):
            known = selection & (labels[:, index] != IGNORE)
            y, p = labels[known, index], predictions[known, index]
            joint = metric_detail(y, p, [0, 1, 2, 3])
            present = y != 0
            details[aspect] = {'joint_four_classes': joint,
                               'aspect_detection': metric_detail((y != 0).astype(int), (p != 0).astype(int), [0, 1]),
                               # Includes missed mentions as prediction 0 (failure), rather than hiding them.
                               'sentiment_on_gold_mentions': metric_detail(y[present], p[present], [1, 2, 3])}
        supported = [item['joint_four_classes']['f1_macro'] for item in details.values()
                     if item['joint_four_classes']['support'] > 0]
        result[domain] = {'mean_aspect_joint_f1': float(np.mean(supported)) if supported else None,
                          'aspects': details}
    result['by_source'] = {}
    for source in sorted({r.get('source', 'unspecified') for r in records}):
        selected = np.array([r.get('source', 'unspecified') == source for r in records])
        details = {}
        for index, aspect in enumerate(aspects):
            known = selected & (labels[:, index] != IGNORE)
            details[aspect] = metric_detail(labels[known, index], predictions[known, index], [0, 1, 2, 3])
        result['by_source'][source] = details
    return result


class EncodedReviews(Dataset):
    def __init__(self, records, tokenizer, max_length, word_segmenter='underthesea', source_loss_weights=None):
        self.records = records
        self.source_loss_weights = source_loss_weights
        self.tokens = []
        print('Tokenizing', len(records), 'reviews; preprocessing:', word_segmenter)
        for index, item in enumerate(records):
            text = prepare_text(item['text'], word_segmenter)
            self.tokens.append(tokenizer(text, truncation=True, max_length=max_length))
            if (index + 1) % 10000 == 0:
                print('Prepared', index + 1)

    def __len__(self):
        return len(self.records)

    def __getitem__(self, index):
        row = self.records[index]
        if 'cell_weights' in row:
            cell_weights = torch.tensor(row['cell_weights'], dtype=torch.float32)
            if cell_weights.shape != (len(row['labels']),) or not torch.isfinite(cell_weights).all() or (cell_weights < 0).any() or (cell_weights > 1).any():
                raise ValueError('Invalid per-cell supervision weights')
            if any(w != 0 for y, w in zip(row['labels'], row['cell_weights']) if y == IGNORE):
                raise ValueError('Unknown labels must have zero weight')
            base = self.source_loss_weights[row['source']] if self.source_loss_weights is not None else torch.ones(len(row['labels']), 4)
            return self.tokens[index], row['labels'], base * cell_weights.unsqueeze(-1)
        if self.source_loss_weights is not None:
            return self.tokens[index], self.records[index]['labels'], self.source_loss_weights[self.records[index]['source']]
        return self.tokens[index], self.records[index]['labels']


class PhoBERTABSA(nn.Module):
    def __init__(self, model_name, local=False, word_segmenter='underthesea', aspects=None):
        super().__init__()
        self.aspects = validate_aspects(aspects or ASPECT_NAMES)
        self.encoder = AutoModel.from_pretrained(model_name, local_files_only=local)
        self.dropout = nn.Dropout(0.1)
        self.classifier = nn.Linear(self.encoder.config.hidden_size, len(self.aspects) * 4)
        self.word_segmenter = word_segmenter

    def forward(self, **inputs):
        hidden = self.encoder(**inputs).last_hidden_state[:, 0]
        return self.classifier(self.dropout(hidden)).reshape(-1, len(self.aspects), 4)


def validate_aspects(aspects):
    aspects = list(aspects)
    if not aspects or any(not isinstance(a, str) or not a for a in aspects) or len(set(aspects)) != len(aspects):
        raise ValueError('Aspect names must be unique non-empty strings.')
    return aspects


def transfer_classifier(model, state, source_aspects, source_classes):
    """Copy all existing heads by name; leave only new heads randomly initialized."""
    source_aspects = validate_aspects(source_aspects)
    if source_classes != CLASSES or not set(source_aspects).issubset(model.aspects):
        raise ValueError('Warm start must preserve every source head and class meaning.')
    if set(state) != {'weight', 'bias'} or state['weight'].shape != (len(source_aspects)*4, model.classifier.in_features) or state['bias'].shape != (len(source_aspects)*4,):
        raise ValueError('Classifier dimensions do not match checkpoint taxonomy.')
    with torch.no_grad():
        for old_index, name in enumerate(source_aspects):
            new_index = model.aspects.index(name)
            model.classifier.weight[new_index*4:(new_index+1)*4].copy_(state['weight'][old_index*4:(old_index+1)*4])
            model.classifier.bias[new_index*4:(new_index+1)*4].copy_(state['bias'][old_index*4:(old_index+1)*4])
    return {'copied_heads': source_aspects, 'new_heads': [a for a in model.aspects if a not in source_aspects]}


def align_records(records, source_aspects, target_aspects):
    """Explicit name-based alignment: new/unknown heads stay masked, never absent."""
    source_aspects, target_aspects = validate_aspects(source_aspects), validate_aspects(target_aspects)
    if not set(source_aspects).issubset(target_aspects):
        raise ValueError('Cannot discard supervised heads.')
    aligned = []
    for row in records:
        if len(row['labels']) != len(source_aspects) or any(type(v) is not int or v not in [IGNORE, 0, 1, 2, 3] for v in row['labels']):
            raise ValueError('Invalid label vector for declared source taxonomy.')
        named = dict(zip(source_aspects, row['labels']))
        result = {**row, 'labels': [named.get(a, IGNORE) for a in target_aspects]}
        if 'cell_weights' in row:
            if len(row['cell_weights']) != len(source_aspects):
                raise ValueError('Weight vector differs from declared taxonomy')
            weights = dict(zip(source_aspects, row['cell_weights']))
            result['cell_weights'] = [weights.get(a, 0.0) for a in target_aspects]
        aligned.append(result)
    return aligned


def aspect_class_weights(records, mode='none', aspects=None):
    """Train-only weights using expected class mass under equal-source sampling."""
    if mode not in ('none', 'sqrt_capped'):
        raise ValueError('class_balance must be none or sqrt_capped.')
    if mode == 'none':
        return None
    sources = Counter(r['source'] for r in records)
    counts = torch.zeros(len(aspects or ASPECT_NAMES), 4, dtype=torch.float64)
    for row in records:
        for aspect, label in enumerate(row['labels']):
            if label != IGNORE:
                counts[aspect, label] += 1 / sources[row['source']]
    weights = torch.zeros_like(counts)
    for aspect, mass in enumerate(counts):
        present = mass > 0
        if present.any():
            values = (mass.max() / mass[present]).sqrt().clamp(max=3)
            # Expected weight is one; unknown classes cannot receive fake support.
            values /= (values * mass[present]).sum() / mass.sum()
            weights[aspect, present] = values
    return weights.float()


def source_aspect_class_weights(records, aspects=None):
    """Separate source/head weights: shared price must not hide rare lipstick labels.

    Inverse square root, minority/majority ratio <=3, expected weight one per
    supervised source/head. Zero support stays zero, never creates supervision.
    """
    return {source:aspect_class_weights([r for r in records if r['source']==source], 'sqrt_capped', aspects)
            for source in sorted({r['source'] for r in records})}


def masked_loss(logits, labels, class_weights=None):
    # Give each review equal contribution regardless of source taxonomy size.
    losses = nn.functional.cross_entropy(logits.reshape(-1, 4), labels.reshape(-1),
                                          ignore_index=IGNORE, reduction='none').reshape(labels.shape)
    known = labels != IGNORE
    if class_weights is not None:
        indices = labels.clamp_min(0)
        weights = class_weights.unsqueeze(0).expand(len(labels), -1, -1) if class_weights.ndim==2 else class_weights
        losses = losses * weights.gather(
            2, indices.unsqueeze(-1)).squeeze(-1)
    return ((losses * known).sum(1) / known.sum(1).clamp_min(1)).mean()


def train_model(data_dir, output_dir, epochs=3, batch_size=8, learning_rate=2e-5,
                max_length=192, epoch_samples=30000, seed=42, smoke=False,
                init_checkpoint=None, evaluate_test=True, patience=None,
                gradient_accumulation_steps=1, gradient_checkpointing=False,
                model_name=None, class_balance='none', weight_decay=0.01,
                warmup_ratio=0.1, max_grad_norm=1.0, aspects=None,
                sampling='equal_per_source_with_replacement', coverage_source='skincare',
                classifier_lr_multiplier=1.0, resume_training=False,
                save_every_updates=500):
    aspects = validate_aspects(aspects or ASPECT_NAMES)
    if resume_training and sampling != 'source_coverage':
        raise ValueError('Resume requires deterministic source_coverage sampling.')
    if type(save_every_updates) is not int or save_every_updates < 1:
        raise ValueError('save_every_updates must be a positive integer.')
    if not math.isfinite(classifier_lr_multiplier) or classifier_lr_multiplier <= 0:
        raise ValueError('classifier_lr_multiplier must be positive and finite.')
    if weight_decay < 0 or not 0 <= warmup_ratio < 1 or max_grad_norm <= 0:
        raise ValueError('Invalid weight decay, warmup ratio or gradient norm.')
    if type(gradient_accumulation_steps) is not int or gradient_accumulation_steps < 1:
        raise ValueError('gradient_accumulation_steps must be a positive integer.')
    if epochs < 1 or batch_size < 1 or epoch_samples < 1 or (patience is not None and patience < 1):
        raise ValueError('epochs, batch_size, epoch_samples and patience must be positive.')
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    if device.type != 'cuda' and not smoke:
        raise RuntimeError('Enable a GPU in Colab before full training; use smoke=True for a small check.')
    data_dir, output_dir = Path(data_dir), Path(output_dir)
    if init_checkpoint and (output_dir.resolve().is_relative_to(Path(init_checkpoint).resolve()) or
                            Path(init_checkpoint).resolve().is_relative_to(output_dir.resolve())):
        raise ValueError('Warm-start output must be separate from the source checkpoint.')
    # Test is loaded only after choosing the best checkpoint on validation.
    train = load_records(data_dir / 'train.jsonl')
    validation = load_records(data_dir / 'validation.jsonl')
    train = align_records(train, aspects, aspects)
    validation = align_records(validation, aspects, aspects)
    if not train or not validation:
        raise ValueError('Training and validation must both contain annotated reviews.')
    if smoke:
        train = smoke_subset(train, sorted({r['source'] for r in train}))
        validation = smoke_subset(validation, sorted({r['source'] for r in validation}))
        epochs, epoch_samples = 1, len(train)
    source_weights = source_aspect_class_weights(train, aspects) if class_balance=='source_sqrt_capped' else None
    class_weights = None if source_weights is not None else aspect_class_weights(train, class_balance, aspects)
    if class_weights is not None:
        class_weights = class_weights.to(device)
    if init_checkpoint:
        initial = checkpoint_dir(init_checkpoint)
        initial_config = json.loads((initial / 'config.json').read_text(encoding='utf-8'))
        if not set(initial_config['aspects']).issubset(aspects) or initial_config['classes'] != CLASSES:
            raise ValueError('Incompatible checkpoint taxonomy.')
        if initial_config.get('smoke') and not smoke:
            raise ValueError('Full stage 2 requires a full stage 1 checkpoint, not a smoke checkpoint.')
        if model_name is not None and initial_config['model'] != model_name:
            raise ValueError('Cannot warm-start one encoder family from another.')
        model_name = initial_config['model']
    model_name = model_name or 'vinai/phobert-base'
    if model_name not in MODEL_PREPROCESSING:
        raise ValueError(f'Unsupported model: {model_name}')
    word_segmenter = MODEL_PREPROCESSING[model_name]
    if init_checkpoint and initial_config.get('word_segmenter','underthesea') != word_segmenter:
        raise ValueError('Checkpoint preprocessing differs from its model contract.')
    tokenizer = AutoTokenizer.from_pretrained(str(initial / 'tokenizer') if init_checkpoint
                                             else model_name, use_fast=word_segmenter == 'none')
    train_data = EncodedReviews(train, tokenizer, max_length, word_segmenter, source_loss_weights=source_weights)
    val_data = EncodedReviews(validation, tokenizer, max_length, word_segmenter)

    def collate(items):
        if len(items[0])==3:
            tokens, labels, weights = zip(*items)
            weights = torch.stack(weights)
        else:
            tokens, labels = zip(*items)
            weights = None
        return tokenizer.pad(list(tokens), padding=True, return_tensors='pt'), torch.tensor(labels), weights

    counts = Counter(item['source'] for item in train)
    # Equal total sampling probability per source; FashionReviews cannot dominate by size.
    if sampling=='source_coverage':
        sampler=SourceCoverageSampler(train,anchor=coverage_source,seed=seed)
        if epoch_samples!=len(sampler) and not smoke:
            raise ValueError(f'Coverage sampling requires epoch_samples={len(sampler)}.')
    elif sampling=='equal_per_source_with_replacement':
        sampler = WeightedRandomSampler([1 / counts[item['source']] for item in train],
                                        num_samples=min(epoch_samples, len(train)), replacement=True)
    else:
        raise ValueError('Unknown sampling policy: '+sampling)
    train_loader = DataLoader(train_data, batch_size=batch_size, sampler=sampler, collate_fn=collate)
    val_loader = DataLoader(val_data, batch_size=batch_size, collate_fn=collate)
    model = PhoBERTABSA(str(initial / 'encoder') if init_checkpoint else model_name,
                       local=bool(init_checkpoint), word_segmenter=word_segmenter, aspects=aspects).to(device)
    if init_checkpoint:
        transfer_classifier(model, torch.load(initial / 'classifier.pt', map_location=device, weights_only=True),
                            initial_config['aspects'], initial_config['classes'])
    if gradient_checkpointing:
        model.encoder.gradient_checkpointing_enable()
    # Bias and LayerNorm scale/offset are excluded from weight decay.
    no_decay_ids = {id(p) for module in model.modules()
                    if isinstance(module, nn.LayerNorm) for p in module.parameters(recurse=False)}
    grouped = {}
    for name, parameter in model.named_parameters():
        if parameter.requires_grad:
            lr = learning_rate * (classifier_lr_multiplier if name.startswith('classifier.') else 1.0)
            wd = 0.0 if name.endswith('.bias') or id(parameter) in no_decay_ids else weight_decay
            grouped.setdefault((lr, wd), []).append(parameter)
    optimizer = torch.optim.AdamW([
        {'params': parameters, 'lr': lr, 'weight_decay': wd}
        for (lr, wd), parameters in grouped.items()
    ], lr=learning_rate)
    total_steps = math.ceil(len(train_loader) / gradient_accumulation_steps) * epochs
    scheduler = get_linear_schedule_with_warmup(optimizer, int(total_steps * warmup_ratio), total_steps)
    amp = device.type == 'cuda'
    scaler = (torch.amp.GradScaler('cuda', enabled=amp) if hasattr(torch.amp, 'GradScaler')
              else torch.cuda.amp.GradScaler(enabled=amp))

    def predict(loader):
        model.eval()
        predictions = []
        with torch.no_grad():
            for inputs, _, _ in loader:
                inputs = {key: value.to(device) for key, value in inputs.items()}
                with torch.autocast(device_type=device.type, enabled=amp):
                    logits = model(**inputs)
                predictions.extend(logits.argmax(-1).cpu().tolist())
        return np.asarray(predictions)

    output_dir.mkdir(parents=True, exist_ok=True)
    import importlib.metadata
    config = {'aspects': aspects, 'classes': CLASSES, 'model': model_name,
              'max_length': max_length, 'word_segmenter': word_segmenter, 'epochs': epochs,
              'batch_size': batch_size, 'learning_rate': learning_rate, 'seed': seed,
              'weight_decay': weight_decay, 'warmup_ratio': warmup_ratio,
              'weight_decay_excludes': ['bias', 'LayerNorm'],
              'classifier_lr_multiplier': classifier_lr_multiplier,
              'max_grad_norm': max_grad_norm, 'patience': patience,
              'gradient_accumulation_steps': gradient_accumulation_steps,
              'effective_batch_size': batch_size * gradient_accumulation_steps,
              'gradient_checkpointing': gradient_checkpointing,
              'model_revision': getattr(model.encoder.config, '_commit_hash', None),
              'epoch_samples': len(sampler), 'sampling': sampling,
              'coverage_source': coverage_source if sampling=='source_coverage' else None,
              'sampling_plan': sampler.plan() if sampling=='source_coverage' else None,
              'source_train_counts': dict(counts), 'smoke': smoke,
              'class_balance': class_balance,
              'per_cell_supervision_weights': any('cell_weights' in r for r in train),
              'aspect_class_weights': class_weights.detach().cpu().tolist() if class_weights is not None else None,
              'source_aspect_class_weights': {s:w.tolist() for s,w in source_weights.items()} if source_weights else None,
              'loss_weight_ratio_cap':3 if class_balance!='none' else None,
              'init_checkpoint': str(init_checkpoint) if init_checkpoint else None,
              'optimizer_reset_on_warm_start': bool(init_checkpoint),
              'evaluate_test_during_run': evaluate_test,
              'versions': {name: importlib.metadata.version(name) for name in
                           (('torch','transformers','scikit-learn','underthesea') if word_segmenter == 'underthesea'
                            else ('torch','transformers','scikit-learn'))},
              'evaluation_status': 'public_cleaned_test_not_gold_user_test',
              'training_complete': False}
    history, best, stale = [], -1.0, 0
    start_epoch, next_batch, restored_rng = 0, 0, None
    resume_file = output_dir / 'training_state.pt'
    import hashlib
    signature = hashlib.sha256()
    for filename in ('train.jsonl', 'validation.jsonl'):
        with (data_dir / filename).open('rb') as stream:
            for chunk in iter(lambda: stream.read(1024*1024), b''):
                signature.update(chunk)
    contract = {k: config[k] for k in ('aspects','classes','model','max_length','epochs',
        'batch_size','learning_rate','seed','weight_decay','warmup_ratio','max_grad_norm',
        'patience','gradient_accumulation_steps','epoch_samples','sampling','coverage_source',
        'class_balance','classifier_lr_multiplier','versions')}
    contract['data_sha256'] = signature.hexdigest()
    def rng_state():
        return {'python':random.getstate(), 'numpy':np.random.get_state(),
                'torch':torch.get_rng_state(),
                'cuda':torch.cuda.get_rng_state_all() if amp else []}
    def restore_rng(state):
        random.setstate(state['python']); np.random.set_state(state['numpy'])
        torch.set_rng_state(state['torch'])
        if amp: torch.cuda.set_rng_state_all(state['cuda'])
    def save_training(epoch_index, batch_index, losses):
        # Save only after an optimizer update; there are no pending gradients.
        payload = {'contract':contract,'model':model.state_dict(),
            'optimizer':optimizer.state_dict(),'scheduler':scheduler.state_dict(),
            'scaler':scaler.state_dict(),'epoch':epoch_index,'next_batch':batch_index,
            'losses':losses,'history':history,'best':best,'stale':stale,
            'config':config,'rng':rng_state()}
        temporary = output_dir / 'training_state.pt.tmp'
        torch.save(payload, temporary)
        temporary.replace(resume_file)
    resumed_losses = []
    if resume_training:
        if not resume_file.is_file():
            raise ValueError('No full training_state.pt exists; legacy model-only checkpoints cannot resume batches.')
        # Load only the training state generated by this trusted project.
        state = torch.load(resume_file, map_location='cpu', weights_only=False)
        if state['contract'] != contract:
            raise ValueError('Resume data/config/library versions differ from the saved run.')
        model.load_state_dict(state['model']); optimizer.load_state_dict(state['optimizer'])
        scheduler.load_state_dict(state['scheduler']); scaler.load_state_dict(state['scaler'])
        start_epoch, next_batch = state['epoch'], state['next_batch']
        history,best,stale,config = state['history'],state['best'],state['stale'],state['config']
        restored_rng,resumed_losses = state['rng'],state['losses']
        print(f'Resuming epoch {start_epoch+1}, next batch {next_batch+1}')
        del state
    loss = None
    for epoch in range(start_epoch, epochs):
        if patience is not None and stale >= patience: break
        if hasattr(sampler,'set_epoch'):sampler.set_epoch(epoch)
        model.train()
        losses = list(resumed_losses) if epoch == start_epoch else []
        optimizer.zero_grad(set_to_none=True)
        for step, (inputs, labels, weights) in enumerate(train_loader):
            if epoch == start_epoch and step < next_batch: continue
            if restored_rng is not None:
                restore_rng(restored_rng); restored_rng = None
            inputs = {key: value.to(device) for key, value in inputs.items()}
            labels = labels.to(device)
            weights = weights.to(device) if weights is not None else class_weights
            with torch.autocast(device_type=device.type, enabled=amp):
                loss = masked_loss(model(**inputs), labels, weights)
            if not torch.isfinite(loss):
                raise FloatingPointError('Non-finite training loss; use the previous complete checkpoint.')
            # Scale by reviews in this update, including the final partial batch.
            group_start = (step // gradient_accumulation_steps) * gradient_accumulation_steps
            group_end = min(group_start + gradient_accumulation_steps, len(train_loader))
            group_reviews = min(group_end * batch_size, len(sampler)) - group_start * batch_size
            scaler.scale(loss * len(labels) / group_reviews).backward()
            if (step + 1) % gradient_accumulation_steps == 0 or step + 1 == len(train_loader):
                scaler.unscale_(optimizer)
                nn.utils.clip_grad_norm_(model.parameters(), max_grad_norm)
                previous_scale = scaler.get_scale()
                scaler.step(optimizer)
                scaler.update()
                if scaler.get_scale() >= previous_scale:
                    scheduler.step()
                optimizer.zero_grad(set_to_none=True)
            losses.append(loss.item())
            if ((step+1) % gradient_accumulation_steps == 0 or step+1 == len(train_loader)) and (
                ((step+1)//gradient_accumulation_steps) % save_every_updates == 0 or step+1 == len(train_loader)):
                save_training(epoch, step+1, losses)
            if (step + 1) % 100 == 0:
                print(f'Epoch {epoch + 1}, step {step + 1}/{len(train_loader)}, loss {np.mean(losses):.4f}')
        if restored_rng is not None:
            restore_rng(restored_rng); restored_rng = None
        metrics = compute_metrics(validation, predict(val_loader), aspects)
        supported_scores = [metrics[d]['mean_aspect_joint_f1'] for d in metrics if d not in ('all', 'by_source')
                            if metrics[d]['mean_aspect_joint_f1'] is not None]
        if not supported_scores:
            raise ValueError('Validation contains no supervised aspect labels.')
        score = np.mean(supported_scores)
        history.append({'epoch': epoch + 1, 'train_loss': float(np.mean(losses)),
                        'validation_balanced_domain_score': float(score)})
        print(history[-1])
        if score > best:
            best = score
            stale = 0
            saved = output_dir / f'checkpoints/epoch_{epoch + 1:03d}'
            saved.mkdir(parents=True, exist_ok=resume_training)
            model.encoder.save_pretrained(saved / 'encoder')
            tokenizer.save_pretrained(saved / 'tokenizer')
            torch.save(model.classifier.state_dict(), saved / 'classifier.pt')
            config.update(best_epoch=epoch + 1, best_validation_score=float(best), history=list(history))
            atomic_json(saved / 'config.json', config)
            atomic_json(saved / 'validation_metrics.json', metrics)
            # Publish the pointer last. An incomplete newer epoch does not replace the old best.
            atomic_json(output_dir / 'best_checkpoint.json', {'directory':str(saved.relative_to(output_dir)),
                                                             'best_epoch':epoch + 1})
            atomic_json(output_dir / 'validation_metrics.json', metrics)
        else:
            stale += 1
        config['history'] = list(history)
        atomic_json(output_dir / 'config.json', config)
        save_training(epoch+1, 0, [])
        if patience is not None and stale >= patience:
            break
    config.update(training_complete=True, epochs_completed=len(history))
    atomic_json(output_dir / 'config.json', config)
    atomic_json(checkpoint_dir(output_dir) / 'config.json', config)
    # Reload selected encoder + head before final evaluation.
    del optimizer, scheduler, model, loss
    gc.collect()
    if device.type == 'cuda':
        torch.cuda.empty_cache()
    selected = checkpoint_dir(output_dir)
    model = PhoBERTABSA(str(selected / 'encoder'), local=True, word_segmenter=word_segmenter, aspects=aspects).to(device)
    model.classifier.load_state_dict(torch.load(selected / 'classifier.pt', map_location=device, weights_only=True))
    if evaluate_test:
        test = align_records(load_records(data_dir / 'test.jsonl'), aspects, aspects)
        if smoke:
            test = smoke_subset(test, sorted({r['source'] for r in test}))
        test_loader = DataLoader(EncodedReviews(test, tokenizer, max_length, word_segmenter), batch_size=batch_size, collate_fn=collate)
        metrics = compute_metrics(test, predict(test_loader), aspects)
        (output_dir / 'test_metrics.json').write_text(json.dumps(metrics, indent=2), encoding='utf-8')
    else:
        metrics = json.loads((output_dir / 'validation_metrics.json').read_text(encoding='utf-8'))
    print('Saved selected model:', output_dir)
    return model, tokenizer, config, metrics


def infer_review(text, industry, model, tokenizer, max_length=192):
    if industry not in ('fashion', 'beauty', 'skincare'):
        raise ValueError('industry must be fashion, beauty or skincare')
    allowed = (['fabric', 'fashion_style', 'fashion_design', 'size_fit', 'price', 'service_combined', 'general_product']
               if industry == 'fashion' else list(['lipstick_colour', 'lipstick_texture', 'smell', 'staying_power', 'price', 'shipping', 'packing']))
    if industry == 'skincare':
        allowed = ['skincare_texture', 'skincare_effectiveness', 'skin_suitability', 'skin_reaction', 'smell', 'price', 'shipping', 'packing']
        if not set(allowed).issubset(model.aspects):
            raise ValueError('Skincare inference requires an expanded checkpoint.')
        if set(allowed) & set(getattr(model, 'untrained_aspects', [])):
            raise ValueError('Skincare heads are initialized but not trained; do not serve their predictions.')
    device = next(model.parameters()).device
    inputs = tokenizer(prepare_text(text, model.word_segmenter), return_tensors='pt', truncation=True, max_length=max_length)
    model.eval()
    with torch.no_grad():
        probabilities = model(**{key: value.to(device) for key, value in inputs.items()}).softmax(-1)[0].cpu()
    return [{'aspect': aspect, 'sentiment': CLASSES[int(probabilities[index].argmax())],
             'model_probability_uncalibrated': float(probabilities[index].max())}
            for index, aspect in enumerate(model.aspects) if aspect in allowed]


# Neutral public name; keep the old name for existing PhoBERT notebooks.
EncoderABSA = PhoBERTABSA
