import unittest
from ai.revise_skincare_15000 import propose, ASPECTS


class EvidenceRevisionTests(unittest.TestCase):
    def labels(self,text,flags=None):
        labels,evidence,reasons=propose({'content':text,'content_qc_flags':flags or []})
        self.assertEqual(set(labels),set(ASPECTS))
        self.assertEqual(set(evidence),set(ASPECTS))
        return labels

    def test_explicit_observed_effect(self):
        self.assertEqual(self.labels('Có tác dụng, đã sáng hơn')['skincare_effectiveness'],'positive')
        self.assertEqual(self.labels('Da dầu dùng thấy không bị bết rít cũng kiềm dầu nữa')['skincare_effectiveness'],'positive')

    def test_negation(self):
        labels=self.labels('Không bị bết rít, không gây kích ứng. Không có tác dụng.')
        self.assertEqual(labels['skincare_texture'],'positive')
        self.assertEqual(labels['skin_reaction'],'positive')
        self.assertEqual(labels['skincare_effectiveness'],'negative')
        self.assertEqual(self.labels('Không hợp với da mình')['skin_suitability'],'negative')

    def test_hopes_are_not_experience(self):
        self.assertEqual(self.labels('Hy vọng hợp da')['skin_suitability'],'neutral')
        self.assertNotEqual(self.labels('Hy vọng có tác dụng')['skincare_effectiveness'],'positive')
        self.assertEqual(self.labels('Chưa dùng, kem dưỡng ẩm tốt')['skincare_effectiveness'],'uncertain')

    def test_homographs_and_fields(self):
        labels=self.labels('Hộp rất đẹp, đánh giá năm sao. Dành cho da: da dầu.')
        for a in ['skin_reaction','skin_suitability','price']:
            self.assertEqual(labels[a],'not_mentioned')
        self.assertEqual(self.labels('Hương thơm: không mùi')['smell'],'neutral')
        self.assertEqual(self.labels('Chất kem mịn, mát. Chưa đánh giá được công dụng.')['skincare_texture'],'positive')

    def test_mixed_not_forced_neutral(self):
        self.assertEqual(self.labels('Giá rẻ nhưng đắt hơn lần trước')['price'],'uncertain')

    def test_product_reference_blocks_only_product_claims(self):
        labels=self.labels('Kem dưỡng ẩm tốt, mua kèm sữa rửa mặt, giao hàng nhanh, đóng gói cẩn thận.', ['scope_or_referent'])
        self.assertEqual(labels['skincare_effectiveness'],'uncertain')
        self.assertEqual(labels['shipping'],'positive')
        self.assertEqual(labels['packing'],'positive')

    def test_global_qc_not_all_absent(self):
        self.assertEqual(set(self.labels('Liên hệ zalo mua hàng giá rẻ',['contact_or_resale']).values()),{'uncertain'})

    def test_generic_praise_does_not_prove_effect(self):
        self.assertEqual(self.labels('Sản phẩm tốt. Rất hài lòng.')['skincare_effectiveness'],'not_mentioned')
        self.assertEqual(self.labels('Công dụng: dưỡng trắng da')['skincare_effectiveness'],'neutral')

if __name__=='__main__':unittest.main()
