import unittest
from ai.combined_data import (ASPECT_NAMES, IGNORE, fashion_record, viclo_record,
                             lipstick_record, protect_splits, record, smoke_subset)


class CombinedTests(unittest.TestCase):
    def test_smoke_test_covers_both_domains_even_when_sorted_by_source(self):
        rows = [{'source': source, 'industry': industry}
                for source, industry in [('vicloabsa', 'fashion'), ('lipstick', 'beauty')]
                for _ in range(100)]
        subset = smoke_subset(rows, ('vicloabsa', 'lipstick'))
        self.assertEqual(len(subset), 32)
        self.assertEqual(sum(row['industry'] == 'fashion' for row in subset), 16)
        self.assertEqual(sum(row['industry'] == 'beauty' for row in subset), 16)

    def test_missing_category_is_masked_not_absent(self):
        item = viclo_record({'comment': 'Vải đẹp', 'aspect-sentiment': [[0, 7, 'Material#positive']]}, 'train', '1')
        self.assertEqual(item['labels'][ASPECT_NAMES.index('fabric')], 3)
        self.assertEqual(item['labels'][ASPECT_NAMES.index('size_fit')], IGNORE)
        self.assertEqual(item['labels'][ASPECT_NAMES.index('price')], 0)

    def test_mixed_span_is_masked(self):
        item = viclo_record({'comment': 'Vải mềm nhưng mỏng', 'aspect-sentiment':
                             [[0, 7, 'Material#positive'], [8, 18, 'Material#negative']]}, 'train', '1')
        self.assertEqual(item['labels'][ASPECT_NAMES.index('fabric')], IGNORE)

    def test_cross_source_holdout_protection(self):
        items = [record('Áo đẹp', 'fashionreviews', 'fashion', 'train', {'price': 3}, '1', {}),
                 record(' ÁO ĐẸP ', 'vicloabsa', 'fashion', 'validation', {'price': 3}, '2', {}),
                 record('áo đẹp', 'lipstick', 'beauty', 'test', {'price': 3}, '3', {})]
        retained, stats = protect_splits(items)
        self.assertEqual(len(retained), 1)
        self.assertEqual(retained[0]['split'], 'test')
        self.assertEqual(stats['removed_holdout_overlap'], 2)

    def test_conflict_stays_masked_after_third_duplicate(self):
        items = [record('Giá ổn', 'vicloabsa', 'fashion', 'train', {'price': value, 'fabric': 0}, str(value), {}) for value in (1, 3, 1)]
        retained, _ = protect_splits(items)
        self.assertEqual(retained[0]['labels'][ASPECT_NAMES.index('price')], IGNORE)


if __name__ == '__main__':
    unittest.main()
