import unittest
from ai.repair_skincare_r8 import repair,split_fields,normal

def labels(text):return repair({'content':text})['labels']

class ContextTests(unittest.TestCase):
    def test_metadata_is_not_observed_effect(self):
        r=labels('Công dụng:giảm mụn, sáng da Mùi hương:thơm nhẹ Dành cho da:dầu')
        self.assertEqual(r['skincare_effectiveness'],'neutral')
        self.assertEqual(r['smell'],'positive')
        self.assertEqual(r['skin_suitability'],'not_mentioned')

    def test_field_then_real_body(self):
        self.assertEqual(labels('Công dụng:dưỡng ẩm Dành cho da:mọi loại da Mình dùng thấy da sáng hơn')['skincare_effectiveness'],'positive')
        self.assertEqual(labels('Công dụng:dưỡng ẩm Dành cho da:dầu Dùng thấy da mềm hơn')['skincare_effectiveness'],'positive')

    def test_observed_effect_not_blanket_neutral(self):
        self.assertEqual(labels('Da có cải thiện sau khi dùng, cấp ẩm tốt')['skincare_effectiveness'],'positive')
        self.assertEqual(labels('Dùng 1 tháng không thấy hiệu quả gì cả')['skincare_effectiveness'],'negative')

    def test_negated_reaction(self):
        self.assertEqual(labels('Dùng không bị kích ứng')['skin_reaction'],'positive')
        self.assertEqual(labels('Da mình dễ bị kích ứng nhưng xài sản phẩm này thì không có')['skin_reaction'],'positive')
        self.assertEqual(labels('Mình xài bị nổi mụn sau 1 đêm')['skin_reaction'],'negative')

    def test_reference_and_sarcasm(self):
        r=labels('Trải nghiệm vô cùng tệ, giảm thâm thì lâu, đẩy mụn lên kinh khủng, thế mà lại bảo hợp cho da mụn')
        self.assertEqual(r['skin_reaction'],'negative')
        self.assertNotEqual(r['skin_suitability'],'positive')
        self.assertEqual(labels('Mình ko hợp với các sản phẩm khác chỉ duy nhất loại này')['skin_suitability'],'positive')

    def test_hope_not_actual_fit(self):
        self.assertEqual(labels('Mình chưa dùng, hy vọng hợp da')['skin_suitability'],'neutral')
        self.assertEqual(labels('Chưa biết có hợp không')['skin_suitability'],'neutral')

    def test_mixed_kept_unknown(self):
        self.assertEqual(labels('Dưỡng ẩm tốt nhưng không thấy sáng da')['skincare_effectiveness'],'uncertain')

    def test_design_is_not_shipping_packing(self):
        r=labels('Bao bì:đẹp Thiết kế:chai có vòi bơm tiện lợi')
        self.assertEqual(r['packing'],'not_mentioned')
        self.assertEqual(labels('Đóng gói sơ sài, hộp bị móp méo')['packing'],'negative')

    def test_qc_body_overrides_good_form_headers(self):
        for body in ['Chúng tôi sử dụng cookie trên trang web này để cá nhân hóa quảng cáo.',
                     'Võ Nguyên Giáp là vị Tổng tư lệnh quân đội nhân dân Việt Nam.',
                     'tặng mọi người bài thơ chúc con trọn vẹn đường đời',
                     'mua dc áo này thay đổi phong phú tủ đồ']:
            r=repair({'content':'Công dụng:ok Mùi hương:ok '+body})
            self.assertTrue(r['excluded_pending_content_review'],body)
            self.assertEqual(set(r['labels'].values()),{'uncertain'})

    def test_generic_praise_not_effect(self):
        self.assertEqual(labels('Sản phẩm tốt. Rất hài lòng. Giao hàng nhanh')['skincare_effectiveness'],'not_mentioned')

    def test_field_lexer_does_not_swallow_shipping_body(self):
        r=labels('Mùi hương:thơm Dành cho da:khô Đóng gói cẩn thận, mùi dễ chịu')
        self.assertEqual(r['packing'],'positive')
        self.assertEqual(labels('Mùi hương:thơm Dành cho da:xinh Đã nhận được hàng')['shipping'],'neutral')

    def test_form_name_fragrance_does_not_imply_praise(self):
        self.assertEqual(labels('Hương thơm:Không mùi')['smell'],'neutral')
        self.assertEqual(labels('Hiệu quả dưỡng ẩm:tốt')['skincare_effectiveness'],'positive')

    def test_negated_packing_praise_is_negative(self):
        self.assertEqual(labels('Đóng gói k cẩn thận, giao hàng nhanh')['packing'],'negative')
        self.assertNotEqual(labels('Săn sale nhưng ko hời lắm')['price'],'positive')

    def test_additional_content_failures_are_flagged(self):
        for t in ['30k/bộ Xả hết bộ cotton mỏng Sz 8 tháng đến 5 tuổi Trai gái nhiều mẫu',
                  'Dành cho da:dầu Quần đẹp giao nhanh, mình lấy size s',
                  'Khách hàng tuyệt vời lắm, các shop cứ yên tâm bán hàng nhé']:
            self.assertTrue(repair({'content':t})['excluded_pending_content_review'],t)

if __name__=='__main__':unittest.main()
