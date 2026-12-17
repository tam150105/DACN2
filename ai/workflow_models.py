"""Comparable baselines, train-only fitting, checkpoint evaluation and reports."""
import json
import random
from collections import Counter
from pathlib import Path

import joblib
import numpy as np
import torch
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.svm import LinearSVC
from torch import nn
from torch.utils.data import DataLoader
from transformers import AutoTokenizer

from ai.combined_data import ASPECT_NAMES, CLASSES, IGNORE, smoke_subset
from ai.train_absa import PhoBERTABSA, EncodedReviews, compute_metrics, masked_loss, train_model, checkpoint_dir, validate_aspects, align_records
from ai.workflow_data import read_jsonl, write_json, digest, verify_snapshot


def domain_score(metrics):
    scores = [metrics[d]['mean_aspect_joint_f1'] for d in metrics if d not in ('all', 'by_source')
              if metrics[d]['mean_aspect_joint_f1'] is not None]
    if not scores:
        raise ValueError('No supported aspects.')
    return float(np.mean(scores))


def new_run(output):
    output = Path(output)
    if output.exists():
        raise FileExistsError(f'Use a new run ID, or explicitly reuse the existing checkpoint: {output}')
    output.mkdir(parents=True)
    return output


def training_rows(folder, smoke):
    verify_snapshot(folder)
    sets = [read_jsonl(Path(folder) / f'{s}.jsonl') for s in ('train', 'validation')]
    if smoke:
        sets = [smoke_subset(rows, sorted({r['source'] for r in rows})) for rows in sets]
    return sets


def train_phobert(folder, output, **kwargs):
    manifest = verify_snapshot(folder)
    if manifest.get('protocol', {}).get('must_train_from_base') and kwargs.get('init_checkpoint'):
        raise ValueError('This re-split holdout requires training from the base encoder; prior checkpoints may have seen its test rows.')
    if 'aspects' in kwargs and kwargs['aspects']!=manifest['aspects']:
        raise ValueError('Training taxonomy differs from frozen snapshot.')
    kwargs['aspects']=manifest['aspects']
    output = new_run(output)
    # No test split is read by fitting/model selection in this workflow.
    model_name = kwargs.get('model_name')
    if not model_name and kwargs.get('init_checkpoint'):
        model_name = json.loads((checkpoint_dir(kwargs['init_checkpoint']) / 'config.json').read_text(encoding='utf-8'))['model']
    model_name = model_name or 'vinai/phobert-base'
    write_json(output / 'run.json', {'kind': 'transformer_absa', 'model':model_name, 'snapshot': str(folder),
               'snapshot_manifest_sha256': digest(Path(folder) / 'manifest.json'),
               'smoke': kwargs.get('smoke', False)})
    result = train_model(folder, output, evaluate_test=False, **kwargs)
    return result


def select_phobert_run(runs, snapshot, smoke=False, allow_partial=False, model_name=None):
    """Recover model selection from durable validation checkpoints, never from test."""
    snapshot_manifest = verify_snapshot(snapshot)
    expected = digest(Path(snapshot) / 'manifest.json')
    candidates = []
    for folder in Path(runs).iterdir():
        if not folder.is_dir() or not (folder / 'run.json').exists():
            continue
        info = json.loads((folder / 'run.json').read_text(encoding='utf-8'))
        if info.get('kind') not in ('phobert','transformer_absa') or info.get('smoke') != smoke:
            continue
        if model_name is not None and info.get('model','vinai/phobert-base') != model_name:
            continue
        if info['snapshot_manifest_sha256'] != expected:
            continue
        selected = checkpoint_dir(folder)
        if not all((selected / f).exists() for f in ('classifier.pt','config.json','validation_metrics.json')):
            continue
        root_config = folder / 'config.json'
        config = json.loads((root_config if root_config.exists() else selected / 'config.json').read_text(encoding='utf-8'))
        complete = config.get('training_complete', False)
        if not complete and not allow_partial:
            continue
        score = domain_score(json.loads((selected / 'validation_metrics.json').read_text(encoding='utf-8')))
        candidates.append({'checkpoint':str(folder), 'validation_score':score, 'smoke':smoke,
                           'training_complete':complete, 'best_epoch':config.get('best_epoch'),
                           'snapshot_manifest_sha256':expected})
    if not candidates:
        raise RuntimeError('No eligible checkpoint. Complete notebook 02, or explicitly allow partial recovery.')
    return max(candidates, key=lambda r:(r['validation_score'], r['checkpoint']))


