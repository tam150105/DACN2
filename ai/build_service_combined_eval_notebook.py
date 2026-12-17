"""Build the Colab notebook to evaluate baseline vs 50k checkpoint on the independent service_combined set."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "artifacts/service_combined_indep_eval_20261115/package_manifest.json"
TARGET = ROOT / "notebooks/train_only/18_Evaluate_Service_Combined_Independent.ipynb"


def markdown(source: str) -> dict:
    return {"cell_type": "markdown", "metadata": {}, "source": source.splitlines(keepends=True)}


def code(source: str) -> dict:
    return {
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": source.splitlines(keepends=True),
    }


def main() -> None:
    package = json.loads(PACKAGE.read_text(encoding="utf-8"))
    eval_archive = package["eval_archive"]

    cells = [
        markdown(
            """# 18 — Đánh giá Độc lập `service_combined`: Baseline vs Skincare 50k v2

Notebook này chấm điểm trực tiếp **hai checkpoint** trên cùng tập đánh giá độc lập `service_combined_indep_eval_20261115` (**120 câu review chưa từng xuất hiện** trong `train`, `validation`, hoặc `test`):
1. **Baseline hiện hành**: `runs/skincare_manual5000_fullcoverage_v3_20261106/low_lr3e6_e3_retry2_v4_seed42/checkpoints/epoch_002`
2. **Candidate 50k v2**: `runs/skincare50k_v2_20261112/skincare50k_v2_single_lr3e6_e2_seed42_20261112/checkpoints/epoch_002`

### Cấu trúc 120 mẫu độc lập (`5 tầng`)
- `praise_service` (25 mẫu): Khen giao hàng nhanh, đóng gói cẩn thận, tư vấn nhiệt tình, giao đúng yêu cầu.
- `complaint_service` (25 mẫu): Chê đóng gói sơ sài làm hư hại, giao chậm gây bức xúc, thái độ shipper kém, CSKH không phản hồi.
- `recovery_resolution` (25 mẫu): Đơn giao thiếu/nhầm/lỗi kèm cách xử lý của shop (`positive` khi bù/hoàn nhanh và khách hài lòng; `neutral` khi tạm chấp nhận/đang chờ bù; `negative` khi từ chối bù, đổ lỗi hoặc đổi trả rắc rối).
- `mixed_concession` (25 mẫu): Ý kiến trái chiều cân bằng hoặc nhượng bộ/thông cảm do dịch bệnh, bão lũ, dịp sale (`neutral`).
- `not_mentioned_control` (20 mẫu): Câu chỉ khen/chê sản phẩm, không nhắc tới dịch vụ (`not_mentioned`).

**Chuẩn bị:** Upload ZIP vào `DACN2_ABSA_TRAIN`. Người duyệt điền đủ 120 nhãn trong `blind_review_sheet.csv` mà không xem JSONL có nhãn đề xuất, rồi tải CSV đã điền lên cùng thư mục Drive. Notebook từ chối chấm nếu CSV thiếu nhãn hoặc không khớp ID/văn bản. Đây là bộ thử thách phân tầng có nhãn đề xuất ban đầu; điểm F1 không đại diện cho phân bố review tự nhiên. Notebook **chỉ đánh giá**, không train và không thay model web.
"""
        ),
        code(
            """%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1"
"""
        ),
        code(
            f"""from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import csv, hashlib, json, os, zipfile

ROOTS = [
    Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN'),
    Path('/content/drive/.shortcut-targets-by-id/1STNP3MKTpGGej6xfSzOLt-vqIWOjVWrL/DACN2_ABSA_TRAIN'),
]
EVAL_ZIP_NAME = {eval_archive['name']!r}
EVAL_ZIP_SHA = {eval_archive['sha256']!r}
MANIFEST_SHA = {package['eval_manifest_sha256']!r}
JSONL_SHA = {package['eval_jsonl_sha256']!r}

def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def find_in_roots(rel_path):
    hits = [root / rel_path for root in ROOTS if (root / rel_path).exists()]
    if not hits:
        raise FileNotFoundError(f'Không tìm thấy {{rel_path}} trong DACN2_ABSA_TRAIN.')
    return hits[0]

eval_zip = find_in_roots(EVAL_ZIP_NAME)
assert sha(eval_zip) == EVAL_ZIP_SHA, f'SHA-256 không khớp cho {{eval_zip}}'

