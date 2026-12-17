import unittest
from collections import Counter
from ai.source_sampling import SourceCoverageSampler


class SourceCoverageTests(unittest.TestCase):
    def test_each_anchor_row_once_and_balanced_replay(self):
        rows=[{'source':s} for s,n in [('skincare',5),('large',19),('small',3)] for _ in range(n)]
        sampler=SourceCoverageSampler(rows)
        indices=list(sampler)
        self.assertEqual(len(indices),15)
        self.assertEqual(Counter(rows[i]['source'] for i in indices),{'skincare':5,'large':5,'small':5})
        self.assertEqual(Counter(i for i in indices if rows[i]['source']=='skincare'),Counter(range(5)))
        self.assertEqual(len({i for i in indices if rows[i]['source']=='small'}),3)
        self.assertEqual(len({i for i in indices if rows[i]['source']=='large'}),5)
        self.assertEqual(indices,list(SourceCoverageSampler(rows)))
        sampler.set_epoch(1);self.assertNotEqual(indices,list(sampler))

    def test_missing_anchor_fails(self):
        with self.assertRaises(ValueError):SourceCoverageSampler([{'source':'legacy'}])
