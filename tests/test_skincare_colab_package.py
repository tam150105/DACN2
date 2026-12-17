import ast
import unittest
from unittest.mock import Mock
from types import SimpleNamespace
from ai.package_skincare_5000_colab import make_notebook


class ColabNotebookTests(unittest.TestCase):
    def notebook(self):return make_notebook('a'*64)

    def test_cells_parse_and_inputs_are_the_new_frozen_version(self):
        notebook=self.notebook()
        self.assertEqual(len({c['id'] for c in notebook['cells']}),len(notebook['cells']))
        sources=[]
        for cell in notebook['cells']:
            text=''.join(cell['source'])
            if cell['cell_type']=='code' and not text.startswith('%'):
                ast.parse(text);sources.append(text)
        combined='\n'.join(sources)
        self.assertIn('bamibert_skincare_mixed_5000_v2_20261024',combined)
        self.assertIn("['skincare']==5000",combined)
        self.assertIn("s in ('train','validation')",combined)
        self.assertNotIn('evaluate(',combined)
        self.assertNotIn("read_jsonl(SNAPSHOT/'test.jsonl')",combined)
        self.assertIn('a'*64,combined)

    def run_training_cell(self,exists):
        output=Mock();output.exists.return_value=exists
        train=Mock(return_value=(None,None,{},{}))
        namespace={'OUTPUT':output,'SNAPSHOT':'snapshot5000','BASELINE':'baseline13',
            'CONFIG':{'epochs':3,'max_length':256},'train_encoder':train,
            'torch':SimpleNamespace(cuda=SimpleNamespace(empty_cache=lambda:None)),'print':lambda *args:None}
        source=next(''.join(c['source']) for c in self.notebook()['cells']
                    if c['cell_type']=='code' and ''.join(c['source']).startswith('if OUTPUT.exists():'))
        exec(compile(source,'colab-train-cell','exec'),namespace)
        return train

    def test_existing_run_is_never_overwritten(self):
        self.run_training_cell(True).assert_not_called()

    def test_new_run_uses_the_warm_start_workflow(self):
        train=self.run_training_cell(False)
        self.assertEqual(train.call_count,1)
        self.assertEqual(train.call_args.args[0],'snapshot5000')
        self.assertEqual(train.call_args.kwargs['init_checkpoint'],'baseline13')

if __name__=='__main__':unittest.main()
