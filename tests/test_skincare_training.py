import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import torch

from ai.combined_data import ASPECT_NAMES, CLASSES, IGNORE
from ai.train_absa import (PhoBERTABSA, align_records, transfer_classifier, masked_loss,
                           compute_metrics, source_aspect_class_weights, train_model, infer_review)
from ai.workflow_models import load_encoder

ASPECTS = ASPECT_NAMES + ['skincare_texture', 'skincare_effectiveness', 'skin_suitability', 'skin_reaction']


class TinyEncoder(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.config = SimpleNamespace(hidden_size=8)
        self.embedding = torch.nn.Embedding(10, 8)

    def forward(self, input_ids, attention_mask):
        return SimpleNamespace(last_hidden_state=self.embedding(input_ids))

    def save_pretrained(self, folder):
        Path(folder).mkdir(parents=True, exist_ok=True)
        torch.save(self.state_dict(), Path(folder)/'tiny.pt')


def encoder(name, **kwargs):
    model = TinyEncoder()
    if kwargs.get('local_files_only'):
        model.load_state_dict(torch.load(Path(name)/'tiny.pt', weights_only=True))
    return model


class TinyTokenizer:
    def __call__(self, text, **kwargs):
        result = {'input_ids': [1, 2], 'attention_mask': [1, 1]}
        return {k: torch.tensor([v]) for k, v in result.items()} if kwargs.get('return_tensors') else result

    def pad(self, tokens, **kwargs):
        return {k: torch.tensor([t[k] for t in tokens]) for k in tokens[0]}

    def save_pretrained(self, folder):
        Path(folder).mkdir(parents=True, exist_ok=True)


class SkincareTrainingTests(unittest.TestCase):
    def test_transfer_by_name_preserves_logits_even_with_reordered_heads(self):
        with patch('ai.train_absa.AutoModel.from_pretrained', side_effect=encoder):
            old = PhoBERTABSA('fixture')
            target = list(reversed(ASPECTS))
            new = PhoBERTABSA('fixture', aspects=target)
        new.encoder.load_state_dict(old.encoder.state_dict())
        initial = new.classifier.weight.detach().clone()
        transfer_classifier(new, old.classifier.state_dict(), ASPECT_NAMES, CLASSES)
        old.eval(); new.eval()
        x = {'input_ids': torch.tensor([[1, 2]]), 'attention_mask': torch.ones(1, 2)}
        with torch.no_grad():
            expected, actual = old(**x), new(**x)
        for i, name in enumerate(ASPECT_NAMES):
            torch.testing.assert_close(expected[:, i], actual[:, target.index(name)])
        i = target.index('skin_reaction')
        self.assertTrue(torch.equal(initial[i*4:i*4+4], new.classifier.weight[i*4:i*4+4]))
        with self.assertRaises(ValueError):
            transfer_classifier(new, old.classifier.state_dict(), ASPECT_NAMES, list(reversed(CLASSES)))

    def test_alignment_mask_and_metrics_include_skincare_and_sources(self):
        row = {'labels': [3]+[IGNORE]*12, 'industry': 'fashion', 'source': 'old'}
        lifted = align_records([row], ASPECT_NAMES, ASPECTS)[0]
        self.assertEqual(lifted['labels'][13:], [IGNORE]*4)
        skin = dict(row, labels=[IGNORE]*16+[1], industry='skincare', source='skincare')
        weights = source_aspect_class_weights([lifted, skin], ASPECTS)
        self.assertEqual(tuple(weights['skincare'].shape), (17, 4))
        logits = torch.zeros(2, 17, 4, requires_grad=True)
        masked_loss(logits, torch.tensor([lifted['labels'], skin['labels']])).backward()
        self.assertEqual(logits.grad[0, 13:].abs().sum().item(), 0)
        self.assertEqual(logits.grad[1, :16].abs().sum().item(), 0)
        metrics = compute_metrics([lifted, skin], np.zeros((2, 17), dtype=int), ASPECTS)
        self.assertEqual(metrics['skincare']['aspects']['skin_reaction']['joint_four_classes']['support'], 1)
        self.assertEqual(metrics['by_source']['old']['skin_reaction']['support'], 0)
        with self.assertRaises(ValueError):
            align_records([row], ASPECTS, ASPECTS)

    def test_smoke_train_warm_start_17_heads_and_reload(self):
        with tempfile.TemporaryDirectory() as tmp, \
             patch('ai.train_absa.AutoModel.from_pretrained', side_effect=encoder), \
             patch('ai.train_absa.AutoTokenizer.from_pretrained', return_value=TinyTokenizer()):
            root = Path(tmp)
            baseline = root/'baseline'
            baseline.mkdir()
            old = PhoBERTABSA('fixture', word_segmenter='none')
            old.encoder.save_pretrained(baseline/'encoder')
            TinyTokenizer().save_pretrained(baseline/'tokenizer')
            torch.save(old.classifier.state_dict(), baseline/'classifier.pt')
            (baseline/'config.json').write_text(json.dumps({'aspects': ASPECT_NAMES, 'classes': CLASSES,
                'model': 'Qualcomm-AI-Research/BamiBERT', 'word_segmenter': 'none', 'smoke': False}))
            rows = [{'text': 'fixture', 'source': 'skincare', 'industry': 'skincare',
                     'labels': [IGNORE]*13+[3, 1, 0, 3]} for _ in range(4)]
            data = root/'data'; data.mkdir()
            for split in ['train', 'validation']:
                (data/f'{split}.jsonl').write_text(''.join(json.dumps(r)+'\n' for r in rows))
            _, _, config, metrics = train_model(data, root/'new', smoke=True, batch_size=2,
                aspects=ASPECTS, init_checkpoint=baseline, evaluate_test=False, class_balance='source_sqrt_capped')
            restored, _, cfg = load_encoder(root/'new')
            self.assertEqual(restored.classifier.out_features, 68)
            self.assertEqual(cfg['aspects'], ASPECTS)
            self.assertIn('skincare', metrics)
            self.assertEqual(config['source_train_counts'], {'skincare': 4})
            self.assertFalse((data/'test.jsonl').exists())
            restored.untrained_aspects = ASPECTS[13:]
            with self.assertRaisesRegex(ValueError, 'not trained'):
                infer_review('fixture', 'skincare', restored, TinyTokenizer())


if __name__ == '__main__':
    unittest.main()
