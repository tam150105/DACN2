import unittest
from copy import deepcopy
from ai.annotate_skincare35k_full import annotate
from ai.apply_skincare35k_semantic_pass4 import apply
from ai.skincare_teacher_draft import ASPECTS


class SemanticPass4Test(unittest.TestCase):
    def row(self):
        return annotate({'pilot_id':'test','content':'Chưa dùng nên chưa biết có hợp không',
                         'text_hash':'testhash','labels':{a:'uncertain' for a in ASPECTS},
                         'content_qc_flags':[],'gold':False,'reviewed':False,'eligible_for_training':False})

    def event(self,r):
        return {'pilot_id':r['pilot_id'],'content':r['content'],'text_hash':r['text_hash'],
                'decisions':{'skin_suitability':'neutral'},'note':'Read full review: pending suitability.'}

    def test_only_logged_cells_change_without_autoaccepting_row(self):
        row=self.row();original=deepcopy(row)
        result=apply([row],[self.event(row)])[0]
        self.assertEqual(row,original)
        self.assertEqual(result['labels']['skin_suitability'],'neutral')
        self.assertEqual(result['inspection_codes']['skin_suitability'],2)
        for a in ASPECTS:
            if a!='skin_suitability':self.assertEqual(result['labels'][a],row['labels'][a])
        for k in ('gold','reviewed','eligible_for_training'):self.assertFalse(result[k])

    def test_wrong_content_and_duplicate_decisions_rejected(self):
        r=self.row();d=self.event(r)
        with self.assertRaises(ValueError):apply([r],[{**d,'content':'not the review'}])
        with self.assertRaises(ValueError):apply([r],[d,d])

    def test_content_hold_cannot_become_known_absence(self):
        r=self.row();d=self.event(r)
        d.update(content_action='exclude',content_note='Out of scope',decisions={a:'uncertain' for a in ASPECTS})
        result=apply([r],[d])[0]
        self.assertEqual(result['content_disposition'],'exclude_from_training')
        self.assertEqual(set(result['inspection_codes'].values()),{-100})
        with self.assertRaises(ValueError):
            apply([r],[{**d,'decisions':{'skin_suitability':'not_mentioned'}}])

    def test_new_pass_preserves_previous_direct_review_history(self):
        r=self.row();first=apply([r],[self.event(r)])[0]
        before=deepcopy(first['semantic_pass4'])
        second=apply([first],[{**self.event(first),'decisions':{'skincare_effectiveness':'neutral'}}],revision=5)[0]
        self.assertEqual(second['semantic_pass4'],before)
        self.assertEqual(second['semantic_pass5']['target_cell_decisions'][0]['aspect'],'skincare_effectiveness')
        self.assertEqual(second['labels']['skin_suitability'],'neutral')
        self.assertFalse(second['eligible_for_training'])


if __name__=='__main__':unittest.main()