def train_tfidf(folder, output, kind='logistic', smoke=True, seed=42):
    if kind not in ('logistic', 'svm'):
        raise ValueError('kind must be logistic or svm')
    train, val = training_rows(folder, smoke)
    output = new_run(output)
    # Vocabulary and IDF fit exclusively on train. Same text input for all heads.
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1 if smoke else 2,
                               max_features=50000, sublinear_tf=True)
    x = vectorizer.fit_transform([r['text'] for r in train])
    xv = vectorizer.transform([r['text'] for r in val])
    y = np.asarray([r['labels'] for r in train])
    heads, status, pred = [], {}, np.zeros((len(val), len(ASPECT_NAMES)), dtype=int)
    for k, aspect in enumerate(ASPECT_NAMES):
        known = y[:, k] != IGNORE
        values = np.unique(y[known, k])
        if len(values) < 2:
            head = int(values[0]) if len(values) else 0
            status[aspect] = 'single_class_constant' if len(values) else 'unsupported_predict_absent'
            pred[:, k] = head
        else:
            head = (LogisticRegression(max_iter=1500, class_weight='balanced', random_state=seed)
                    if kind == 'logistic' else LinearSVC(class_weight='balanced', random_state=seed))
            head.fit(x[known], y[known, k])
            pred[:, k] = head.predict(xv)
            status[aspect] = 'trained'
        heads.append(head)
    joblib.dump({'vectorizer': vectorizer, 'heads': heads}, output / 'baseline.joblib')
    write_json(output / 'validation_metrics.json', compute_metrics(val, pred))
    write_json(output / 'run.json', {'kind': 'tfidf', 'classifier': kind, 'smoke': smoke, 'seed': seed,
               'aspects': ASPECT_NAMES, 'classes': CLASSES, 'heads': status,
               'snapshot': str(folder), 'snapshot_manifest_sha256': digest(Path(folder) / 'manifest.json')})


class BiLSTMABSA(nn.Module):
    def __init__(self, vocab_size, embedding_size=128, hidden_size=128):
        super().__init__()
        self.embedding = nn.Embedding(vocab_size, embedding_size, padding_idx=0)
        self.lstm = nn.LSTM(embedding_size, hidden_size, batch_first=True, bidirectional=True)
        self.head = nn.Sequential(nn.Dropout(.2), nn.Linear(hidden_size * 2, len(ASPECT_NAMES) * 4))

    def forward(self, tokens, lengths):
        embedded = self.embedding(tokens)
        packed = nn.utils.rnn.pack_padded_sequence(embedded, lengths.cpu(), batch_first=True, enforce_sorted=False)
        _, (h, _) = self.lstm(packed)
        return self.head(torch.cat([h[-2], h[-1]], dim=1)).reshape(-1, len(ASPECT_NAMES), 4)


def lstm_loader(rows, vocab, max_length=192, batch_size=32, shuffle=False):
    def collate(batch):
        encoded = [[vocab.get(w, 1) for w in r['text'].casefold().split()[:max_length]] or [1] for r in batch]
        lengths = torch.tensor([len(x) for x in encoded])
        tokens = nn.utils.rnn.pad_sequence([torch.tensor(x) for x in encoded], batch_first=True)
        return tokens, lengths, torch.tensor([r['labels'] for r in batch])
    return DataLoader(rows, batch_size=batch_size, shuffle=shuffle, collate_fn=collate)


def predict_lstm(model, loader, device):
    model.eval()
    result = []
    with torch.no_grad():
        for tokens, lengths, _ in loader:
            result.extend(model(tokens.to(device), lengths).argmax(-1).cpu().tolist())
    return np.asarray(result)


