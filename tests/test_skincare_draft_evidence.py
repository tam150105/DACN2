import unittest
from ai.prepare_skincare_pilot import ASPECTS
from ai.skincare_draft_evidence import evidence_suggestions


class EvidenceDraftTests(unittest.TestCase):
    def suggest(self,text,flags=None):
        details={a:{'suggested_class':'not_mentioned','score':.95} for a in ASPECTS}
        return evidence_suggestions(text,details,flags or [])[0]

    def test_negative_and_negated_reaction_are_not_confused(self):
        self.assertEqual(self.suggest('Bôi thấy rát')['skin_reaction'],'negative')
        self.assertEqual(self.suggest('Bôi không bị rát')['skin_reaction'],'positive')
        self.assertEqual(self.suggest('Dùng không bị kích ứng')['skin_reaction'],'positive')
        self.assertEqual(self.suggest('Da mình đang bị mụn')['skin_reaction'],'uncertain')

    def test_absence_type_and_design_do_not_invent_sentiment(self):
        self.assertEqual(self.suggest('Mình da dầu')['skin_suitability'],'not_mentioned')
        self.assertEqual(self.suggest('Vòi bơm bị kẹt')['packing'],'not_mentioned')
        self.assertEqual(self.suggest('Không có mùi')['smell'],'neutral')
        self.assertEqual(self.suggest('Kem dạng gel')['skincare_texture'],'neutral')
        self.assertNotEqual(self.suggest('Giá 200k')['price'],'positive')

    def test_mixed_not_used_and_qc_abstain(self):
        self.assertEqual(self.suggest('Thấm nhanh nhưng hơi dính nhẹ')['skincare_texture'],'uncertain')
        self.assertEqual(self.suggest('Công dụng: dưỡng ẩm tốt nhưng chưa dùng')['skincare_effectiveness'],'uncertain')
        self.assertEqual(set(self.suggest('Chất vải áo tốt',['possibly_unrelated']).values()),{'uncertain'})
        self.assertEqual(set(self.suggest('Vắc xin nguồn gốc rõ ràng').values()),{'uncertain'})

    def test_shipping_and_packing_use_separate_evidence(self):
        got=self.suggest('Giao hàng chậm nhưng bọc chống sốc rất kỹ')
        self.assertEqual(got['shipping'],'negative')
        self.assertEqual(got['packing'],'positive')

    def test_word_boundaries_and_negated_suitability(self):
        self.assertEqual(self.suggest('Giao hàng nhanh, sản phẩm tốt')['price'],'not_mentioned')
        self.assertEqual(self.suggest('Hộp không có tem')['packing'],'uncertain')
        self.assertEqual(self.suggest('Shop đóng gói kỹ kem còn nguyên, hàng quốc tế')['packing'],'positive')
        self.assertEqual(self.suggest('Không phù hợp da mình')['skin_suitability'],'negative')
        self.assertNotEqual(self.suggest('Mùi hơi nồng')['smell'],'positive')

if __name__=='__main__':unittest.main()
