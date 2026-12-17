import unittest
from ai.resolve_skincare_15000 import resolve,ASPECTS

def row(text,flags=None):
    return {'content':text,'labels':{a:'uncertain' for a in ASPECTS},'content_qc_flags':flags or []}

class ResolverTests(unittest.TestCase):
    def test_lexical_lookalikes_do_not_erase_real_price(self):
        r=resolve(row('Giá cả hợp lý, dùng kết hợp toner. Dành cho da hỗn hợp.'))
        self.assertEqual(r['labels']['skin_suitability'],'not_mentioned')
        self.assertEqual(r['labels']['price'],'positive')
        r=resolve(row('Phù hợp với giá tiền'))
        self.assertEqual(r['labels']['price'],'positive')
        self.assertEqual(r['labels']['skin_suitability'],'not_mentioned')

    def test_negation_and_mixed(self):
        self.assertEqual(resolve(row('Hộp không bị móp méo'))['labels']['packing'],'positive')
        self.assertEqual(resolve(row('Hộp móp méo, đóng gói không cẩn thận'))['labels']['packing'],'negative')
        self.assertEqual(resolve(row('Mùi hương: chưa dùng, nhưng mùi hắc khó chịu và thơm.'))['labels']['smell'],'uncertain')

    def test_gift_does_not_blank_main_product(self):
        r=resolve(row('Dưỡng ẩm tốt. Được tặng thêm hai miếng mặt nạ. Giao hàng nhanh.', ['scope_or_referent']))
        self.assertEqual(r['labels']['skincare_effectiveness'],'positive')
        self.assertEqual(r['labels']['shipping'],'positive')

    def test_actual_comparison_stays_uncertain(self):
        r=resolve(row('Sữa rửa mặt rất thơm, còn kem dưỡng không có mùi.', ['scope_or_referent']))
        self.assertEqual(r['labels']['smell'],'uncertain')

    def test_no_automatic_confirmation_or_known_label_overwrite(self):
        r=row('Giao hàng nhanh.')
        r['labels']['shipping']='negative'
        output=resolve(r)
        self.assertEqual(output['labels']['shipping'],'negative')
        self.assertFalse(output['reviewed'])
        self.assertFalse(output['gold'])
        self.assertFalse(output['eligible_for_training'])

    def test_scent_descriptions_and_price_wishes(self):
        self.assertEqual(resolve(row('Mùi hương:không Công dụng:dưỡng ẩm'))['labels']['smell'],'neutral')
        self.assertEqual(resolve(row('Chúc shop buôn may bán đắt'))['labels']['price'],'not_mentioned')
        self.assertEqual(resolve(row('Mùi hương:de chiu'))['labels']['smell'],'positive')

if __name__=='__main__':unittest.main()