def train_bilstm(folder, output, smoke=True, epochs=5, seed=42, batch_size=32):
    train, val = training_rows(folder, smoke)
    output = new_run(output)
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    if not smoke and device.type != 'cuda':
        raise RuntimeError('Use Colab GPU for full BiLSTM training.')
    counts = Counter(w for r in train for w in r['text'].casefold().split())
    vocab = {'<PAD>': 0, '<UNK>': 1}
    for word, _ in counts.most_common(30000):
        if word not in vocab:
            vocab[word] = len(vocab)
    model = BiLSTMABSA(len(vocab)).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    train_loader = lstm_loader(train, vocab, batch_size=batch_size, shuffle=True)
    val_loader = lstm_loader(val, vocab, batch_size=batch_size)
    history, best = [], -1
    for epoch in range(1 if smoke else epochs):
        model.train()
        losses = []
        for tokens, lengths, labels in train_loader:
            optimizer.zero_grad(set_to_none=True)
            loss = masked_loss(model(tokens.to(device), lengths), labels.to(device))
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.)
            optimizer.step()
            losses.append(loss.item())
        metrics = compute_metrics(val, predict_lstm(model, val_loader, device))
        score = domain_score(metrics)
        history.append({'epoch': epoch + 1, 'train_loss': float(np.mean(losses)), 'validation_score': score})
        print(history[-1])
        if score > best:
            best = score
            torch.save(model.state_dict(), output / 'bilstm.pt')
            write_json(output / 'validation_metrics.json', metrics)
    write_json(output / 'vocab.json', vocab)
    write_json(output / 'run.json', {'kind': 'bilstm', 'smoke': smoke, 'seed': seed, 'max_length': 192,
               'tokenization': 'lowercase_whitespace', 'embedding': 'random_trainable',
               'sampling': 'natural_train_distribution', 'aspects': ASPECT_NAMES, 'classes': CLASSES,
               'history': history, 'snapshot': str(folder),
               'snapshot_manifest_sha256': digest(Path(folder) / 'manifest.json')})


def load_phobert(checkpoint):
    checkpoint = checkpoint_dir(checkpoint)
    config = json.loads((checkpoint / 'config.json').read_text(encoding='utf-8'))
    validate_aspects(config['aspects'])
    if config['classes'] != CLASSES:
        raise ValueError('Incompatible checkpoint.')
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    preprocessing = config.get('word_segmenter','underthesea')
    model = PhoBERTABSA(str(checkpoint / 'encoder'), local=True, word_segmenter=preprocessing, aspects=config['aspects']).to(device)
    model.untrained_aspects = config.get('untrained_aspects', [])
    model.classifier.load_state_dict(torch.load(checkpoint / 'classifier.pt', map_location=device, weights_only=True))
    tokenizer = AutoTokenizer.from_pretrained(str(checkpoint / 'tokenizer'), use_fast=preprocessing == 'none', local_files_only=True)
    return model, tokenizer, config


