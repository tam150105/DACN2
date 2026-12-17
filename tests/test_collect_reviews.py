import json
import tempfile
import unittest
from pathlib import Path

from ai.collect_reviews import CollectionStopped, collect, product_ids


class CollectorTests(unittest.TestCase):
    def test_product_links(self):
        self.assertEqual(product_ids('https://shopee.vn/ao-i.123.456?extra=1'), ('123', '456'))
        self.assertEqual(product_ids('https://shopee.vn/product/123/456'), ('123', '456'))
        for link in ['https://shopee.vn.evil.com/ao-i.123.456', 'https://s.shopee.vn/xyz']:
            with self.assertRaises(ValueError):
                product_ids(link)

    def test_dedup_public_overlap_and_no_fabricated_labels(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            snapshot = root/'public'
            snapshot.mkdir()
            for split in ('train', 'validation', 'test'):
                (snapshot/f'{split}.jsonl').write_text(json.dumps({'text': 'existing'})+'\n', encoding='utf-8')
            ratings = [{'cmtid': i, 'comment': text, 'author_username': 'private'}
                       for i, text in enumerate(['existing', '', 'new', 'new', 'another'])]
            report = collect([{'url': 'https://shopee.vn/product/1/2', 'industry': 'fashion',
                                'product_name': 'shirt'}], root/'out', snapshot=snapshot,
                             max_pages=1, request_json=lambda _: {'data': {'ratings': ratings}},
                             robots_check=lambda: 3, sleep=lambda _: None)
            self.assertEqual(report['counts'], {'fashion': 2})
            self.assertEqual(report['excluded_public'], 1)
            self.assertEqual(report['duplicates'], 1)
            self.assertFalse(report['targets_met'])
            content = (root/'out/reviews_unlabeled.jsonl').read_text()
            self.assertNotIn('private', content)
            self.assertNotIn('labels', json.loads(content.splitlines()[0]))

    def test_block_stops_without_retry_and_preserves_report(self):
        with tempfile.TemporaryDirectory() as temp:
            calls = []
            def blocked(url):
                calls.append(url)
                return {'error': 90309999}
            output = Path(temp)/'out'
            with self.assertRaises(CollectionStopped):
                collect([{'url': 'https://shopee.vn/product/1/2', 'industry': 'beauty',
                          'product_name': 'lipstick'}], output, request_json=blocked,
                        robots_check=lambda: 3, sleep=lambda _: None)
            self.assertEqual(len(calls), 1)
            self.assertEqual(json.loads((output/'collection_report.json').read_text())['status'], 'stopped')


if __name__ == '__main__':
    unittest.main()