WORK = Path('/content/DACN2_SERVICE_INDEP_EVAL')
WORK.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(eval_zip) as zf:
    assert zf.testzip() is None, 'ZIP lỗi'
    zf.extractall(WORK)

EVAL_DIR = WORK / 'service_combined_indep_eval_20261115'
assert sha(EVAL_DIR / 'manifest.json') == MANIFEST_SHA, 'Manifest SHA không khớp'
assert sha(EVAL_DIR / 'service_combined_indep_eval_120.jsonl') == JSONL_SHA, 'JSONL SHA không khớp'

manifest = json.loads((EVAL_DIR / 'manifest.json').read_text(encoding='utf-8'))
records = [json.loads(line) for line in (EVAL_DIR / 'service_combined_indep_eval_120.jsonl').read_text(encoding='utf-8').splitlines() if line.strip()]
assert len(records) == 120

# Chỉ dùng bảng do người duyệt hoàn thành; không dùng nhãn đề xuất trong JSONL làm gold.
custom_csv_hits = [root / 'blind_review_sheet.csv' for root in ROOTS if (root / 'blind_review_sheet.csv').is_file()]
assert len(custom_csv_hits) == 1, 'Cần đúng một blind_review_sheet.csv đã điền ở thư mục Drive.'
csv_to_read = custom_csv_hits[0]
human_overrides = 0
with csv_to_read.open(encoding='utf-8-sig', newline='') as f:
    by_id = {{r['id']: r for r in records}}
    seen = set()
    for row in csv.DictReader(f):
        assert row['id'] in by_id and row['id'] not in seen, f'ID thiếu/trùng/lạ: {{row["id"]}}'
        seen.add(row['id'])
        assert row['text'] == by_id[row['id']]['text'], f'Văn bản không khớp: {{row["id"]}}'
        val = (row.get('human_label_id_0_1_2_3') or '').strip()
        assert val in ('0', '1', '2', '3'), f'Nhãn thiếu/sai tại {{row["id"]}}'
        label_int = int(val)
        rec = by_id[row['id']]
        rec['service_label'] = label_int
        rec['labels'][manifest['aspect_index']] = label_int
        rec['human_confirmed'] = True
        human_overrides += 1
assert seen == set(by_id), f'CSV thiếu {{len(set(by_id)-seen)}} ID'

print('Đã nạp tập đánh giá độc lập:', len(records), 'mẫu | Số mẫu có human override:', human_overrides)
print('Phân bố tầng:', manifest['stratum_counts'])
print('Phân bố nhãn:', manifest['class_counts'])
"""
        ),
        code(
            """import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader
from transformers import AutoModel, AutoTokenizer
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support

DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
print('Thiết bị chấm điểm:', DEVICE)

BASELINE_REL = 'runs/skincare_manual5000_fullcoverage_v3_20261106/low_lr3e6_e3_retry2_v4_seed42/checkpoints/epoch_002'
CANDIDATE_REL = 'runs/skincare50k_v2_20261112/skincare50k_v2_single_lr3e6_e2_seed42_20261112/checkpoints/epoch_002'

baseline_ckpt = find_in_roots(BASELINE_REL)
candidate_ckpt = find_in_roots(CANDIDATE_REL)
print('Baseline checkpoint :', baseline_ckpt)
print('Candidate checkpoint:', candidate_ckpt)

class PhoBERTABSA(nn.Module):
    def __init__(self, encoder_path, num_aspects):
        super().__init__()
        self.num_aspects = num_aspects
        self.encoder = AutoModel.from_pretrained(str(encoder_path), local_files_only=True)
        self.dropout = nn.Dropout(0.1)
        self.classifier = nn.Linear(self.encoder.config.hidden_size, num_aspects * 4)

    def forward(self, **inputs):
        hidden = self.encoder(**inputs).last_hidden_state[:, 0]
        return self.classifier(self.dropout(hidden)).reshape(-1, self.num_aspects, 4)

