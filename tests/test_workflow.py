import csv
import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import torch

from ai.combined_data import ASPECT_NAMES, IGNORE
from ai.prepare_fashion import fingerprint
from ai.workflow_data import freeze, verify_snapshot, stage2_snapshot, group_own_split, load_own_annotations, digest, write_json
from ai.workflow_models import train_tfidf, evaluate, compare_evaluations, BiLSTMABSA, lstm_loader, error_rows, select_phobert_run


def example(identifier, text, source='fixture', industry='fashion', label=3):
    return {'id': identifier, 'text': text, 'text_hash': fingerprint(text), 'source': source,
            'industry': industry, 'labels': [label] + [IGNORE] * (len(ASPECT_NAMES)-1),
            'gold': source == 'own_real', 'product_group': identifier}


def fixture(prefix='public'):
    result = {}
    for split in ('train', 'validation', 'test'):
        result[split] = [example(f'{prefix}_{split}_{i}', f'{prefix} {split} review {i} vải ' +
                                ('đẹp mềm' if i % 2 else 'xấu thô'), label=3 if i % 2 else 1)
                         for i in range(8)]
    return result


class WorkflowTests(unittest.TestCase):
    def test_recovery_requires_explicit_partial_and_uses_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            freeze(fixture(),base/'snapshot',{})
            runs = base/'runs'
            runs.mkdir()
            for name,complete,score in [('complete',True,.3),('partial',False,.8)]:
                run = runs/name
                best = run/'checkpoints/epoch_001'
                best.mkdir(parents=True)
                (best/'classifier.pt').write_bytes(b'test marker, not a real model')
                write_json(best/'config.json',{'training_complete':complete,'best_epoch':1})
                write_json(best/'validation_metrics.json',{'fashion':{'mean_aspect_joint_f1':score},
                                                           'beauty':{'mean_aspect_joint_f1':None}})
                write_json(run/'best_checkpoint.json',{'directory':'checkpoints/epoch_001'})
                write_json(run/'run.json',{'kind':'phobert','smoke':False,
                           'snapshot_manifest_sha256':digest(base/'snapshot/manifest.json')})
            selected = select_phobert_run(runs,base/'snapshot')
            self.assertEqual(Path(selected['checkpoint']).name,'complete')
            selected = select_phobert_run(runs,base/'snapshot',allow_partial=True)
            self.assertEqual(Path(selected['checkpoint']).name,'partial')
            with self.assertRaises(RuntimeError):
                select_phobert_run(runs,base/'snapshot',model_name='Qualcomm-AI-Research/BamiBERT')

    def test_freeze_and_tamper_detection(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)/'snapshot'
            freeze(fixture(), folder, {'test_fixture':True})
            verify_snapshot(folder)
            with self.assertRaises(FileExistsError):
                freeze(fixture(), folder, {})
            with (folder/'train.jsonl').open('a') as stream:
                stream.write('\n')
            with self.assertRaises(ValueError):
                verify_snapshot(folder)

    def test_stage2_rejects_public_train_exposure_to_own_test(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            public, own = fixture(), fixture('own')
            own['test'][0]['text'] = public['train'][0]['text']
            own['test'][0]['text_hash'] = public['train'][0]['text_hash']
            freeze(public, base/'public', {})
            freeze(own, base/'own', {})
            with self.assertRaisesRegex(ValueError, 'stage-1 exposure'):
                stage2_snapshot(base/'own', base/'public', base/'stage2')

    def test_group_split_keeps_products_and_duplicate_texts_together(self):
        rows = [example(str(i), f'áo số {i}', source='own_real') for i in range(20)]
        rows[1]['product_group'] = rows[0]['product_group']
        rows[3]['text'] = rows[2]['text']
        rows[3]['text_hash'] = rows[2]['text_hash']
        splits = group_own_split(rows)
        location = {r['id']:s for s,items in splits.items() for r in items}
        self.assertEqual(location['0'], location['1'])
        self.assertEqual(location['2'], location['3'])

    def test_human_disagreement_requires_adjudication(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'annotations.csv'
            row = {'review_id':'a','text':'áo tốt','industry':'fashion','product_group':'shop:product',
                   'data_type':'real','annotator_a':'A','annotator_b':'B','adjudicator':'',
                   'labels_a_json':'{"fabric":3}','labels_b_json':'{"fabric":1}',
                   'final_labels_json':'{"fabric":3}'}
            with path.open('w', encoding='utf-8', newline='') as stream:
                writer = csv.DictWriter(stream, fieldnames=list(row))
                writer.writeheader()
                writer.writerow(row)
            with self.assertRaisesRegex(ValueError, 'adjudicator'):
                load_own_annotations(path)

    def test_baseline_roundtrip_and_comparison_guard(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            freeze(fixture(), base/'data', {})
            train_tfidf(base/'data', base/'lr', smoke=True)
            train_tfidf(base/'data', base/'svm', kind='svm', smoke=True)
            evaluate(base/'lr', base/'data', tag='test', allow_smoke=True)
            evaluate(base/'svm', base/'data', tag='test', allow_smoke=True)
            paths = {k:base/k/'evaluations/test' for k in ('lr','svm')}
            self.assertEqual(len(compare_evaluations(paths)), 2)
            self.assertIsInstance(error_rows(paths['lr']), list)
            path = paths['svm']/'predictions.json'
            value = json.loads(path.read_text())
            value['identities'].reverse()
            path.write_text(json.dumps(value))
            with self.assertRaises(ValueError):
                compare_evaluations(paths)

    def test_bilstm_padding_invariance(self):
        torch.manual_seed(42)
        model = BiLSTMABSA(10, embedding_size=8, hidden_size=8).eval()
        short = model(torch.tensor([[2,3]]), torch.tensor([2]))
        padded = model(torch.tensor([[2,3,0,0],[4,5,6,7]]), torch.tensor([2,4]))
        self.assertTrue(torch.allclose(short[0], padded[0], atol=1e-6))


if __name__ == '__main__':
    unittest.main()
