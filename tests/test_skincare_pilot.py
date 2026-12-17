import unittest
from ai.prepare_skincare_pilot import category, band


class SkincarePilotRules(unittest.TestCase):
    def test_excludes_hair_conditioner_despite_duong_chat(self):
        self.assertEqual(category('Dầu xả bưởi Cocoon cung cấp dưỡng chất cho tóc'), 'outside_facial_scope')

    def test_excludes_body_sunscreen_serum(self):
        self.assertEqual(category('Serum chống nắng cơ thể Vaseline SPF50'), 'outside_facial_scope')

    def test_sunscreen_serum_is_sunscreen(self):
        self.assertEqual(category('Serum chống nắng Anessa Day Serum SPF50'), 'sunscreen')

    def test_mixed_bundle_needs_review(self):
        self.assertEqual(category('Bộ serum và kem dưỡng cấp ẩm'), 'other_or_mixed_skincare')

    def test_three_target_groups(self):
        self.assertEqual(category('Kem dưỡng ẩm phục hồi da mặt'), 'moisturizer')
        self.assertEqual(category('Tinh chất rau má cho da nhạy cảm'), 'serum')
        self.assertEqual(category('Sữa chống nắng Skin Aqua'), 'sunscreen')

    def test_rating_bands_are_not_sentiment_labels(self):
        self.assertEqual([band(x) for x in ['1','2','3','4','5','']],
                         ['low','low','middle','high','high','unknown'])


if __name__ == '__main__':
    unittest.main()
