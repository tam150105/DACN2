import unittest
from ai.skincare_teacher_draft import ASPECTS,merge_draft


class TeacherDraftTests(unittest.TestCase):
    def test_agreement_never_creates_training_permission_or_gold(self):
        row={'labels':{a:'positive' for a in ASPECTS},'reviewed':True,'gold':True,'eligible_for_training':True}
        result=merge_draft(row,{a:[.01,.01,.01,.97] for a in ASPECTS})
        self.assertEqual(result['labels'],row['labels'])
        for name in ('reviewed','gold','eligible_for_training'):self.assertFalse(result[name])
        self.assertTrue(result['requires_review'])

    def test_disagreement_and_unknown_stay_unresolved(self):
        row={'labels':{a:'negative' for a in ASPECTS}}
        row['labels'][ASPECTS[0]]='uncertain'
        result=merge_draft(row,{a:[.01,.01,.01,.97] for a in ASPECTS})
        self.assertEqual(set(result['labels'].values()),{'uncertain'})

    def test_qc_flag_masks_proposals_and_invalid_scores_fail(self):
        row={'labels':{a:'positive' for a in ASPECTS},'content_qc_flags':['spam']}
        result=merge_draft(row,{a:[.01,.01,.01,.97] for a in ASPECTS})
        self.assertEqual(set(result['labels'].values()),{'uncertain'})
        with self.assertRaises(ValueError):merge_draft(row,{a:[0,0,0,0] for a in ASPECTS})
