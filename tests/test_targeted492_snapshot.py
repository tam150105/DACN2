import ast
import json
import unittest
from pathlib import Path
from ai.focused_repair_snapshot import patch_row,sha,assemble

ROOT=Path(__file__).resolve().parents[1]


def read(path):return [json.loads(x) for x in path.read_text(encoding='utf-8').splitlines()]


class Targeted492Tests(unittest.TestCase):
    def test_train_only_selection_and_source_service_preserved(self):
        selected=read(ROOT/'artifacts/targeted300_train_audit_20261026/audit_300.jsonl')
        old=read(ROOT/'artifacts/focused_repair_colab_20261026/delta/audit_192.jsonl')
        self.assertEqual(len(selected),300)
        self.assertFalse({r['text_hash'] for r in selected}&{r['text_hash'] for r in old})
        self.assertEqual(len({r['text_hash'] for r in selected}),300)
        data=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
        for split in ('validation','test'):
            self.assertFalse({r['text_hash'] for r in selected}&{r['text_hash'] for r in read(data/f'{split}.jsonl')})
        service=[r for r in selected if r['source']=='vicloabsa']
        self.assertEqual(len(service),120)
        self.assertTrue(all(r['current_label']==r['new_label'] and not r['gold'] for r in service))

    def test_exact_overlay_and_notebook_contract(self):
        parent=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
        target=ROOT/'data/processed/bamibert_targeted492_20261026'
        folder=ROOT/'artifacts/targeted492_colab_20261026'
        patches={r['id']:r for r in read(folder/'delta/correction_delta.jsonl')}
        aspects=json.loads((parent/'manifest.json').read_text(encoding='utf-8'))['aspects']
        before,after=read(parent/'train.jsonl'),read(target/'train.jsonl')
        self.assertEqual(len(before),108459)
        self.assertEqual(len(after),len(before))
        self.assertEqual(len(patches),127)
        for b,a in zip(before,after):
            self.assertEqual(a,patch_row(b,patches[b['id']],aspects) if b['id'] in patches else b)
        for split in ('validation','test'):self.assertEqual(sha(parent/f'{split}.jsonl'),sha(target/f'{split}.jsonl'))
        self.assertEqual(assemble(parent,folder/'delta',target),target)
        nb=json.loads((folder/'12_Train_Targeted492_From_R15.ipynb').read_text(encoding='utf-8'))
        codes=[''.join(c['source']) for c in nb['cells'] if c['cell_type']=='code']
        for c in codes:
            if not c.startswith('%'):ast.parse(c)
        setup=codes[1]
        self.assertIn("INIT=R15/'checkpoints/epoch_001'",setup)
        self.assertIn(sha(folder/'targeted492_delta.zip'),setup)
        self.assertIn("'vicloabsa','service_combined'",codes[-1])
        self.assertIn("'focused_repair_192':checkpoint_dir",codes[-1])
        request=json.loads((target/'train_request.json').read_text(encoding='utf-8'))
        self.assertEqual(request['options']['epochs'],1)
        self.assertFalse(request['evaluate_test'])


if __name__=='__main__':unittest.main()
