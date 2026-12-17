import unittest
from ai.annotate_skincare35k_full import annotate, safe_decision
from ai.publish_skincare35k_annotation import apply_direct
from ai.skincare_teacher_draft import ASPECTS


def record(text, ident='test'):
    return {'pilot_id':ident,'content':text,'text_hash':'testhash',
            'labels':{a:'not_mentioned' for a in ASPECTS},'content_qc_flags':[],
            'reviewed':False,'gold':False,'eligible_for_training':False}


class FullPassTest(unittest.TestCase):
    def test_folded_words_do_not_create_sentiment(self):
        self.assertNotEqual(safe_decision(record('Đóng gói hàng chỉn chu, kem thoa ráo nhanh.'),'packing')[0],'negative')
        self.assertNotEqual(safe_decision(record('Mùi hương:hơi có mùi cồn nhẹ.'),'smell')[0],'negative')
        self.assertEqual(safe_decision(record('Hương thơm:ko biết'),'smell')[0],'neutral')
        self.assertEqual(safe_decision(record('Giao hàng nhanh chóng.'),'price')[0],'not_mentioned')
        self.assertEqual(safe_decision(record('Kem chống nắng tốt.'),'smell')[0],'not_mentioned')

    def test_tolerance_negation_and_no_cross_aspect_inference(self):
        self.assertEqual(safe_decision(record('Mình dùng ko bị kích ứng.'),'skin_reaction')[0],'positive')
        self.assertEqual(annotate(record('Mình dùng bị kích ứng'))['labels']['skin_suitability'],'not_mentioned')

    def test_every_cell_auditable_never_autoaccepted(self):
        r=annotate(record('Mới dùng chưa biết hiệu quả, phải dùng thêm.'))
        self.assertEqual(len(r['annotation_ledger']),8)
        self.assertEqual(set(r['labels']),set(ASPECTS))
        for a,v in r['labels'].items():
            if v=='uncertain':self.assertEqual(r['inspection_codes'][a],-100)
        for k in ('gold','reviewed','eligible_for_training','direct_semantic_review'):
            self.assertFalse(r[k])

    def test_excluded_content_masks_all_cells(self):
        r=annotate(record('Copied uniform message','SKIN-35K-04048'))
        self.assertEqual(r['content_disposition'],'exclude_from_training')
        self.assertEqual(set(r['inspection_codes'].values()),{-100})

    def test_direct_decision_requires_same_text_and_explicit_scope(self):
        r=annotate(record('Mùi thơm nhẹ'))
        d={'pilot_id':'test','content':r['content'],'aspect':'smell','after':'positive','note':'Read full text'}
        out=apply_direct([r],[d])[0]
        self.assertEqual(out['labels']['smell'],'positive')
        self.assertEqual(len(out['assistant_direct_target_reviews']),1)
        self.assertFalse(out['gold'])
        with self.assertRaises(ValueError):apply_direct([r],[{**d,'content':'changed text'}])


if __name__=='__main__':unittest.main()
