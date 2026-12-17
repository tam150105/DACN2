"""Append explicitly read review decisions to the assistant review ledger.

The batch text file contains individual decisions, never inferred labels.
"""

import argparse
import json
from pathlib import Path


ASPECTS = (
    "skincare_texture", "skincare_effectiveness", "skin_suitability",
    "skin_reaction", "smell", "price", "packing", "shipping",
)
CLASSES = {"0": "not_mentioned", "1": "negative", "2": "neutral",
           "3": "positive", "?": "uncertain"}


def read_jsonl(path):
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            yield json.loads(line)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("batch", type=Path)
    parser.add_argument("--root", type=Path, default=Path(
        "artifacts/skincare35k_delta_20261108/teacher_selected_epoch2_pass1"))
    args = parser.parse_args()
    source = {r["pilot_id"]: r for r in read_jsonl(args.root / "teacher_results_10650.jsonl")}
    ledger_path = args.root / "assistant_natural_review_10650.jsonl"
    existing = {r["pilot_id"]: r for r in read_jsonl(ledger_path)}
    decisions = []
    for number, line in enumerate(args.batch.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        parts = line.split()
        if len(parts) not in (2, 3) or len(parts[1]) != 8 or any(x not in CLASSES for x in parts[1]) or (len(parts) == 3 and parts[2] not in ("!non_review", "!unclear_low_quality")):
            raise ValueError(f"Invalid batch line {number}: {line}")
        review_id, vector = parts[:2]
        if review_id not in source or review_id in existing or review_id in {r["pilot_id"] for r in decisions}:
            raise ValueError(f"Unknown or duplicate review at line {number}: {review_id}")
        proposal = source[review_id]
        record = {**proposal}
        record["labels"] = {aspect: CLASSES[value] for aspect, value in zip(ASPECTS, vector)}
        record["reviewed"] = True
        record["reviewer_type"] = "assistant"
        record["human_confirmed"] = False
        record["gold"] = False
        record["eligible_for_training"] = False
        record["status"] = "assistant_direct_full_text_reviewed_pending_quality_gate"
        record["label_origin"] = "assistant_direct_full_text_review"
        record["reviewed_aspects"] = list(ASPECTS)
        record["review_reason"] = "Read full Vietnamese review and assigned all eight aspects in context."
        record["evidence_full_review"] = proposal["content"]
        record["before_teacher_rule_labels"] = proposal["labels"]
        record["content_disposition"] = "candidate"
        if len(parts) == 3:
            record["content_disposition"] = parts[2][1:]
            record["labels"] = {aspect: "uncertain" for aspect in ASPECTS}
        record["manual_batch_file"] = args.batch.name
        decisions.append(record)
    with ledger_path.open("a", encoding="utf-8") as handle:
        for record in decisions:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
    all_reviewed = list(existing.values()) + decisions
    progress = {
        "target_reviews": len(source),
        "reviewed_reviews": len(all_reviewed),
        "remaining_reviews": len(source) - len(all_reviewed),
        "reviewed_aspect_cells": 8 * len(all_reviewed),
        "content_rejected": sum(r.get("content_disposition") in
                                ("non_review", "unclear_low_quality", "exclude_low_quality")
                                for r in all_reviewed),
        "training_started": False,
        "note": "Incomplete assistant direct review; unreviewed teacher proposals remain drafts.",
    }
    (args.root / "assistant_natural_review_progress.json").write_text(
        json.dumps(progress, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"new_reviews": len(decisions), "ledger_total": len(existing) + len(decisions),
                      "remaining": len(source) - len(existing) - len(decisions)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
