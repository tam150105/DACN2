import copy
import unittest
from ai.skincare_r15_error_followup import ASPECTS,CLASSES,build


class FollowupTests(unittest.TestCase):
    def test_disjoint_reviews_text_and_no_label_promotion(self):
        event={'pilot_id':'seen','text_hash':'seen-hash','content':'old',
               'aspect':'smell','assistant_read_label':'neutral','r15_proposal':'positive','note':'description'}
        cells=[]
        for aspect in ASPECTS:
            for label in CLASSES:
                ident=aspect+'-'+label
                cells.append({'pilot_id':ident,'text_hash':ident,'content':'new '+ident,
                              'aspect':aspect,'r15_proposal':label})
        cells.extend([{'pilot_id':'other','text_hash':'seen-hash','content':'old','aspect':'smell','r15_proposal':'positive'},
                      {'pilot_id':'seen','text_hash':'other-hash','content':'changed','aspect':'smell','r15_proposal':'positive'}])
        original=copy.deepcopy(cells)
        errors,requests=build([event],cells,per_aspect=4)
        self.assertEqual(cells,original)
        self.assertEqual(len(requests),32)
        self.assertEqual(len({r['id'] for r in requests}),32)
        self.assertFalse(any(r['id']=='seen' or r['text_hash']=='seen-hash' for r in requests))
        self.assertTrue(all(r['inspection_code']==-100 and not r['eligible_for_training'] for r in requests))
        self.assertEqual(len(errors),1)

    def test_excluded_review_cannot_become_example(self):
        event={'pilot_id':'ad','text_hash':'ad-hash','content':'advertisement','content_action':'exclude',
               'aspect':'smell','assistant_read_label':'positive','r15_proposal':'neutral','note':'exclude'}
        cell={'pilot_id':'new','text_hash':'new-hash','content':'new','aspect':'smell','r15_proposal':'positive'}
        errors,requests=build([event],[cell],per_aspect=4)
        self.assertEqual(errors,[])
        self.assertEqual(requests[0]['examples'],[])


if __name__=='__main__':
    unittest.main()
