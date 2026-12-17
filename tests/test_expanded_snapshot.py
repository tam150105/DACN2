import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from ai.combined_data import EXPANDED_ASPECT_NAMES
from ai.workflow_data import freeze, verify_snapshot
from ai.workflow_models import train_encoder, error_rows
from ai.prepare_fashion import fingerprint


class ExpandedSnapshotTests(unittest.TestCase):
    def snapshot(self, destination):
        rows={s:[{'id':s,'source':'skincare','industry':'skincare','text':s,
                 'text_hash':fingerprint(s),'labels':[-100]*13+[3,0,0,0],'gold':False}]
              for s in ['train','validation','test']}
        return freeze(rows,destination,{},aspects=EXPANDED_ASPECT_NAMES)

    def test_freeze_routes_taxonomy_and_keeps_test_out_of_training_call(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);data=root/'data';self.snapshot(data)
            self.assertEqual(verify_snapshot(data)['aspects'],EXPANDED_ASPECT_NAMES)
            with patch('ai.workflow_models.train_model',return_value={'ok':True}) as train:
                train_encoder(data,root/'run',model_name='Qualcomm-AI-Research/BamiBERT')
                self.assertEqual(train.call_args.kwargs['aspects'],EXPANDED_ASPECT_NAMES)
                self.assertFalse(train.call_args.kwargs['evaluate_test'])
            with self.assertRaises(ValueError):
                train_encoder(data,root/'bad',aspects=['wrong'])

    def test_error_analysis_uses_snapshot_taxonomy(self):
        import json
        from ai.workflow_data import digest
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);data=root/'data';self.snapshot(data)
            ev=root/'eval';ev.mkdir()
            (ev/'predictions.json').write_text(json.dumps({'snapshot':str(data),'split':'test',
                'dataset_sha256':digest(data/'test.jsonl'),'aspects':EXPANDED_ASPECT_NAMES,
                'identities':[['skincare','test']],'predictions':[[0]*17]}),encoding='utf-8')
            errors=error_rows(ev)
            self.assertEqual(len(errors),1)
            self.assertEqual(errors[0]['aspect'],'skincare_texture')

if __name__=='__main__':unittest.main()
