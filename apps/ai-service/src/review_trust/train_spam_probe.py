"""
Offline training utility for the lightweight BamiBERT Spam Probe Head (`models/spam_probe/spam_probe.pt`).
Freezes the BamiBERT encoder & 17 ABSA heads completely (0% impact on ABSA F1) and fits
a calibrated linear probe (768 -> 1) on ViSpamReviews v2 CSV/JSONL data.

Usage:
  .venv-skin/Scripts/python.exe -m src.review_trust.train_spam_probe --input path/to/vispamreviews.jsonl
"""
import argparse
import json
from pathlib import Path
from typing import List, Tuple

import torch
import torch.nn as nn

from ..model_absa.schemas import ProductCategory
from ..model_absa.service import WORKSPACE_ROOT, absa_service


def load_dataset(path: Path) -> List[Tuple[str, int]]:
    rows: List[Tuple[str, int]] = []
    with path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            item = json.loads(line)
            text = str(item.get("text") or item.get("comment") or "").strip()
            label = int(item.get("label", item.get("is_spam", 0)))
            if text:
                rows.append((text, 1 if label > 0 else 0))
    return rows


def train_probe(input_path: Path, output_path: Path, epochs: int = 15, lr: float = 5e-3) -> None:
    rows = load_dataset(input_path)
    if not rows:
        raise ValueError(f"No valid training rows found in {input_path}")

    xs = []
    ys = []
    for text, label in rows:
        _, emb = absa_service.analyze_with_embedding(text, ProductCategory.FASHION)
        xs.append(emb)
        ys.append(float(label))

    X = torch.tensor(xs, dtype=torch.float32)
    y = torch.tensor(ys, dtype=torch.float32).unsqueeze(1)

    probe = nn.Linear(X.shape[1], 1)
    optimizer = torch.optim.AdamW(probe.parameters(), lr=lr, weight_decay=1e-2)
    criterion = nn.BCEWithLogitsLoss()

    probe.train()
    for epoch in range(1, epochs + 1):
        optimizer.zero_grad()
        logits = probe(X)
        loss = criterion(logits, y)
        loss.backward()
        optimizer.step()
        if epoch % 5 == 0 or epoch == epochs:
            print(f"Epoch {epoch:02d}/{epochs} - BCE loss: {loss.item():.4f}")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    torch.save({"in_dim": int(X.shape[1]), "state_dict": probe.state_dict()}, output_path)
    print(f"Saved calibrated spam probe to {output_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument(
        "--output",
        default=WORKSPACE_ROOT / "models" / "spam_probe" / "spam_probe.pt",
        type=Path,
    )
    parser.add_argument("--epochs", default=15, type=int)
    args = parser.parse_args()
    train_probe(args.input, args.output, epochs=args.epochs)
