import ast
import json
import tempfile
import unittest
import zipfile
from collections import Counter
from pathlib import Path

from ai.skincare_partial_snapshot import assemble,sha
from ai.workflow_data import read_jsonl,verify_snapshot

ROOT=Path(__file__).resolve().parents[1]
PARENT=ROOT/'data/processed/bamibert_skincare_coverage_v4_20261024'
SNAPSHOT=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
PACKAGE=ROOT/'artifacts/skincare_partial_colab_20261025'

class PartialTrialTests(unittest.TestCase):
    def test_parent_prefix_holdout_bytes_and_masks_are_preserved(self):
        manifest=verify_snapshot(SNAPSHOT);verify_snapshot(PARENT)
        self.assertEqual(manifest['files']['train']['rows'],108459)
        self.assertEqual(manifest['files']['train']['sources']['skincare'],19784)
        self.assertEqual(manifest['protocol']['skincare_train_rows'],19784)
        self.assertEqual(manifest['protocol']['skincare_train_components'],{'preserved_coverage_v4':5000,'new_partial_r15':14784})
        with (PARENT/'train.jsonl').open('rb') as old,(SNAPSHOT/'train.jsonl').open('rb') as new:
            while chunk:=old.read(1024*1024):self.assertEqual(chunk,new.read(len(chunk)))
        for split in ['validation','test']:self.assertEqual(sha(PARENT/f'{split}.jsonl'),sha(SNAPSHOT/f'{split}.jsonl'))
        rows=read_jsonl(PACKAGE/'delta/new_skincare_train.jsonl')
        self.assertEqual(len(rows),14784);self.assertEqual(len({r['text_hash'] for r in rows}),14784)
        self.assertEqual(sum(r['partial_supervision'] for r in rows),2200)
        self.assertEqual(sum(list(r['semantic_labels'].values()).count('uncertain') for r in rows),2335)
        for r in rows:
            self.assertFalse(r['gold']);self.assertFalse(r['reviewed']);self.assertFalse(r['human_confirmed'])
            for aspect,y in zip(manifest['aspects'],r['labels']):
                if aspect not in r['semantic_labels'] or r['semantic_labels'][aspect]=='uncertain':self.assertEqual(y,-100)
                else:self.assertEqual(y,manifest['classes'].index(r['semantic_labels'][aspect]))

    def test_archive_contract_and_notebook_train_from_run2(self):
        package=json.loads((PACKAGE/'package_manifest.json').read_text(encoding='utf-8'))
        self.assertEqual(package['archive_sha256'],sha(PACKAGE/package['archive']))
        with zipfile.ZipFile(PACKAGE/package['archive']) as z:
            self.assertIsNone(z.testzip())
            contract=json.loads(z.read('package_contract.json'))
            import hashlib
            for name,digest in contract['files'].items():self.assertEqual(hashlib.sha256(z.read(name)).hexdigest(),digest)
            self.assertFalse(any(n.endswith(('.pt','.safetensors')) for n in z.namelist()))
            self.assertFalse(any(n in z.namelist() for n in ['delta/test.jsonl','delta/validation.jsonl']))
        nb=json.loads((PACKAGE/package['notebook']).read_text(encoding='utf-8'))
        source='\n'.join(''.join(c['source']) for c in nb['cells'])
        for c in nb['cells']:
            if c['cell_type']=='code':
                self.assertEqual(c['outputs'],[])
                code=''.join(c['source'])
                if not code.startswith('%'):ast.parse(code)
        self.assertIn("runs/skincare5000_coverage_v4/skincare5000_coverage_v4_seed42",source)
        self.assertIn('init_checkpoint=str(CHECKPOINT)',source)
        self.assertIn('source_config[\'training_complete\'] is True',source)
        self.assertIn("'evaluate_test':False",source)
        self.assertEqual(package['notebook_sha256'],sha(PACKAGE/package['notebook']))

    def test_assembly_is_idempotent_and_rejects_changed_delta(self):
        self.assertEqual(assemble(PARENT,PACKAGE/'delta',SNAPSHOT),SNAPSHOT)
        with tempfile.TemporaryDirectory(dir=ROOT/'artifacts') as tmp:
            tmp=Path(tmp)
            self.assertTrue(tmp.resolve().is_relative_to(ROOT.resolve()))
            delta=tmp/'delta';delta.mkdir()
            (delta/'assembly_contract.json').write_bytes((PACKAGE/'delta/assembly_contract.json').read_bytes())
            (delta/'new_skincare_train.jsonl').write_text('changed',encoding='utf-8')
            with self.assertRaisesRegex(ValueError,'Changed delta'):assemble(PARENT,delta,tmp/'new')
            self.assertFalse((tmp/'new').exists())

    def test_final_audit_and_replay_configuration_are_explicit(self):
        report=json.loads((SNAPSHOT/'preparation_report.json').read_text(encoding='utf-8'))
        self.assertEqual(report['final_target_audit_changed_cells'],10)
        self.assertEqual(report['new_exclusions'],1)
        self.assertEqual(report['public_heldout_unique_texts_screened'],246354)
        config=json.loads((SNAPSHOT/'train_request.json').read_text(encoding='utf-8'))
        self.assertEqual(config['options']['epoch_samples'],79136)
        self.assertEqual(config['options']['learning_rate'],5e-6)
        self.assertFalse(config['evaluate_test'])
        self.assertFalse(report['training_started']);self.assertFalse(report['independent_human_gold'])

if __name__=='__main__':unittest.main()