def predict_checkpoint(ckpt_dir, eval_records, batch_size=16):
    ckpt_dir = Path(ckpt_dir)
    cfg = json.loads((ckpt_dir / 'config.json').read_text(encoding='utf-8'))
    aspects = cfg['aspects']
    service_idx = aspects.index('service_combined')
    assert cfg.get('word_segmenter', 'none') == 'none', 'Notebook chưa hỗ trợ word segmentation của checkpoint.'
    max_length = cfg['max_length']
    tokenizer = AutoTokenizer.from_pretrained(str(ckpt_dir / 'tokenizer'), use_fast=cfg.get('word_segmenter', 'none') == 'none')
    model = PhoBERTABSA(ckpt_dir / 'encoder', len(aspects)).to(DEVICE)
    state = torch.load(ckpt_dir / 'classifier.pt', map_location=DEVICE, weights_only=True)
    model.classifier.load_state_dict(state)
    model.eval()

    encoded = [tokenizer(r['text'], truncation=True, max_length=max_length) for r in eval_records]
    loader = DataLoader(encoded, batch_size=batch_size, shuffle=False,
                        collate_fn=lambda batch: tokenizer.pad(list(batch), padding=True, return_tensors='pt'))
    all_logits = []
    with torch.no_grad():
        for batch in loader:
            batch = {k: v.to(DEVICE) for k, v in batch.items()}
            logits = model(**batch)[:, service_idx, :]
            all_logits.append(logits.cpu().numpy())
    logits_np = np.concatenate(all_logits, axis=0)
    probs_np = torch.softmax(torch.from_numpy(logits_np), dim=-1).numpy()
    preds_np = logits_np.argmax(axis=-1)
    del model
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    return preds_np, probs_np

base_preds, base_probs = predict_checkpoint(baseline_ckpt, records)
cand_preds, cand_probs = predict_checkpoint(candidate_ckpt, records)
print('Đã dự đoán xong cả 2 checkpoint trên 120 mẫu.')
"""
        ),
        code(
            """CLASS_LABELS = [0, 1, 2, 3]
CLASS_NAMES = {0: 'not_mentioned', 1: 'negative', 2: 'neutral', 3: 'positive'}

def evaluate_predictions(y_true, y_pred, strata):
    p_macro, r_macro, f1_macro, _ = precision_recall_fscore_support(
        y_true, y_pred, labels=CLASS_LABELS, average='macro', zero_division=0
    )
    p_cls, r_cls, f1_cls, sup_cls = precision_recall_fscore_support(
        y_true, y_pred, labels=CLASS_LABELS, average=None, zero_division=0
    )
    # Aspect detection (0 vs !=0)
    _, _, det_f1, _ = precision_recall_fscore_support(
        (y_true != 0).astype(int), (y_pred != 0).astype(int), labels=[0, 1], average='macro', zero_division=0
    )
    # Sentiment on gold mentions (classes 1, 2, 3 where y_true != 0)
    present = y_true != 0
    _, _, sent_f1, _ = precision_recall_fscore_support(
        y_true[present], y_pred[present], labels=[1, 2, 3], average='macro', zero_division=0
    )
    per_class = {
        CLASS_NAMES[c]: {
            'precision': float(p_cls[i]),
            'recall': float(r_cls[i]),
            'f1': float(f1_cls[i]),
            'support': int(sup_cls[i]),
        }
        for i, c in enumerate(CLASS_LABELS)
    }
    by_stratum = {}
    for s in sorted(set(strata)):
        mask = np.array([st == s for st in strata])
        yt, yp = y_true[mask], y_pred[mask]
        active_labels = sorted(set(yt.tolist()))
        _, _, st_f1, _ = precision_recall_fscore_support(
            yt, yp, labels=active_labels, average='macro', zero_division=0
        )
        by_stratum[s] = {
            'support': int(mask.sum()),
            'accuracy': float(accuracy_score(yt, yp)),
            'f1_macro_active_classes': float(st_f1),
        }
    return {
        'support': int(len(y_true)),
        'accuracy': float(accuracy_score(y_true, y_pred)),
        'precision_macro': float(p_macro),
        'recall_macro': float(r_macro),
        'f1_macro': float(f1_macro),
        'aspect_detection_f1': float(det_f1),
        'sentiment_on_gold_mentions_f1': float(sent_f1),
        'per_class': per_class,
        'confusion_matrix_labels': [CLASS_NAMES[c] for c in CLASS_LABELS],
        'confusion_matrix': confusion_matrix(y_true, y_pred, labels=CLASS_LABELS).tolist(),
        'by_stratum': by_stratum,
    }

