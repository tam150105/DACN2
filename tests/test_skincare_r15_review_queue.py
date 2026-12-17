import copy
import unittest
from ai.skincare_r15_review_queue import ASPECTS,build_queue


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.row={'pilot_id':'x','text_hash':'h','content':'review','content_disposition':'candidate',
                  'labels':{a:'positive' for a in ASPECTS}}
        self.row['labels'][ASPECTS[0]]='uncertain'
        self.teacher={**self.row,'teacher_suggestions':{a:{'probabilities':[.01,.01,.01,.97]} for a in ASPECTS}}

    def test_suggestion_never_accepts_or_overwrites_known_cells(self):
        original=copy.deepcopy(self.row)
        q=build_queue([self.row],{'x':self.teacher})
        self.assertEqual(self.row,original)
        self.assertEqual(len(q),1)
        self.assertEqual((q[0]['label'],q[0]['inspection_code']),('uncertain',-100))
        self.assertFalse(q[0]['eligible_for_training'])

    def test_excluded_content_is_not_proposed(self):
        self.row['content_disposition']='exclude_from_training'
        self.assertEqual(build_queue([self.row],{}),[])

    def test_mismatched_text_rejected(self):
        self.teacher['content']='different review'
        with self.assertRaises(ValueError):
            build_queue([self.row],{'x':self.teacher})


if __name__=='__main__':
    unittest.main()
