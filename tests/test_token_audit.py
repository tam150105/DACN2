import unittest
from ai.token_audit import audit_lengths, recommend_length


class TokenAuditTests(unittest.TestCase):
    def test_special_tokens_boundary_and_small_source_not_hidden(self):
        class Tokenizer:
            def __call__(self, texts, **kwargs):
                assert kwargs['truncation'] is False
                assert kwargs['padding'] is False
                assert kwargs['add_special_tokens'] is True
                return {'input_ids': [[0] * (int(t) + 2) for t in texts]}
        def row(n, source):
            return dict(text=str(n), source=source, industry='fashion')
        parts = {'train': [row(254, 'large')] * 200 + [row(298, 'small')],
                 'validation': [row(100, 'large'), row(298, 'small')]}
        report = audit_lengths(parts, Tokenizer(), batch_size=17)
        large = next(r for r in report if r['split']=='train' and r['group']=='large')
        self.assertEqual(large['truncated_count_256'], 0)
        self.assertEqual(large['max_tokens'], 256)
        self.assertEqual(recommend_length(report), (384, True))

    def test_over_budget_and_test_split_rejected(self):
        report = [dict(group_type='source', truncated_pct_256=3,
                       truncated_pct_384=2, truncated_pct_512=1.5)]
        self.assertEqual(recommend_length(report), (512, False))
        with self.assertRaises(ValueError):
            audit_lengths({'test': []}, None)


if __name__ == '__main__':
    unittest.main()
