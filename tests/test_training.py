import unittest
import json
import tempfile
from pathlib import Path
from importlib.metadata import version as package_version
from unittest.mock import patch
from types import SimpleNamespace
import numpy as np
import torch
from ai.train_absa import masked_loss, compute_metrics, PhoBERTABSA, train_model, atomic_json, checkpoint_dir, aspect_class_weights, source_aspect_class_weights
from ai.combined_data import ASPECT_NAMES, IGNORE
from ai.prepare_fashion import fingerprint
from ai.workflow_data import freeze
from ai.workflow_models import train_encoder, load_encoder, evaluate
from ai.train_absa import infer_review


class TrainingTests(unittest.TestCase):
    def test_source_weights_do_not_pool_price_and_support_batched_loss(self):
        index = ASPECT_NAMES.index('price')
        rows = []
        for source, labels in [('fashion',[1]*30+[3]*30),('lipstick',[1]+[3]*30)]:
            for label in labels:
                ys = [IGNORE]*len(ASPECT_NAMES)
                ys[index] = label
                rows.append({'source':source,'labels':ys})
        weights = source_aspect_class_weights(rows)
        self.assertAlmostEqual(weights['fashion'][index,1].item(),1)
        self.assertAlmostEqual((weights['lipstick'][index,1]/weights['lipstick'][index,3]).item(),3)
        logits = torch.zeros(2,len(ASPECT_NAMES),4,requires_grad=True)
        labels = torch.tensor([rows[0]['labels'],rows[-1]['labels']])
        batch_weights = torch.stack([weights['fashion'],weights['lipstick']])
        loss = masked_loss(logits,labels,batch_weights)
        expected = np.log(4)*(weights['fashion'][index,1]+weights['lipstick'][index,3])/2
        self.assertAlmostEqual(loss.item(),expected.item(),places=6)
        loss.backward()
        self.assertEqual(logits.grad[:,:index].abs().sum().item(),0)

    def test_resplit_protocol_refuses_prior_checkpoint_before_creating_run(self):
        with patch('ai.workflow_models.verify_snapshot', return_value={'protocol':{'must_train_from_base':True}}), \
             patch('ai.workflow_models.new_run') as create:
            with self.assertRaisesRegex(ValueError,'base encoder'):
                train_encoder('snapshot-v2','new-run',init_checkpoint='checkpoint-v1')
            create.assert_not_called()

    def test_class_weights_are_source_aware_and_masked(self):
        rows = []
        for i in range(10):
            rows.append({'source': 'large', 'labels': [3] + [IGNORE]*(len(ASPECT_NAMES)-1)})
        rows.append({'source': 'small', 'labels': [1] + [IGNORE]*(len(ASPECT_NAMES)-1)})
        weights = aspect_class_weights(rows, 'sqrt_capped')
        self.assertAlmostEqual(weights[0, 1].item(), weights[0, 3].item())
        self.assertEqual(weights[0, 2].item(), 0)
        self.assertEqual(weights[1].sum().item(), 0)
        rows.append({'source': 'large', 'labels': [2] + [IGNORE]*(len(ASPECT_NAMES)-1)})
        weights = aspect_class_weights(rows, 'sqrt_capped')
        self.assertGreater(weights[0, 2].item(), weights[0, 3].item())
        self.assertLessEqual(weights.max().item(), 3)
        logits = torch.randn(2, len(ASPECT_NAMES), 4, requires_grad=True)
        labels = torch.full((2, len(ASPECT_NAMES)), IGNORE)
        labels[:, 0] = torch.tensor([2, 3])
        loss = masked_loss(logits, labels, weights)
        expected = (torch.nn.functional.cross_entropy(logits[:, 0], labels[:, 0], reduction='none')
                    * weights[0, labels[:, 0]]).mean()
        self.assertTrue(torch.allclose(loss, expected))
        loss.backward()
        self.assertEqual(logits.grad[:, 1:].abs().sum().item(), 0)

    def test_accumulation_matches_large_batch_and_fit_never_opens_test(self):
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
            seen = []
            def __call__(self, text, **kwargs):
                self.seen.append(text)
                value = {'input_ids':[1,2], 'attention_mask':[1,1]}
                return {k:torch.tensor([v]) for k,v in value.items()} if kwargs.get('return_tensors') else value

            def pad(self, tokens, **kwargs):
                return {k:torch.tensor([r[k] for r in tokens]) for k in tokens[0]}

            def save_pretrained(self, folder):
                Path(folder).mkdir(parents=True, exist_ok=True)

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = root/'data'
            data.mkdir()
            rows = [{'text':f'review {i}', 'source':'fixture', 'industry':'fashion',
                     'labels':[1 if i%2 else 3]+[IGNORE]*(len(ASPECT_NAMES)-1)} for i in range(5)]
            for split, items in [('train',rows),('validation',rows[:2])]:
                (data/f'{split}.jsonl').write_text(''.join(json.dumps(r)+'\n' for r in items),encoding='utf-8')
            # No test file exists: any accidental test read makes this test fail.
            with patch('ai.train_absa.AutoModel.from_pretrained',side_effect=encoder), \
                 patch('ai.train_absa.AutoTokenizer.from_pretrained',return_value=TinyTokenizer()), \
                 patch('ai.train_absa.segment',side_effect=lambda s:s), \
                 patch('importlib.metadata.version',side_effect=lambda name: 'mocked' if name == 'underthesea' else package_version(name)), \
                 patch('ai.train_absa.nn.Dropout',side_effect=lambda *a,**k:torch.nn.Identity()):
                large, _, _, _ = train_model(data,root/'large',smoke=True,batch_size=4,
                                            learning_rate=1e-3,evaluate_test=False,class_balance='source_sqrt_capped')
                small, _, cfg, _ = train_model(data,root/'small',smoke=True,batch_size=2,
                                              gradient_accumulation_steps=2,
                                              learning_rate=1e-3,evaluate_test=False,class_balance='source_sqrt_capped')
                self.assertEqual(cfg['effective_batch_size'],4)
                for a,b in zip(large.parameters(),small.parameters()):
                    self.assertTrue(torch.allclose(a,b,atol=1e-6))
                # Interrupt after a complete best checkpoint is published but before root metadata.
                interrupted = root/'interrupted'
                def fail_root_config(path, value):
                    if Path(path) == interrupted/'config.json':
                        raise RuntimeError('simulated Colab disconnect')
                    return atomic_json(path,value)
                with patch('ai.train_absa.atomic_json',side_effect=fail_root_config):
                    with self.assertRaisesRegex(RuntimeError,'Colab disconnect'):
                        train_model(data,interrupted,smoke=True,batch_size=4,evaluate_test=False)
                selected = checkpoint_dir(interrupted)
                for required in ('config.json','validation_metrics.json','classifier.pt'):
                    self.assertTrue((selected/required).exists())
                self.assertFalse(json.loads((selected/'config.json').read_text())['training_complete'])
                self.assertEqual(selected.name,'epoch_001')
                # BamiBERT must bypass segmentation in fit, restored evaluation and inference.
                parts = {}
                for split in ('train','validation','test'):
                    parts[split] = []
                    for i,row in enumerate(rows):
                        text = split+' '+row['text']
                        parts[split].append(dict(row,id=f'{split}:{i}',text=text,text_hash=fingerprint(text)))
                freeze(parts,root/'snapshot',{})
                with patch('ai.train_absa.segment',side_effect=AssertionError('BamiBERT must receive raw text')):
                    bami, tok, bami_cfg, _ = train_encoder(root/'snapshot',root/'bami',
                        model_name='Qualcomm-AI-Research/BamiBERT',smoke=True,batch_size=4,
                        class_balance='source_sqrt_capped')
                    self.assertIn('fixture',bami_cfg['source_aspect_class_weights'])
                    self.assertEqual(bami_cfg['word_segmenter'],'none')
                    self.assertEqual(bami_cfg['model'],'Qualcomm-AI-Research/BamiBERT')
                    evaluate(root/'bami',root/'snapshot',allow_smoke=True)
                    restored,tok,cfg = load_encoder(root/'bami')
                    text = 'Chất vải mềm nhưng kích cỡ hơi nhỏ.'
                    result = infer_review(text,'fashion',restored,tok,max_length=256)
                    self.assertEqual(tok.seen[-1],text)
                    self.assertEqual(len(result),7)

    def test_shared_encoder_forward_backward(self):
        class TinyEncoder(torch.nn.Module):
            def __init__(self):
                super().__init__()
                self.config = SimpleNamespace(hidden_size=8)
                self.embedding = torch.nn.Embedding(10, 8)

            def forward(self, input_ids, attention_mask):
                return SimpleNamespace(last_hidden_state=self.embedding(input_ids))

        with patch('ai.train_absa.AutoModel.from_pretrained', return_value=TinyEncoder()):
            model = PhoBERTABSA('offline-test')
        logits = model(input_ids=torch.tensor([[1, 2], [3, 4]]), attention_mask=torch.ones(2, 2))
        self.assertEqual(tuple(logits.shape), (2, len(ASPECT_NAMES), 4))
        labels = torch.full((2, len(ASPECT_NAMES)), IGNORE)
        labels[:, 0] = 3
        masked_loss(logits, labels).backward()
        self.assertGreater(model.encoder.embedding.weight.grad.abs().sum().item(), 0)

    def test_masked_head_has_zero_gradient(self):
        logits = torch.zeros((2, len(ASPECT_NAMES), 4), requires_grad=True)
        labels = torch.full((2, len(ASPECT_NAMES)), IGNORE)
        labels[:, 0] = torch.tensor([3, 1])
        loss = masked_loss(logits, labels)
        loss.backward()
        self.assertAlmostEqual(loss.item(), np.log(4), places=5)
        self.assertEqual(logits.grad[:, 1:].abs().sum().item(), 0)
        self.assertGreater(logits.grad[:, 0].abs().sum().item(), 0)

    def test_unknown_heads_and_domains_do_not_inflate_metrics(self):
        labels = [IGNORE] * len(ASPECT_NAMES)
        labels[0] = 3
        records = [{'labels': labels, 'industry': 'fashion'}]
        predictions = np.zeros((1, len(ASPECT_NAMES)), dtype=int)
        result = compute_metrics(records, predictions)
        fabric = result['fashion']['aspects']['fabric']
        self.assertEqual(fabric['joint_four_classes']['accuracy'], 0)
        self.assertEqual(fabric['sentiment_on_gold_mentions']['accuracy'], 0)
        self.assertEqual(sum(map(sum, fabric['sentiment_on_gold_mentions']['confusion_matrix'])), 1)
        self.assertEqual(result['fashion']['aspects']['size_fit']['joint_four_classes']['support'], 0)
        self.assertIsNone(result['beauty']['mean_aspect_joint_f1'])


if __name__ == '__main__':
    unittest.main()
