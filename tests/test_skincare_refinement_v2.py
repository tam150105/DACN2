import unittest
from ai.prepare_skincare_pilot import ASPECTS
from ai.refine_skincare_5000_v2 import refine,repair_folded_false_positives


class AccentRefinementTests(unittest.TestCase):
    def row(self,text,values=None):
        labels=dict.fromkeys(ASPECTS,'not_mentioned');labels.update(values or {})
        return {'content':text,'labels':labels,'draft_method':'weak_preannotation','content_qc_flags':[]}

    def test_homographs_do_not_create_suitability_or_reaction(self):
        got,_=refine(self.row('Hộp nhỏ, dùng rất thích',{'skin_suitability':'uncertain','skin_reaction':'uncertain'}))
        self.assertEqual(got['skin_suitability'],'not_mentioned');self.assertEqual(got['skin_reaction'],'not_mentioned')
        got,_=repair_folded_false_positives(self.row('Dùng rất tốt',{'skin_reaction':'negative'}))
        self.assertEqual(got['skin_reaction'],'not_mentioned')
        got,_=repair_folded_false_positives(self.row('Dùng bị rát',{'skin_reaction':'negative'}))
        self.assertEqual(got['skin_reaction'],'negative')

    def test_scent_field_name_is_not_positive_evidence(self):
        got,_=repair_folded_false_positives(self.row('Hương thơm:không mùi',{'smell':'positive'}))
        self.assertEqual(got['smell'],'neutral')
        got,_=repair_folded_false_positives(self.row('Hương thơm:thơm nhẹ dễ chịu',{'smell':'positive'}))
        self.assertEqual(got['smell'],'positive')

    def test_direct_adjudication_and_qc_are_not_silently_auto_resolved(self):
        r=self.row('Không rõ nội dung',dict.fromkeys(ASPECTS,'uncertain'))
        r['content_qc_flags']=['possible_unrelated'];got,_=refine(r)
        self.assertEqual(set(got.values()),{'uncertain'})
        r['content_qc_flags']=[];r['draft_method']='assistant_direct_semantic_read'
        got,_=refine(r);self.assertEqual(set(got.values()),{'uncertain'})

if __name__=='__main__':unittest.main()
