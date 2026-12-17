import csv
import json
import tempfile
import unittest
from pathlib import Path
from ai.prepare_fashion import ASPECTS, parse_row, prepare


def row(text, label=3):
    return {"Nội dung review": text, **{key: str(label) for key in ASPECTS}}


class DataTests(unittest.TestCase):
    def test_absent_is_not_neutral(self):
        record = parse_row(row("Áo đẹp", 0), "input.csv", 2)
        self.assertEqual(record["aspects"]["fabric"], "not_mentioned")
        self.assertFalse(record["gold"])
        self.assertIsNone(record["spam_label"])

    def test_dedup_conflict_and_holdout_exclusion(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            raw = root / "raw"
            raw.mkdir()
            samples = [row("Áo đẹp"), row(" ÁO  ĐẸP "), row("Vải mềm", 1),
                       row("Vải mềm", 3), row("Test riêng"), row("Nhãn lỗi", 9)]
            with (raw / "input.csv").open("w", encoding="utf-8-sig", newline="") as stream:
                writer = csv.DictWriter(stream, fieldnames=list(samples[0]))
                writer.writeheader()
                writer.writerows(samples)
            holdout = root / "test.jsonl"
            holdout.write_text(json.dumps({"text": "test riêng"}, ensure_ascii=False), encoding="utf-8")
            report = prepare(raw, root / "processed", [holdout])
            self.assertEqual(report["train_rows"], 1)
            self.assertEqual(report["duplicate_rows"], 2)
            self.assertEqual(report["conflicting_hashes"], 1)
            self.assertEqual(report["excluded_overlap_rows"], 1)
            self.assertEqual(report["invalid_rows"], 1)
            self.assertFalse(report["validation_test_created"])


if __name__ == "__main__":
    unittest.main()
