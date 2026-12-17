import tempfile
import json
from pathlib import Path
import unittest

from ai.skincare35k_context_revision import revise, remerge_teacher, write_pass, revise_saved_pass, digest
from ai.skincare_preannotation_resume import run_chunks
from ai.skincare_teacher_draft import merge_draft
from ai.skincare_teacher_draft import ASPECTS


def row(text, label='positive'):
    return {'pilot_id': 'test', 'text_hash': 'testhash', 'content': text,
            'labels': {a: label for a in ASPECTS}, 'content_qc_flags': [],
            'reviewed': False, 'gold': False, 'eligible_for_training': False}


class ContextRevisionTest(unittest.TestCase):
    def test_negation_and_later_update(self):
        for text in ('Trắng chưa thấy hiệu quả gì, dùng cũng mấy tuần rồi',
                     'Mới dùng chưa biết hiệu quả. Sau 2 tuần dùng thấy chả có tác dụng gì nha.',
                     'Làm sáng:k sáng Mờ thâm nám:k mờ. Thấy k hiệu quả.'):
            r = revise(row(text))
            self.assertEqual(r['labels']['skincare_effectiveness'], 'negative')
            self.assertFalse(r['eligible_for_training'])

    def test_mixed_and_pending_abstain(self):
        for text in ('Dưỡng ẩm tốt nhưng chưa thấy hiệu quả làm trắng.',
                     'Chưa dùng, hy vọng cấp ẩm tốt.',
                     'Mới xài chưa thấy hiệu quả, sẽ dùng thêm.',
                     'Mình từng dùng nhiều loại k thấy hiệu quả, cho tới khi gặp em này kiềm dầu đỉnh.'):
            self.assertEqual(revise(row(text))['labels']['skincare_effectiveness'], 'uncertain')

    def test_accent_cream_is_not_poor_effect(self):
        self.assertEqual(revise(row('Công dụng:chống nắng Kem chống nắng tốt.'))['labels']['skincare_effectiveness'], 'positive')
        self.assertEqual(revise(row('Khả năng chống nắng kém.'))['labels']['skincare_effectiveness'], 'negative')
        self.assertEqual(revise(row('Không có tác dụng phụ gì.'))['labels']['skincare_effectiveness'], 'positive')
        self.assertEqual(revise(row('Sản phẩm k có hiệu quả.'))['labels']['skincare_effectiveness'], 'negative')

    def test_sms_quarantine_without_discount_false_positive(self):
        sms = revise(row('Sau khi hủy gia hạn gói MI2K, soạn Y gửi 191 trong 10 phút.'))
        self.assertIn('copied_telecom_sms', sms['content_qc_flags'])
        self.assertEqual(set(sms['labels'].values()), {'uncertain'})
        real = revise(row('Shop gói hàng cẩn thận, mua giá ưu đãi, tặng một gói thử.'))
        self.assertNotIn('copied_telecom_sms', real['content_qc_flags'])

    def test_preserve_input_and_reject_reviewed(self):
        r = row('Không hiệu quả sau hai tuần.')
        revised = revise(r)
        self.assertEqual(r['labels']['skincare_effectiveness'], 'positive')
        self.assertFalse(revised['gold'])
        with self.assertRaises(ValueError):
            revise({**r, 'reviewed': True})

    def test_teacher_reuse_truncation_and_no_autoaccept(self):
        r = row('Không hiệu quả sau hai tuần.')
        r['teacher_suggestions'] = {a: {'probabilities': [.01, .96, .01, .02]} for a in ASPECTS}
        merged = remerge_teacher(r)
        self.assertEqual(merged['labels']['skincare_effectiveness'], 'negative')
        self.assertFalse(merged['eligible_for_training'])
        r['teacher_input_truncated'] = True
        self.assertEqual(set(remerge_teacher(r)['labels'].values()), {'uncertain'})
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parents[1]/'artifacts') as tmp:
            out = Path(tmp)/'pass'
            summary = write_pass([r], out, {}, teacher=True)
            self.assertEqual(summary['accepted_new_train_rows'], 0)
            with self.assertRaises(FileExistsError):
                write_pass([r], out, {}, teacher=True)

    def test_saved_chunks_reused_and_tamper_rejected(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parents[1]/'artifacts') as tmp:
            root = Path(tmp)
            drafts = [row('Không hiệu quả sau hai tuần.')]
            candidates = root/'input.jsonl'
            candidates.write_text(json.dumps(drafts[0], ensure_ascii=False)+'\n', encoding='utf-8')
            contract = {'input_sha256': digest(candidates)}
            probabilities = {a: [.01, .96, .01, .02] for a in ASPECTS}
            source = root/'teacher'
            run_chunks(drafts, source, contract,
                       lambda batch: [merge_draft(r, probabilities) for r in batch])
            summary = revise_saved_pass(source, candidates, root/'revised')
            self.assertTrue(summary['teacher_reused'])
            chunk = source/'chunk_0001.json'
            data = json.loads(chunk.read_text(encoding='utf-8'))
            data['records'][0]['content'] = 'tampered'
            chunk.write_text(json.dumps(data), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'Modified teacher chunk'):
                revise_saved_pass(source, candidates, root/'bad')
            self.assertFalse((root/'bad').exists())


if __name__ == '__main__':
    unittest.main()
