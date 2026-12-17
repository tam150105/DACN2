import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from ai.skincare_drive_delta import assemble, sha


class DriveDeltaTests(unittest.TestCase):
    def fixture(self, root):
        old=root/'old';delta=root/'delta';out=root/'out'
        old.mkdir();delta.mkdir();(delta/'snapshot_metadata').mkdir()
        recipe={'legacy_canonical_sha256':{},'order':{},'target_files':{},'newline':'\r\n'}
        for split in ('train','validation','test'):
            row={'id':split,'source':'legacy','text':'fixture','labels':[0]*13,'split':split}
            raw=(json.dumps(row,ensure_ascii=False)+'\n').encode()
            (old/f'{split}.jsonl').write_bytes(raw)
            recipe['legacy_canonical_sha256'][split]=sha(old/f'{split}.jsonl')
            recipe['order'][split]=[['legacy',split]]
            (delta/f'skincare_{split}.jsonl').write_text('')
            target=(json.dumps(dict(row,labels=[0]*13+[-100]*4),ensure_ascii=False)+'\r\n').encode()
            recipe['target_files'][f'{split}.jsonl']=hashlib.sha256(target).hexdigest()
        (delta/'recipe.json').write_text(json.dumps(recipe))
        return old,delta,out

    def test_roundtrip_and_idempotency(self):
        with tempfile.TemporaryDirectory() as tmp:
            old,delta,out=self.fixture(Path(tmp))
            recipe=assemble(old,delta,out)
            self.assertEqual(assemble(old,delta,out),recipe)
            for name,digest in recipe['target_files'].items():self.assertEqual(sha(out/name),digest)

    def test_changed_old_data_stops_before_writing(self):
        with tempfile.TemporaryDirectory() as tmp:
            old,delta,out=self.fixture(Path(tmp))
            p=old/'train.jsonl';p.write_text(p.read_text().replace('fixture','changed'))
            with self.assertRaisesRegex(ValueError,'Legacy split differs'):assemble(old,delta,out)
            self.assertFalse(out.exists())

    def test_existing_output_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as tmp:
            old,delta,out=self.fixture(Path(tmp));assemble(old,delta,out)
            (out/'train.jsonl').write_text('preserve this')
            with self.assertRaisesRegex(ValueError,'Existing snapshot differs'):assemble(old,delta,out)
            self.assertEqual((out/'train.jsonl').read_text(),'preserve this')
