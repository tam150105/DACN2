import unittest
from ai.skincare_error_audit import paired_cases, train_queue


class ErrorAuditTests(unittest.TestCase):
    def test_regressions_improvements_and_unknown(self):
        aspects = ['shipping', 'skin_reaction']
        rows = [{'id': str(i), 'text': 'x', 'source': 'lipstick', 'labels': [y, -100]} for i, y in enumerate([2, 1, 3, -100])]
        cases = paired_cases(rows, aspects, [[2, 0], [0, 0], [0, 0], [0, 0]], [[3, 0], [1, 0], [2, 0], [1, 0]])
        self.assertEqual([c['status'] for c in cases], ['regression', 'improvement', 'both_wrong'])

    def test_queue_preserves_unknown_and_has_bounded_controls(self):
        rows = [{'id': str(i), 'text': 'x', 'source': 'skincare', 'labels': [0, 0]} for i in range(200)]
        rows += [{'id': 'unknown', 'text': 'x', 'source': 'skincare', 'labels': [0, -100]}]
        queue = train_queue(rows, ['shipping', 'skin_reaction'])
        self.assertEqual(len(queue), 101)
        self.assertEqual(queue, train_queue(rows, ['shipping', 'skin_reaction']))
        self.assertTrue(all(r['proposed_label'] is None and not r['reviewed'] for r in queue))
        self.assertEqual(next(r for r in queue if r['id'] == 'unknown')['current_label'], -100)
        self.assertEqual(rows[-1]['labels'], [0, -100])


if __name__ == '__main__':
    unittest.main()
