import json
import unittest
from pathlib import Path
from ai.review_skincare_full_pass_r15 import decision

ROOT=Path(__file__).resolve().parents[1]
def read(path):return [json.loads(l) for l in path.read_text(encoding='utf-8').splitlines()]

class FullPassTest(unittest.TestCase):
    def test_scope_negation_and_diacritic_safety(self):
        self.assertNotEqual(decision({'content':'Dùng rất thích, không bị bí da hay lên mụn.'},'skin_reaction')[0],'negative')
        self.assertNotEqual(decision({'content':'Kem chống nắng thấm tốt, da vẫn ẩm.'},'skincare_effectiveness')[0],'negative')
        self.assertEqual(decision({'content':'Dùng không có tác dụng gì.'},'skincare_effectiveness')[0],'negative')
        self.assertEqual(decision({'content':'Mùi hương:dịu nhẹ Da dầu mụn dưỡng ẩm tốt.'},'smell')[0],'uncertain')
        self.assertNotEqual(decision({'content':'Làm đẹp:da kích ứng mẩn đỏ treatment Lợi ích:cấp ẩm.'},'skin_reaction')[0],'negative')

    def test_every_pending_cell_has_exactly_one_final_pass_decision(self):
        old=ROOT/'data/processed/skincare_15000_adjudicated_r14_20261025'
        new=ROOT/'data/processed/skincare_15000_adjudicated_r15_20261025'
        queue=read(old/'cell_review_queue.jsonl')
        expected={(r['pilot_id'],a) for r in queue for a,v in r['labels'].items() if v=='uncertain'}
        ledger=read(new/'full_pass_cell_ledger.jsonl');actual=[(r['pilot_id'],r['aspect']) for r in ledger]
        self.assertEqual(len(actual),4349);self.assertEqual(set(actual),expected)
        self.assertEqual(len(actual),len(set(actual)))
        row_ledger=read(new/'full_pass_row_ledger.jsonl')
        self.assertEqual(len(row_ledger),3651);self.assertTrue(all(r['pass_complete'] for r in row_ledger))
        self.assertTrue(all(r['reason'] and r['decision_status'] for r in ledger))

    def test_identity_known_labels_provenance_and_loss_masks(self):
        old={r['pilot_id']:r for r in read(ROOT/'data/processed/skincare_15000_adjudicated_r14_20261025/context_15000.jsonl')}
        new=ROOT/'data/processed/skincare_15000_adjudicated_r15_20261025'
        rows=read(new/'context_15000.jsonl')
        self.assertEqual(len(rows),15000)
        for r in rows:
            prior=old[r['pilot_id']]
            self.assertEqual((r['content'],r['text_hash']),(prior['content'],prior['text_hash']))
            for a,v in prior['labels'].items():
                if v!='uncertain':self.assertEqual(v,r['labels'][a])
                if r['excluded_pending_content_review'] or r['labels'][a]=='uncertain':self.assertEqual(r['inspection_codes'][a],-100)
            self.assertFalse(r['gold']);self.assertFalse(r['reviewed']);self.assertFalse(r['eligible_for_training'])
        self.assertEqual(len({r['pilot_id'] for r in rows}),15000)
        report=json.loads((new/'report.json').read_text(encoding='utf-8'))
        self.assertEqual(report['unprocessed_queue_rows'],0)
        self.assertEqual(report['newly_labeled_cells'],2012)
        self.assertFalse(report['training_started'])

if __name__=='__main__':unittest.main()
