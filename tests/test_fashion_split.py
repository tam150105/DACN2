import unittest
from ai.combined_data import record
from ai.fashion_split import grouped_fashion_split, shingles


def fixture(text, identifier, source='fashionreviews', split='train'):
    return record(text,source,'fashion',split,{'size_fit':3},identifier,{})


class FashionSplitTests(unittest.TestCase):
    def data(self):
        rows = [fixture(f'word{i} item{i} unique{i}',str(i)) for i in range(50)]
        return {'train':rows,'validation':[],'test':[]}

    def test_groups_reproducible_no_row_loss_no_mutation(self):
        parts = self.data()
        sentence = ' '.join(f'token{i}' for i in range(30))
        parts['train'].extend([fixture(sentence,'near_a'),fixture(sentence+' extra','near_b')])
        output,report,members,_ = grouped_fashion_split(parts)
        self.assertEqual(sum(map(len,output.values())),52)
        assigned = {r['id']:(r['split'],r['group_id']) for r in members}
        self.assertEqual(assigned['near_a'],assigned['near_b'])
        self.assertTrue(all(r['split']=='train' for r in parts['train']))
        reversed_parts = dict(parts,train=list(reversed(parts['train'])))
        again = grouped_fashion_split(reversed_parts)[2]
        self.assertEqual(assigned,{r['id']:(r['split'],r['group_id']) for r in again})
        self.assertTrue(all(report['fashion_counts'][s]>0 for s in output))

    def test_cross_source_near_match_pinned_to_holdout(self):
        parts = self.data()
        sentence = ' '.join(f'token{i}' for i in range(30))
        parts['train'].append(fixture(sentence,'fashion-near'))
        anchor = fixture(sentence+' extra','official','vicloabsa','test')
        parts['test'].append(anchor)
        output,report,_,_ = grouped_fashion_split(parts)
        self.assertTrue(any(r['id']=='fashion-near' for r in output['test']))
        self.assertIn(anchor,output['test'])
        self.assertEqual(report['pinned_to_fixed_benchmarks']['test'],1)

    def test_multisplit_anchors_exclude_fashion_not_move_benchmarks(self):
        parts = self.data()
        sentence = ' '.join(f'token{i}' for i in range(30))
        parts['train'].append(fixture(sentence,'remove'))
        parts['validation'].append(fixture(sentence+' one','val','vicloabsa','validation'))
        parts['test'].append(fixture(sentence+' two','test','vicloabsa','test'))
        output,report,_,excluded = grouped_fashion_split(parts)
        self.assertEqual(excluded[0]['id'],'remove')
        self.assertFalse(any(r['id']=='remove' for rows in output.values() for r in rows))
        self.assertEqual(report['excluded_fashion_rows'],1)

    def test_prefix_join_matches_bruteforce_components(self):
        parts = self.data()
        sentence = ' '.join(f'token{i}' for i in range(30))
        parts['train'].extend(fixture(sentence+' '+(' '.join(['extra']*i)),f'near{i}') for i in range(1,8))
        output,_,members,_ = grouped_fashion_split(parts)
        group = {r['id']:r['group_id'] for r in members}
        for a in parts['train']:
            for b in parts['train']:
                x,y=shingles(a['text']),shingles(b['text'])
                if len(x&y)/len(x|y)>=.85:
                    self.assertEqual(group[a['id']],group[b['id']])


if __name__=='__main__':
    unittest.main()