def evaluate(checkpoint, snapshot, split='test', tag='public_test', allow_smoke=False):
    """Explicit heldout evaluation; prediction IDs/digest gate later comparisons."""
    if split not in ('validation', 'test'):
        raise ValueError('Use validation or test.')
    snapshot_manifest = verify_snapshot(snapshot)
    checkpoint, snapshot = Path(checkpoint), Path(snapshot)
    run = json.loads((checkpoint / 'run.json').read_text(encoding='utf-8'))
    if run['smoke'] and not allow_smoke:
        raise ValueError('Smoke checkpoints cannot produce confirmatory reports.')
    rows = read_jsonl(snapshot / f'{split}.jsonl')
    metric_aspects = ASPECT_NAMES
    # Check exposure for cross-snapshot evaluation too, including stage-1 parents.
    exposed = set()
    current = checkpoint
    while current is not None:
        info = json.loads((current / 'run.json').read_text(encoding='utf-8'))
        training_snapshot = Path(info['snapshot'])
        verify_snapshot(training_snapshot)
        if digest(training_snapshot / 'manifest.json') != info['snapshot_manifest_sha256']:
            raise ValueError('Training snapshot manifest changed.')
        exposure_splits = ('train', 'validation') if split == 'test' else ('train',)
        for s in exposure_splits:
            exposed.update(r['text_hash'] for r in read_jsonl(training_snapshot / f'{s}.jsonl'))
        config_path = checkpoint_dir(current) / 'config.json'
        parent = json.loads(config_path.read_text(encoding='utf-8')).get('init_checkpoint') if config_path.exists() else None
        current = Path(parent) if parent else None
    if exposed & {r['text_hash'] for r in rows}:
        raise ValueError('Evaluation overlaps training/selection exposure.')
    # In smoke mode evaluate a representative subset; never call it full-test evaluation.
    if run['smoke']:
        rows = smoke_subset(rows, sorted({r['source'] for r in rows}))
    if run['kind'] == 'tfidf':
        bundle = joblib.load(checkpoint / 'baseline.joblib')  # Load only your own trusted artifacts.
        x = bundle['vectorizer'].transform([r['text'] for r in rows])
        pred = np.column_stack([np.full(len(rows), head) if isinstance(head, int) else head.predict(x)
                                for head in bundle['heads']])
    elif run['kind'] == 'bilstm':
        vocab = json.loads((checkpoint / 'vocab.json').read_text(encoding='utf-8'))
        device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        model = BiLSTMABSA(len(vocab)).to(device)
        model.load_state_dict(torch.load(checkpoint / 'bilstm.pt', map_location=device, weights_only=True))
        pred = predict_lstm(model, lstm_loader(rows, vocab), device)
    else:
        model, tokenizer, config = load_phobert(checkpoint)
        metric_aspects = config['aspects']
        # The snapshot workflow currently declares the legacy 13-head taxonomy.
        # Align explicitly by name when evaluating an expanded checkpoint on it.
        rows = align_records(rows, snapshot_manifest['aspects'], metric_aspects)
        def collate(batch):
            tokens, _ = zip(*batch)
            return tokenizer.pad(list(tokens), padding=True, return_tensors='pt')
        loader = DataLoader(EncodedReviews(rows, tokenizer, config['max_length'], config.get('word_segmenter','underthesea')),
                            batch_size=16, collate_fn=collate)
        device = next(model.parameters()).device
        model.eval()
        pred = []
        with torch.no_grad():
            for inputs in loader:
                pred.extend(model(**{k: v.to(device) for k, v in inputs.items()}).argmax(-1).cpu().tolist())
        pred = np.asarray(pred)
    output = checkpoint / 'evaluations' / tag
    if output.exists():
        raise FileExistsError(f'Evaluation already exists: {output}. Read it, or choose a new tag.')
    metrics = compute_metrics(rows, pred, metric_aspects)
    write_json(output / 'metrics.json', metrics)
    write_json(output / 'predictions.json', {'dataset_sha256': digest(snapshot / f'{split}.jsonl'),
               'identities': [[r['source'], r['id']] for r in rows], 'predictions': pred.tolist(),
               'snapshot': str(snapshot), 'split': split, 'smoke': run['smoke'], 'aspects': metric_aspects,
               'evaluation_status': 'human_annotated_own' if all(r.get('gold') for r in rows) else 'public_not_own_gold'})
    return metrics


def compare_evaluations(evaluations):
    """Refuse to rank models evaluated on different reviews or smoke/full mixes."""
    reference, summary = None, []
    for name, folder in evaluations.items():
        folder = Path(folder)
        p = json.loads((folder / 'predictions.json').read_text(encoding='utf-8'))
        signature = (p['dataset_sha256'], p['identities'], p['smoke'], p.get('aspects', ASPECT_NAMES))
        if reference is not None and signature != reference:
            raise ValueError('Cannot compare: dataset, review identities or smoke mode differ.')
        reference = signature
        m = json.loads((folder / 'metrics.json').read_text(encoding='utf-8'))
        summary.append({'model': name, 'smoke': p['smoke'], 'status': p['evaluation_status'],
                        'balanced_domain_f1': domain_score(m),
                        'fashion_f1': m['fashion']['mean_aspect_joint_f1'],
                        'beauty_f1': m['beauty']['mean_aspect_joint_f1']})
    return summary


def error_rows(evaluation):
    p = json.loads((Path(evaluation) / 'predictions.json').read_text(encoding='utf-8'))
    snapshot_manifest = verify_snapshot(p['snapshot'])
    path = Path(p['snapshot']) / f"{p['split']}.jsonl"
    if digest(path) != p['dataset_sha256']:
        raise ValueError('Evaluation dataset changed.')
    rows = {(r['source'], r['id']): r for r in read_jsonl(path)}
    errors = []
    aspects = p.get('aspects', ASPECT_NAMES)
    for identity, pred in zip(p['identities'], p['predictions']):
        row = rows[tuple(identity)]
        row = align_records([row], snapshot_manifest['aspects'], aspects)[0]
        for i, truth in enumerate(row['labels']):
            if truth != IGNORE and truth != pred[i]:
                errors.append({'id': row['id'], 'source': row['source'], 'industry': row['industry'],
                               'text': row['text'], 'aspect': aspects[i], 'truth': CLASSES[truth],
                               'prediction': CLASSES[pred[i]]})
    return errors


train_encoder = train_phobert
load_encoder = load_phobert
select_encoder_run = select_phobert_run