y_gold = np.array([r['service_label'] for r in records])
strata = [r['stratum'] for r in records]

base_metrics = evaluate_predictions(y_gold, base_preds, strata)
cand_metrics = evaluate_predictions(y_gold, cand_preds, strata)

disagreements = []
for idx, r in enumerate(records):
    g = int(y_gold[idx])
    bp = int(base_preds[idx])
    cp = int(cand_preds[idx])
    if bp != cp or bp != g or cp != g:
        disagreements.append({
            'id': r['id'],
            'stratum': r['stratum'],
            'guideline_rule': r['guideline_rule'],
            'gold_id': g,
            'gold_name': CLASS_NAMES[g],
            'baseline_pred_id': bp,
            'baseline_pred_name': CLASS_NAMES[bp],
            'candidate_50k_pred_id': cp,
            'candidate_50k_pred_name': CLASS_NAMES[cp],
            'changed_between_models': bp != cp,
            'baseline_correct': bp == g,
            'candidate_50k_correct': cp == g,
            'baseline_probs': [round(float(x), 4) for x in base_probs[idx]],
            'candidate_50k_probs': [round(float(x), 4) for x in cand_probs[idx]],
            'text': r['text'],
            'rationale': r['rationale'],
        })

f1_delta = cand_metrics['f1_macro'] - base_metrics['f1_macro']
acc_delta = cand_metrics['accuracy'] - base_metrics['accuracy']
passes_independent_service_gate = f1_delta >= -0.02

comparison_report = {
    'dataset': manifest['dataset_name'],
    'total_rows': len(records),
    'human_confirmed_rows': sum(1 for r in records if r.get('human_confirmed')),
    'baseline_checkpoint': str(baseline_ckpt),
    'candidate_50k_checkpoint': str(candidate_ckpt),
    'baseline_service_combined': base_metrics,
    'candidate_50k_service_combined': cand_metrics,
    'delta': {
        'f1_macro': float(f1_delta),
        'accuracy': float(acc_delta),
        'aspect_detection_f1': float(cand_metrics['aspect_detection_f1'] - base_metrics['aspect_detection_f1']),
        'sentiment_on_gold_mentions_f1': float(cand_metrics['sentiment_on_gold_mentions_f1'] - base_metrics['sentiment_on_gold_mentions_f1']),
        'per_class_f1': {
            cls_name: float(cand_metrics['per_class'][cls_name]['f1'] - base_metrics['per_class'][cls_name]['f1'])
            for cls_name in cand_metrics['per_class']
        },
        'by_stratum_accuracy': {
            st: float(cand_metrics['by_stratum'][st]['accuracy'] - base_metrics['by_stratum'][st]['accuracy'])
            for st in cand_metrics['by_stratum']
        },
    },
    'model_prediction_changes_count': sum(1 for d in disagreements if d['changed_between_models']),
    'baseline_correct_on_changed': sum(1 for d in disagreements if d['changed_between_models'] and d['baseline_correct']),
    'candidate_50k_correct_on_changed': sum(1 for d in disagreements if d['changed_between_models'] and d['candidate_50k_correct']),
    'passes_independent_service_gate_drop_le_0_02': passes_independent_service_gate,
    'web_model_changed': False,
}

OUT_DRIVE = next((root for root in ROOTS if root.is_dir() and os.access(root, os.W_OK)), WORK) / 'runs/skincare50k_v2_20261112/service_combined_indep_eval_20261115'
OUT_DRIVE.mkdir(parents=True, exist_ok=True)
(OUT_DRIVE / 'service_combined_eval_comparison.json').write_text(
    json.dumps(comparison_report, ensure_ascii=False, indent=2) + chr(10), encoding='utf-8'
)
with (OUT_DRIVE / 'service_combined_disagreements.jsonl').open('w', encoding='utf-8', newline=chr(10)) as f:
    for item in disagreements:
        f.write(json.dumps(item, ensure_ascii=False) + chr(10))

print(json.dumps(comparison_report, ensure_ascii=False, indent=2))
print('Đã lưu báo cáo chi tiết tại:', OUT_DRIVE)
"""
        ),
    ]

    notebook = {
        "cells": cells,
        "metadata": {
            "colab": {"name": TARGET.name},
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python"},
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps(notebook, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(TARGET)


if __name__ == "__main__":
    main()
