import copy
import tempfile
import unittest
from pathlib import Path
from ai.skincare_fast_choice import run,messages


class ChoiceTests(unittest.TestCase):
    def setUp(self):
        self.row={'id':'a','aspect':'smell','text_hash':'h','review':'review',
                  'instructions':'Read text\nsmell: scent\nprice: value','examples':[]}

    def test_resume_and_proposal_remain_masked(self):
        calls=[]
        def scorer(rows):
            calls.append(len(rows))
            return [{'proposal':'positive','conditional_label_scores':[0,0,0,1,0],'input_tokens':4} for _ in rows]
        original=copy.deepcopy(self.row)
        with tempfile.TemporaryDirectory() as d:
            run([self.row],d,scorer)
            run([self.row],d,scorer)
            import json
            result=json.loads((Path(d)/'proposals.jsonl').read_text())
            self.assertEqual(result['inspection_code'],-100)
            self.assertFalse(result['eligible_for_training'])
            self.assertEqual(calls,[1])
            changed={**self.row,'review':'changed'}
            with self.assertRaises(ValueError):run([changed],d,scorer)
        self.assertEqual(self.row,original)

    def test_no_other_aspect_rule_or_reference_label_leaks(self):
        prompt=messages(self.row)[0]['content']
        self.assertIn('smell: scent',prompt)
        self.assertNotIn('price: value',prompt)


if __name__=='__main__':unittest.main()
