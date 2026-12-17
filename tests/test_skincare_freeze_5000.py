import copy
import unittest
from ai.freeze_skincare_5000_mixed import normalize_expansion
from ai.combined_data import EXPANDED_ASPECT_NAMES,IGNORE
from ai.prepare_skincare_pilot import ASPECTS
from ai.prepare_fashion import fingerprint


class FreezeSkincareAcceptanceTests(unittest.TestCase):
    def fixture(self):
        row={'pilot_id':'fixture','content':'Fixture text','text_hash':fingerprint('Fixture text'),
             'labels':dict.fromkeys(ASPECTS,'not_mentioned'),'gold':False,'reviewed':False,
             'label_origin':'ai_draft','label_method':'weak_scope_and_phrase_preannotation','draft_id':'fixture',
             'status':'ai_draft_pending_human_review','eligible_for_training':False,
             'group':'serum','product_name':'Fixture product'}
        lineage={'fixture':{'item_id':'p','review_id':'r','raw_row':2}}
        return row,lineage

    def test_acceptance_changes_eligibility_without_inventing_human_or_gold(self):
        row,lineage=self.fixture();before=copy.deepcopy(row)
        row['labels']['skincare_texture']='negative';row['labels']['price']='positive'
        expected=copy.deepcopy(row)
        accepted=normalize_expansion(row,lineage)
        self.assertEqual(row,expected)
        self.assertTrue(accepted['eligible_for_training']);self.assertFalse(accepted['original_eligible_for_training'])
        self.assertFalse(accepted['gold']);self.assertFalse(accepted['reviewed'])
        self.assertEqual(accepted['annotation_status'],'user_accepted_ai_draft_not_independent_gold')
        vector=dict(zip(EXPANDED_ASPECT_NAMES,accepted['labels']))
        self.assertEqual(vector['price'],3);self.assertEqual(vector['skincare_texture'],1)
        self.assertEqual(vector['shipping'],0);self.assertEqual(vector['fabric'],IGNORE)
        self.assertEqual(vector['lipstick_texture'],IGNORE)

    def test_refuses_unresolved_or_changed_inputs(self):
        row,lineage=self.fixture();row['labels']['skin_reaction']='uncertain'
        with self.assertRaises(ValueError):normalize_expansion(row,lineage)
        row,lineage=self.fixture();row['content']='Changed text'
        with self.assertRaises(ValueError):normalize_expansion(row,lineage)
        row,lineage=self.fixture();row['gold']=True
        with self.assertRaises(ValueError):normalize_expansion(row,lineage)

if __name__=='__main__':unittest.main()
