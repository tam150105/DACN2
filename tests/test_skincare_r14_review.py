import json
import unittest
from pathlib import Path
from ai.review_skincare_r14 import pending_effect_proposal

ROOT=Path(__file__).resolve().parents[1]

def read(path):
    return [json.loads(l) for l in path.read_text(encoding='utf-8').splitlines()]

class SkincareR14ReviewTest(unittest.TestCase):
    def test_narrow_rule_does_not_invent_absence_or_observed_efficacy(self):
        self.assertIsNone(pending_effect_proposal('Sản phẩm tốt, giao nhanh, mong sẽ hợp da.'))
        self.assertIsNone(pending_effect_proposal('Chưa biết hiệu quả nhưng dùng xong thấy mờ thâm rõ.'))
        self.assertIsNone(pending_effect_proposal('Dùng loại cũ tốt, loại mới chưa biết hiệu quả.'))
        self.assertIsNone(pending_effect_proposal('Dành cho da:chưa biết Mùi hương:không mùi Công dụng:chống nắng'))
        self.assertEqual(pending_effect_proposal('Mới dùng chưa biết hiệu quả thế nào')['label'],'neutral')

    def test_revision_preserves_text_and_every_nonreviewed_label(self):
        folder=ROOT/'data/processed/skincare_15000_adjudicated_r14_20261025'
        rows=read(folder/'context_15000.jsonl')
        old={r['pilot_id']:r for r in read(ROOT/'data/processed/skincare_15000_adjudicated_r13_20261025/context_15000.jsonl')}
        changes={(r['pilot_id'],r['aspect']) for r in read(folder/'direct_cell_reviews.jsonl')+read(folder/'pending_effect_proposals.jsonl')}
        self.assertEqual(len(rows),15000);self.assertEqual(len({r['pilot_id'] for r in rows}),15000)
        for r in rows:
            prior=old[r['pilot_id']]
            self.assertEqual((r['content'],r['text_hash']),(prior['content'],prior['text_hash']))
            self.assertFalse(r['gold']);self.assertFalse(r['reviewed']);self.assertFalse(r['eligible_for_training'])
            for aspect,label in r['labels'].items():
                if (r['pilot_id'],aspect) not in changes:self.assertEqual(label,prior['labels'][aspect])
                code=r['inspection_codes'][aspect]
                if label=='uncertain' or r['excluded_pending_content_review']:self.assertEqual(code,-100)
                else:self.assertIn(code,range(4))
        self.assertEqual(sum(r['excluded_pending_content_review'] for r in rows),212)

    def test_rare_labels_and_disagreements_logged_without_changing_gold(self):
        audit=ROOT/'artifacts/skincare_r14_review_20261025'
        sample=read(audit/'known_label_audit_64.jsonl')
        self.assertEqual(len(sample),64)
        self.assertEqual(len({(x['aspect'],x['before']) for x in sample}),32)
        new=ROOT/'data/processed/skincare_15000_adjudicated_r14_20261025'
        records={r['pilot_id']:r for r in read(new/'context_15000.jsonl')}
        self.assertEqual(records['SKIN-20K-12705']['labels']['skin_suitability'],'neutral')
        self.assertEqual(records['SKIN-20K-01220']['labels']['price'],'uncertain')
        report=json.loads((new/'report.json').read_text(encoding='utf-8'))
        self.assertEqual(report['distinct_reviews_directly_read'],375)
        self.assertEqual(report['known_label_pre_correction_disagreements'],6)
        self.assertFalse(report['training_started'])

if __name__=='__main__':unittest.main()
