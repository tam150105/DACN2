import copy
import json
import unittest
from pathlib import Path
from ai.focused_repair_snapshot import patch_row,sha,assemble

ROOT=Path(__file__).resolve().parents[1]


class FocusedRepairTests(unittest.TestCase):
    def test_patch_identity_mask_and_unrelated_heads(self):
        row={'id':'x','text':'x','text_hash':'h','source':'skincare','split':'train','labels':[1,3]}
        patch={'id':'x','text':'x','text_hash':'h','aspect':'skin_reaction','current_label':3,'new_label':-100,'reason':'ambiguous'}
        result=patch_row(row,patch,['shipping','skin_reaction'])
        self.assertEqual(result['labels'],[1,-100])
        self.assertEqual(row['labels'],[1,3])
        self.assertFalse(result['gold'])
        bad={**patch,'text_hash':'different'}
        with self.assertRaises(ValueError):patch_row(row,bad,['shipping','skin_reaction'])
        badrow={**row,'split':'validation'}
        with self.assertRaises(ValueError):patch_row(badrow,patch,['shipping','skin_reaction'])

    def test_published_snapshot_only_changes_declared_cells(self):
        parent=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
        target=ROOT/'data/processed/bamibert_focused_repair_20261026'
        delta=ROOT/'artifacts/focused_repair_colab_20261026/delta'
        patches={r['id']:r for r in map(json.loads,(delta/'correction_delta.jsonl').read_text(encoding='utf-8').splitlines())}
        aspects=json.loads((parent/'manifest.json').read_text(encoding='utf-8'))['aspects']
        old=[json.loads(x) for x in (parent/'train.jsonl').read_text(encoding='utf-8').splitlines()]
        new=[json.loads(x) for x in (target/'train.jsonl').read_text(encoding='utf-8').splitlines()]
        self.assertEqual(len(old),len(new))
        changed=0
        for before,after in zip(old,new):
            if before['id'] in patches:
                self.assertEqual(after,patch_row(before,patches[before['id']],aspects));changed+=1
            else:self.assertEqual(before,after)
        self.assertEqual(changed,76)
        for split in ('validation','test'):
            self.assertEqual(sha(parent/f'{split}.jsonl'),sha(target/f'{split}.jsonl'))
        self.assertEqual(assemble(parent,delta,target),target)


if __name__=='__main__':unittest.main()
