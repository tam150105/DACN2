"""Download and normalize FashionReviews without treating unknown provenance as gold."""
import argparse
import csv
import hashlib
import json
import re
import unicodedata
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

REPO = "vinhplaykennen/FashionReviews"
LABELS = {0: "not_mentioned", 1: "negative", 2: "neutral", 3: "positive"}
# Preserve broad source categories rather than fabricate finer labels.
ASPECTS = {"Chất liệu": "fabric", "Kiểu dáng": "style_appearance",
           "Kích cỡ": "size_fit", "Giá cả": "price", "Dịch vụ": "service_combined"}


def get_json(url):
    with urlopen(Request(url, headers={"User-Agent": "DACN2-data-pipeline"}), timeout=90) as response:
        return json.load(response)


def download(destination):
    info = get_json(f"https://huggingface.co/api/datasets/{REPO}")
    revision = info["sha"]
    files = [item["rfilename"] for item in info["siblings"]
             if item["rfilename"].lower().endswith(".csv")]
    if not files:
        raise ValueError("Repository has no CSV files; inspect its current format.")
    destination.mkdir(parents=True, exist_ok=True)
    manifest = {"repository": REPO, "revision": revision, "files": []}
    for name in files:
        # Flatten remote paths, prevent path traversal and filename collisions.
        filename = hashlib.sha256(name.encode()).hexdigest()[:12] + "_" + Path(name).name
        target = destination / filename
        url = f"https://huggingface.co/datasets/{REPO}/resolve/{revision}/{quote(name, safe='/')}"
        temporary = target.with_suffix(".part")
        with urlopen(Request(url, headers={"User-Agent": "DACN2-data-pipeline"}), timeout=120) as response:
            with temporary.open("wb") as output:
                while block := response.read(1024 * 1024):
                    output.write(block)
        temporary.replace(target)
        manifest["files"].append({"remote_path": name, "local_path": filename,
                                  "sha256": hashlib.sha256(target.read_bytes()).hexdigest()})
    (destination / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest


def fingerprint(text):
    normalized = re.sub(r"\s+", " ", unicodedata.normalize("NFKC", text).casefold()).strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def parse_row(row, filename, line):
    text = row.get("Nội dung review", "").strip()
    if not text:
        raise ValueError("empty review")
    source_labels = {}
    for column in ASPECTS:
        value = float(row[column])
        if not value.is_integer() or int(value) not in LABELS:
            raise ValueError(f"invalid label in {column}: {row[column]}")
        source_labels[column] = int(value)
    return {"id": f"fashionreviews:{filename}:{line}", "text": text,
            "text_hash": fingerprint(text), "industry": "fashion", "source": REPO,
            "source_file": filename, "source_row": line, "source_labels": source_labels,
            "aspects": {ASPECTS[key]: LABELS[value] for key, value in source_labels.items()},
            "provenance": "unverified_mixed_or_augmented", "split": "train",
            "gold": False, "spam_label": None}


def read_jsonl(path):
    with path.open(encoding="utf-8") as stream:
        for line in stream:
            if line.strip():
                yield json.loads(line)


def prepare(raw, output, exclude_paths=()):
    csv_files = sorted(raw.glob("*.csv"))
    if not csv_files:
        raise ValueError(f"No CSV found in {raw}; run download first.")
    excluded = set()
    for path in exclude_paths:
        for record in read_jsonl(path):
            excluded.add(fingerprint(record["text"]))
    seen, conflicts = {}, set()
    report = {"input_rows": 0, "invalid_rows": 0, "duplicate_rows": 0,
              "excluded_overlap_rows": 0, "conflicting_hashes": 0,
              "near_duplicate_check": "not_implemented_manual_audit_required",
              "validation_test_created": False, "label_counts": {}}
    rejected = []
    for file in csv_files:
        with file.open(encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            required = {"Nội dung review", *ASPECTS}
            if not required.issubset(reader.fieldnames or []):
                raise ValueError(f"Unsupported CSV schema: {file.name}")
            for line, row in enumerate(reader, 2):
                report["input_rows"] += 1
                try:
                    record = parse_row(row, file.name, line)
                except (KeyError, ValueError, OverflowError) as error:
                    report["invalid_rows"] += 1
                    rejected.append({"file": file.name, "line": line, "reason": str(error)})
                    continue
                key = record["text_hash"]
                if key in excluded:
                    report["excluded_overlap_rows"] += 1
                    continue
                if key in seen:
                    report["duplicate_rows"] += 1
                    if seen[key]["source_labels"] != record["source_labels"]:
                        conflicts.add(key)
                    continue
                seen[key] = record
    output.mkdir(parents=True, exist_ok=True)
    records = [record for key, record in seen.items() if key not in conflicts]
    for record in records:
        for aspect, label in record["aspects"].items():
            name = f"{aspect}:{label}"
            report["label_counts"][name] = report["label_counts"].get(name, 0) + 1
    report["conflicting_hashes"] = len(conflicts)
    report["train_rows"] = len(records)
    report["input_files"] = [{"name": file.name, "sha256": hashlib.sha256(file.read_bytes()).hexdigest()} for file in csv_files]
    manifest = raw / "manifest.json"
    report["download_manifest"] = json.loads(manifest.read_text(encoding="utf-8")) if manifest.exists() else None
    for name, values in (("train.jsonl", records), ("invalid_rows.jsonl", rejected),
                         ("label_conflicts.jsonl", [seen[key] for key in sorted(conflicts)])):
        with (output / name).open("w", encoding="utf-8") as stream:
            for value in values:
                stream.write(json.dumps(value, ensure_ascii=False) + "\n")
    (output / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["download", "prepare", "all"])
    parser.add_argument("--raw-dir", type=Path, default=Path("data/raw/fashionreviews"))
    parser.add_argument("--output-dir", type=Path, default=Path("data/processed/fashionreviews"))
    parser.add_argument("--exclude", type=Path, action="append", default=[], help="JSONL with text fields (gold test/validation/other sources)")
    args = parser.parse_args()
    if args.action in ("download", "all"):
        print(json.dumps(download(args.raw_dir), ensure_ascii=False, indent=2))
    if args.action in ("prepare", "all"):
        report = prepare(args.raw_dir, args.output_dir, args.exclude)
        print(json.dumps({key: value for key, value in report.items() if key != "label_counts"}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
