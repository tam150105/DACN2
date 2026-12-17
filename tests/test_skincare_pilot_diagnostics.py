import unittest
from ai.skincare_pilot_diagnostics import analyze, bucket


class DiagnosticsTests(unittest.TestCase):
    def test_mapping_probe_cannot_promote_labels(self):
        rows=[{'expected':'negative','proposal':'positive','match':False},
              {'expected':'positive','proposal':'negative','match':False}]
        report=analyze(rows)
        self.assertEqual(report['matches'],0)
        self.assertEqual(report['best_permuted_matches_diagnostic_only'],2)
        self.assertFalse(report['independent_gold_accuracy'])
        self.assertEqual(rows[0]['proposal'],'positive')

    def test_truncation_and_disagreement_take_priority(self):
        row={'pilot_id':'a','aspect':'smell','r15_proposal':'negative','margin':.1,
             'teacher_input_truncated':True}
        self.assertEqual(bucket(row,{('a','smell')}),'01_truncated')
        row['teacher_input_truncated']=False
        self.assertEqual(bucket(row,{('a','smell')}),'02_pilot_disagreement')
        self.assertEqual(bucket(row,set()),'03_rare_or_neutral')
