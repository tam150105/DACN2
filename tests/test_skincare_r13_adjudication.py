import json
import unittest
from pathlib import Path
from ai.finalize_skincare_r13 import absence_needs_review

ROOT=Path(__file__).resolve().parents[1]

class R13AdjudicationTests(unittest.TestCase):
    def test_field_evidence_prevents_absence_default(self):
        self.assertTrue(absence_needs_review({'content':'Mùi hương:dịu nhẹ','r8_fields':[['mùi hương','dịu nhẹ']]},'smell'))
        self.assertTrue(absence_needs_review({'content':'săn flashsale','r8_fields':[]},'price'))
        self.assertFalse(absence_needs_review({'content':'Giao hàng nhanh','r8_fields':[]},'smell'))

    def test_all_qc_rows_have_explicit_dispositions(self):
        rows=[json.loads(l) for l in (ROOT/'data/processed/skincare_15000_adjudicated_r13_20261025/content_decisions_497.jsonl').read_text(encoding='utf-8').splitlines()]
        self.assertEqual(len(rows),497);self.assertEqual(len({r['pilot_id'] for r in rows}),497)
        from collections import Counter
        self.assertEqual(dict(Counter(r['decision'] for r in rows)),{'keep':287,'exclude_non_review_or_outside_task':197,'language_hold':2,'needs_context':11})
        self.assertTrue(all(r['independent_human_gold'] is False for r in rows))

    def test_identities_known_cells_and_loss_masks_are_preserved(self):
        def read(name):return [json.loads(l) for l in (ROOT/name).read_text(encoding='utf-8').splitlines()]
        before={r['pilot_id']:r for r in read('data/processed/skincare_15000_context_r11_20261025/context_15000.jsonl')}
        after=read('data/processed/skincare_15000_adjudicated_r13_20261025/context_15000.jsonl')
        self.assertEqual(len(after),15000)
        for r in after:
            old=before[r['pilot_id']]
            for key in ['content','text_hash','group','product_name']:self.assertEqual(r[key],old[key])
            self.assertFalse(r['gold']);self.assertFalse(r['reviewed']);self.assertFalse(r['eligible_for_training'])
            for a,v in r['labels'].items():
                if old['labels'][a]!='uncertain':self.assertEqual(v,old['labels'][a])
                if v=='uncertain' or r['excluded_pending_content_review']:self.assertEqual(r['inspection_codes'][a],-100)

if __name__=='__main__':unittest.main()
