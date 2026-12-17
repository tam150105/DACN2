import ast
import json
import unittest
import zipfile
from pathlib import Path
from ai.prepare_skincare_evaluation import PrefixNearIndex,jsonlines
from ai.prepare_skincare_pilot import tokens
from ai.focused_repair_snapshot import sha

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/processed/skincare35000_candidates_20261027'
BASE=ROOT/'data/processed/bamibert_targeted492_20261026'
PACKAGE=ROOT/'artifacts/skincare35000_preannotation_20261027'


class Candidate35kTests(unittest.TestCase):
    def test_count_uniqueness_and_no_automatic_acceptance(self):
        rows=list(jsonlines(DATA/'selection_provenance.jsonl'))
        drafts=list(jsonlines(DATA/'weak_drafts_15216.jsonl'))
        self.assertEqual(len(rows),15216);self.assertEqual(len(drafts),len(rows))
        self.assertEqual(len({r['text_hash'] for r in rows}),len(rows))
        blocked=set()
        for split in ('train','validation','test'):blocked.update(r['text_hash'] for r in jsonlines(BASE/f'{split}.jsonl'))
        old=ROOT/'data/processed/skincare_20000_candidates_20261025/selection_provenance.jsonl'
        blocked.update(r['text_hash'] for r in jsonlines(old))
        self.assertFalse(blocked&{r['text_hash'] for r in rows})
        for a,b in zip(rows,drafts):
            self.assertEqual(a['pilot_id'],b['pilot_id']);self.assertEqual(a['content'],b['content'])
            self.assertTrue(all(b[k] is False for k in ('eligible_for_training','reviewed','gold')))
        self.assertEqual(sum(json.loads(p.read_text(encoding='utf-8'))['records'].__len__() for p in DATA.glob('draft_batch_*.json')),15216)

    def test_near_duplicate_and_quarantine_screen(self):
        rows=list(jsonlines(DATA/'selection_provenance.jsonl'))
        index=PrefixNearIndex(rows)
        for i,words in enumerate(index.sets):self.assertEqual(index.find(words),[i])
        quarantines=[ROOT/'data/processed/skincare_15000_adjudicated_r15_20261025/content_quarantine.jsonl']
        quarantines += list((ROOT/'data/raw').glob('*quarantine*/*.jsonl'))
        for path in quarantines:
            for r in jsonlines(path):
                text=r.get('content',r.get('text'))
                if text:self.assertFalse(index.find(tokens(text)),str(path)+':'+str(r.get('pilot_id')))

    def test_package_integrity_and_notebook_is_inference_only(self):
        manifest=json.loads((PACKAGE/'package_manifest.json').read_text(encoding='utf-8'))
        self.assertEqual(sha(PACKAGE/manifest['archive']),manifest['archive_sha256'])
        with zipfile.ZipFile(PACKAGE/manifest['archive']) as z:
            contract=json.loads(z.read('contract.json'))
            import hashlib
            for name,digest in contract['files'].items():self.assertEqual(hashlib.sha256(z.read(name)).hexdigest(),digest)
        nb=json.loads((PACKAGE/manifest['notebook']).read_text(encoding='utf-8'))
        code=[''.join(c['source']) for c in nb['cells'] if c['cell_type']=='code']
        for source in code:
            if not source.startswith('%'):ast.parse(source)
        self.assertIn("SOURCE/'checkpoints/epoch_001'",code[2])
        self.assertIn('teacher_pass(',code[-1])
        self.assertNotIn('train_encoder(',''.join(code))
        self.assertFalse(manifest['training_started'])
        self.assertEqual(manifest['accepted_new_train_rows'],0)


if __name__=='__main__':unittest.main()
