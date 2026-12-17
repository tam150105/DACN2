import random
import unittest
from ai.prepare_skincare_evaluation import PrefixNearIndex, triage
from ai.prepare_skincare_pilot import tokens


class EvaluationPreparationTests(unittest.TestCase):
    def test_prefix_filter_matches_brute_force(self):
        rng = random.Random(42)
        universe = [f't{i}' for i in range(80)]
        records = [{'content': ' '.join(rng.sample(universe, rng.randint(4, 60)))} for _ in range(150)]
        index = PrefixNearIndex(records)
        queries = [set(s) for s in index.sets]
        for original in index.sets:
            mutated = set(original)
            if len(mutated) > 10:
                mutated.pop()
            queries.append(mutated)
        for query in queries:
            expected = {i for i, other in enumerate(index.sets) if 10*len(query & other) >= 9*len(query | other)}
            self.assertEqual(set(index.find(query)), expected)

    def test_triage_does_not_assign_sentiment(self):
        self.assertEqual(triage('Mình pass giá rẻ liên hệ zalo nhé'), 'contact_or_resale_hint')
        self.assertEqual(triage(''), 'short_empty_or_encoding')
        self.assertIsNone(triage('Dùng hơi rát nhưng thấm nhanh và không nhờn rít'))


if __name__ == '__main__':
    unittest.main()
