import copy
import json
import tempfile
import unittest
from pathlib import Path
from ai.skincare_preannotation_resume import run_chunks

ROOT=Path(__file__).resolve().parents[1]


class ResumeTests(unittest.TestCase):
    def test_completed_chunk_reuse_and_changed_contract_rejected(self):
        rows=[{'pilot_id':str(i),'text_hash':'h'+str(i),'content':'example'+str(i),
            'labels':{'aspect':'uncertain'},'eligible_for_training':False,'gold':False,'reviewed':False} for i in range(3)]
        with tempfile.TemporaryDirectory(dir=ROOT/'artifacts') as temporary:
            folder=Path(temporary);self.assertTrue(folder.resolve().is_relative_to((ROOT/'artifacts').resolve()))
            calls=[]
            def predict(batch):calls.append(len(batch));return copy.deepcopy(batch)
            a=run_chunks(rows,folder,{'teacher':'r15','threshold':.9},predict,chunk_size=2)
            b=run_chunks(rows,folder,{'teacher':'r15','threshold':.9},predict,chunk_size=2)
            self.assertEqual(a,b);self.assertEqual(calls,[2,1])
            with self.assertRaises(ValueError):run_chunks(rows,folder,{'teacher':'new'},predict,chunk_size=2)
            file=folder/'chunk_0001.json';saved=json.loads(file.read_text(encoding='utf-8'))
            saved['records'][0]['labels']['aspect']='positive'
            file.write_text(json.dumps(saved),encoding='utf-8')
            with self.assertRaises(ValueError):run_chunks(rows,folder,{'teacher':'r15','threshold':.9},predict,chunk_size=2)

    def test_resume_only_finished_chunks_after_inference_failure(self):
        rows=[{'pilot_id':str(i),'text_hash':str(i),'content':str(i),'labels':{'a':'uncertain'},
            'eligible_for_training':False,'gold':False,'reviewed':False} for i in range(2)]
        with tempfile.TemporaryDirectory(dir=ROOT/'artifacts') as temporary:
            folder=Path(temporary);self.assertTrue(folder.resolve().is_relative_to((ROOT/'artifacts').resolve()))
            def interrupted(batch):
                if batch[0]['pilot_id']=='1':raise RuntimeError('session interrupted')
                return copy.deepcopy(batch)
            with self.assertRaises(RuntimeError):run_chunks(rows,folder,{'teacher':'same'},interrupted,chunk_size=1)
            calls=[]
            def predict(batch):calls.append(batch[0]['pilot_id']);return copy.deepcopy(batch)
            self.assertEqual(run_chunks(rows,folder,{'teacher':'same'},predict,chunk_size=1),rows)
            self.assertEqual(calls,['1'])


if __name__=='__main__':unittest.main()
