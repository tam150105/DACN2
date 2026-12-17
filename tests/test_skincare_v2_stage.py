import unittest
from ai.prepare_skincare_v2_stage import vector, NEW_HEADS, NearIndex

OLD = ['fabric','fashion_style','fashion_design','size_fit','price','service_combined',
       'general_product','lipstick_colour','lipstick_texture','smell','staying_power','shipping','packing']
LABELS = {a:'not_mentioned' for a in ['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction','smell','price','packing','shipping']}


class SkincareV2Stage(unittest.TestCase):
    def test_semantic_mapping_and_named_head_order(self):
        labels = {**LABELS, 'skincare_texture':'positive', 'price':'negative', 'smell':'neutral'}
        result = vector(labels, OLD + NEW_HEADS)
        self.assertEqual(result[OLD.index('price')], 1)
        self.assertEqual(result[OLD.index('smell')], 2)
        self.assertEqual(result[13], 3)
        self.assertEqual(result[14:], [0,0,0])

    def test_absent_old_domain_heads_are_unknown_not_negative_examples(self):
        result = vector(LABELS, OLD + NEW_HEADS)
        self.assertEqual(result[0], -100)
        self.assertEqual(result[8], -100)  # lipstick texture != skincare texture
        self.assertEqual(result.count(-100), 9)

    def test_uncertain_is_masked_and_not_turned_into_neutral(self):
        result = vector({**LABELS, 'skincare_effectiveness':'uncertain'}, OLD + NEW_HEADS)
        self.assertEqual(result[14], -100)

    def test_numeric_source_labels_and_missing_annotations_are_rejected(self):
        with self.assertRaises(ValueError):
            vector({**LABELS, 'smell':0}, OLD + NEW_HEADS)
        with self.assertRaises(ValueError):
            vector({k:v for k,v in LABELS.items() if k != 'smell'}, OLD + NEW_HEADS)

    def test_near_duplicate_guard_uses_whole_sets_not_single_cue(self):
        index = NearIndex()
        index.add({'kem','tham','nhanh','khong','bet','mui','thom','gia','re','tot'})
        self.assertTrue(index.close({'kem','tham','nhanh','khong','bet','mui','thom','gia','re','tot','nhe'}))
        self.assertFalse(index.close({'kem','tham','cham','mui','hoi','gia','dat'}))


if __name__ == '__main__':
    unittest.main()
