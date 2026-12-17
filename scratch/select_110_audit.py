import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path("data/processed/bamibert_skincare_50k_v2_audit_20261112")
AUDIT_FILE = ROOT / "audit_500.jsonl"

records = [json.loads(line) for line in AUDIT_FILE.open(encoding="utf-8")]

# Stratified selection of 110 reviews for deep audit
strata_quota = {
    "reaction_negative": 20,
    "reaction_positive": 15,
    "suitability_negative": 20,
    "suitability_positive": 15,
    "effectiveness_neutral": 15,
    "rare_negative": 15,
    "random": 10
}

selected = []
counts = defaultdict(int)
for idx, r in enumerate(records):
    s = r["selection_stratum"]
    if counts[s] < strata_quota.get(s, 0):
        counts[s] += 1
        selected.append((idx, r))

print(f"Selected {len(selected)} samples for audit:")
for s, c in counts.items():
    print(f"  - {s}: {c}")

# Let's write out these 110 samples to inspect
out_path = Path("scratch/audit_110_selected.json")
out_path.parent.mkdir(parents=True, exist_ok=True)
out_path.write_text(json.dumps([{"idx": idx, **r} for idx, r in selected], ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Wrote to {out_path}")
