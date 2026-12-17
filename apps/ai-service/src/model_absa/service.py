import hashlib
import json
import math
import os
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from .schemas import (
    ABSAAnalyzeResponse,
    AspectSentimentItem,
    ModelInventoryResponse,
    ProductCategory,
    SentimentLabel,
)

# Resolve workspace root: apps/ai-service/src/model_absa/service.py -> 4 levels up
WORKSPACE_ROOT = Path(__file__).resolve().parents[4]
V3_CKPT_DIR = WORKSPACE_ROOT / "models" / "skincare_v3_all080_epoch003"
PRIMARY_CKPT_DIR = WORKSPACE_ROOT / "models" / "skincare50k_v2_epoch002"
FALLBACK_CKPT_DIR = WORKSPACE_ROOT / "bamibert_source_sqrt_capped"
if V3_CKPT_DIR.is_dir():
    DEFAULT_CKPT_DIR = V3_CKPT_DIR
    _DEFAULT_MODEL_VERSION = "bamibert-skincare52k-v3-all080"
elif PRIMARY_CKPT_DIR.is_dir():
    DEFAULT_CKPT_DIR = PRIMARY_CKPT_DIR
    _DEFAULT_MODEL_VERSION = "bamibert-skincare50k-v2"
else:
    DEFAULT_CKPT_DIR = FALLBACK_CKPT_DIR
    _DEFAULT_MODEL_VERSION = "bamibert-absa-v1"

MODEL_VERSION = os.getenv("AI_MODEL_VERSION", _DEFAULT_MODEL_VERSION)

CATEGORY_ASPECTS: Dict[ProductCategory, List[str]] = {
    ProductCategory.FASHION: [
        "fabric",
        "fashion_style",
        "fashion_design",
        "size_fit",
        "price",
        "service_combined",
        "general_product",
        "shipping",
        "packing",
    ],
    ProductCategory.LIPSTICK: [
        "lipstick_colour",
        "lipstick_texture",
        "smell",
        "staying_power",
        "price",
        "service_combined",
        "general_product",
        "shipping",
        "packing",
    ],
    ProductCategory.SKINCARE: [
        "skincare_texture",
        "skincare_effectiveness",
        "skin_suitability",
        "skin_reaction",
        "smell",
        "price",
        "service_combined",
        "general_product",
        "shipping",
        "packing",
    ],
}

SKINCARE_AUGMENTED_ASPECTS = [
    "skincare_texture",
    "skincare_effectiveness",
    "skin_suitability",
    "skin_reaction",
]

# Lightweight lexicon fallback for skincare-specific heads (untrained in source checkpoint)
# and for environments without PyTorch installed.
LEXICON_RULES: Dict[str, Tuple[List[str], List[str], List[str]]] = {
    # aspect: (positive_keywords, negative_keywords, neutral_keywords)
    "fabric": (
        ["vải mềm", "vải mát", "cotton", "thoáng", "vải đẹp", "dày dặn"],
        ["vải nóng", "vải mỏng", "xù lông", "thô ráp", "cứng"],
        ["vải tạm", "vải bình thường"],
    ),
    "size_fit": (
        ["vừa vặn", "chuẩn size", "vừa in", "form đẹp"],
        ["chật", "rộng quá", "lệch size", "không vừa"],
        ["hơi rộng", "hơi chật"],
    ),
    "lipstick_colour": (
        ["màu đẹp", "lên màu chuẩn", "tôn da", "màu xinh"],
        ["lệch màu", "bợt", "xỉn màu", "tối màu"],
        ["màu tạm"],
    ),
    "lipstick_texture": (
        ["mịn môi", "mướt", "nhẹ môi", "không khô môi"],
        ["khô môi", "bột", "vón cục", "nặng môi"],
        ["chất son bình thường"],
    ),
    "skincare_texture": (
        ["thấm nhanh", "không nhờn", "không bết", "mỏng nhẹ", "dịu nhẹ"],
        ["nhờn rít", "bết dính", "khó thấm", "nặng mặt"],
        ["kết cấu bình thường"],
    ),
    "skincare_effectiveness": (
        ["cấp ẩm tốt", "mịn da", "sáng da", "giảm mụn", "phục hồi", "hiệu quả"],
        ["không hiệu quả", "không thấy tác dụng", "khô hơn", "nổi mụn thêm"],
        ["cấp ẩm nhẹ", "dùng tạm"],
    ),
    "skin_suitability": (
        ["hợp da", "da nhạy cảm dùng được", "lành tính"],
        ["không hợp da", "bí da"],
        ["tùy loại da"],
    ),
    "skin_reaction": (
        ["không kích ứng", "không châm chích", "êm dịu"],
        ["kích ứng", "nổi mẩn", "ngứa", "rát mặt", "châm chích"],
        [],
    ),
    "shipping": (
        ["giao nhanh", "ship nhanh", "giao sớm"],
        ["giao chậm", "ship lâu", "trễ hẹn", "giao hàng hơi chậm"],
        ["giao bình thường"],
    ),
    "packing": (
        ["đóng gói kỹ", "gói cẩn thận", "bọc chống sốc"],
        ["móp méo", "rách hộp", "đóng gói sơ sài"],
        ["đóng gói tạm"],
    ),
    "price": (
        ["giá rẻ", "giá hợp lý", "đáng tiền", "giá tốt"],
        ["giá đắt", "giá cao", "không đáng tiền"],
        ["giá bình thường"],
    ),
}


class ABSAService:
    """Singleton service loading the reused BamiBERT ABSA model (`D-024`)."""

    def __init__(self, ckpt_dir: Optional[Path] = None) -> None:
        self.ckpt_dir = Path(os.getenv("ABSA_CKPT_DIR", str(ckpt_dir or DEFAULT_CKPT_DIR)))
        self._model = None
        self._tokenizer = None
        self._torch = None
        self._config: Dict = {}
        self._aspects: List[str] = []
        self._classes: List[str] = ["not_mentioned", "negative", "neutral", "positive"]
        self._max_length: int = 256
        self._torch_available: bool = False
        self._checkpoint_available: bool = False
        self._initialized: bool = False

    def _ensure_loaded(self) -> None:
        if self._initialized:
            return
        self._initialized = True

        config_path = self.ckpt_dir / "config.json"
        if config_path.is_file():
            self._config = json.loads(config_path.read_text(encoding="utf-8"))
            self._aspects = self._config.get("aspects", [])
            self._classes = self._config.get("classes", self._classes)
            self._max_length = int(self._config.get("max_length", 256))
            self._checkpoint_available = (
                (self.ckpt_dir / "classifier.pt").is_file()
                and (self.ckpt_dir / "encoder").is_dir()
                and (self.ckpt_dir / "tokenizer" / "tokenizer.json").is_file()
            )

        if os.getenv("ABSA_MODE", "auto").lower() == "mock":
            self._torch_available = False
            return

        if not self._checkpoint_available:
            return

        try:
            import torch
            import torch.nn as nn
            from transformers import AutoModel, PreTrainedTokenizerFast

            class _BamiBERTABSA(nn.Module):
                def __init__(self, encoder_path: Path, num_aspects: int) -> None:
                    super().__init__()
                    self.num_aspects = num_aspects
                    self.encoder = AutoModel.from_pretrained(
                        str(encoder_path), local_files_only=True
                    )
                    self.dropout = nn.Dropout(0.1)
                    self.classifier = nn.Linear(
                        self.encoder.config.hidden_size, num_aspects * 4
                    )

                def forward_with_hidden(self, **inputs):
                    hidden = self.encoder(**inputs).last_hidden_state[:, 0]
                    logits = self.classifier(self.dropout(hidden)).reshape(
                        -1, self.num_aspects, 4
                    )
                    return logits, hidden

                def forward(self, **inputs):
                    logits, _ = self.forward_with_hidden(**inputs)
                    return logits

            self._tokenizer = PreTrainedTokenizerFast(
                tokenizer_file=str(self.ckpt_dir / "tokenizer" / "tokenizer.json"),
                bos_token="<s>",
                eos_token="</s>",
                unk_token="<unk>",
                sep_token="</s>",
                cls_token="<s>",
                pad_token="<pad>",
                mask_token="<mask>",
            )
            model = _BamiBERTABSA(self.ckpt_dir / "encoder", len(self._aspects))
            state = torch.load(
                self.ckpt_dir / "classifier.pt",
                map_location="cpu",
                weights_only=True,
            )
            model.classifier.load_state_dict(state)
            model.eval()
            self._model = model
            self._torch = torch
            self._torch_available = True
        except Exception:
            self._torch_available = False
            self._model = None

    def get_inventory(self) -> ModelInventoryResponse:
        self._ensure_loaded()
        return ModelInventoryResponse(
            modelVersion=MODEL_VERSION,
            checkpointPath=str(self.ckpt_dir),
            checkpointAvailable=self._checkpoint_available,
            torchAvailable=self._torch_available,
            trainedAspects=self._aspects,
            skincareAugmentedAspects=SKINCARE_AUGMENTED_ASPECTS,
            supportedCategories=list(ProductCategory),
            maxLength=self._max_length,
            validationScore=self._config.get("best_validation_score"),
        )

    def _run_lexicon_aspects(
        self, text: str, target_aspects: List[str]
    ) -> List[AspectSentimentItem]:
        lowered = text.lower()
        results: List[AspectSentimentItem] = []
        for asp in target_aspects:
            rules = LEXICON_RULES.get(asp)
            if not rules:
                continue
            pos_kw, neg_kw, neu_kw = rules
            if any(k in lowered for k in pos_kw):
                results.append(
                    AspectSentimentItem(
                        aspect=asp, sentiment=SentimentLabel.POSITIVE, confidence=0.85
                    )
                )
            elif any(k in lowered for k in neg_kw):
                results.append(
                    AspectSentimentItem(
                        aspect=asp, sentiment=SentimentLabel.NEGATIVE, confidence=0.82
                    )
                )
            elif any(k in lowered for k in neu_kw):
                results.append(
                    AspectSentimentItem(
                        aspect=asp, sentiment=SentimentLabel.NEUTRAL, confidence=0.75
                    )
                )
        return results

    @staticmethod
    def _fallback_hash_embedding(text: str, dim: int = 768) -> List[float]:
        """Deterministic L2-normalized 768-dim char-ngram vector when PyTorch is unavailable."""
        vec = [0.0] * dim
        cleaned = " ".join((text or "").lower().split())
        if not cleaned:
            return vec
        grams = [cleaned[i : i + 3] for i in range(max(1, len(cleaned) - 2))]
        for g in grams:
            digest = hashlib.md5(g.encode("utf-8")).digest()
            idx = int.from_bytes(digest[:2], "big") % dim
            sign = 1.0 if (digest[2] & 1) == 0 else -1.0
            vec[idx] += sign
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [round(v / norm, 6) for v in vec]

    def analyze_with_embedding(
        self, text: str, category: ProductCategory
    ) -> Tuple[ABSAAnalyzeResponse, List[float]]:
        """
        Single-pass BamiBERT forward extracting BOTH:
        1) 17-head calibrated aspect sentiments (`ABSAAnalyzeResponse`)
        2) L2-normalized 768-dim `[CLS]` sentence embedding (`cls_embedding`)
        """
        self._ensure_loaded()
        t0 = time.perf_counter()
        allowed_aspects = set(CATEGORY_ASPECTS[category])
        detected: List[AspectSentimentItem] = []
        cls_embedding: List[float] = []

        if self._torch_available and self._model is not None and self._tokenizer is not None:
            backend_mode = "bamibert-torch"
            formatted_text = text
            if self._config.get("source_prefix_mode") == "source_tag":
                cat_tag = {
                    ProductCategory.SKINCARE: "skincare",
                    ProductCategory.LIPSTICK: "lipstick",
                    ProductCategory.FASHION: None,
                }.get(category)
                if cat_tag:
                    formatted_text = f"[nguồn: {cat_tag}] {text}"
            inputs = self._tokenizer(
                formatted_text,
                truncation=True,
                max_length=self._max_length,
                return_tensors="pt",
            )
            with self._torch.no_grad():
                raw_logits, raw_hidden = self._model.forward_with_hidden(**inputs)
                logits = raw_logits[0].float()
                hidden_vec = raw_hidden[0].float()
                hidden_norm = self._torch.nn.functional.normalize(
                    hidden_vec.unsqueeze(0), p=2, dim=-1
                )[0]
                cls_embedding = [round(float(x), 6) for x in hidden_norm.tolist()]

                adjustments = self._config.get("logit_adjustments")
                if adjustments:
                    ind_key = {
                        ProductCategory.FASHION: "fashion",
                        ProductCategory.LIPSTICK: "beauty",
                        ProductCategory.SKINCARE: "skincare",
                    }[category]
                    src_key = {
                        ProductCategory.FASHION: None,
                        ProductCategory.LIPSTICK: "lipstick",
                        ProductCategory.SKINCARE: "skincare",
                    }[category]
                    raw_adj = None
                    if src_key and src_key in adjustments.get("by_source", {}):
                        raw_adj = adjustments["by_source"][src_key]
                    elif ind_key in adjustments.get("by_industry", {}):
                        raw_adj = adjustments["by_industry"][ind_key]
                    if raw_adj is not None:
                        cal_aspects = adjustments.get("aspects", self._aspects)
                        by_name = {n: row for n, row in zip(cal_aspects, raw_adj)}
                        delta_rows = [
                            by_name.get(a, [0.0, 0.0, 0.0, 0.0]) for a in self._aspects
                        ]
                        logits = logits + self._torch.tensor(
                            delta_rows, dtype=logits.dtype, device=logits.device
                        )
                probs = self._torch.softmax(logits, dim=-1)
                preds = probs.argmax(dim=-1)

            for i, asp in enumerate(self._aspects):
                if asp not in allowed_aspects:
                    continue
                cls_idx = int(preds[i].item())
                cls_name = self._classes[cls_idx]
                if cls_name == "not_mentioned":
                    continue
                conf = round(float(probs[i, cls_idx].item()), 4)
                detected.append(
                    AspectSentimentItem(
                        aspect=asp,
                        sentiment=SentimentLabel(cls_name.upper()),
                        confidence=conf,
                    )
                )

            if category == ProductCategory.SKINCARE:
                untrained = set(self._config.get("untrained_aspects", []))
                missing_skincare = [
                    asp
                    for asp in SKINCARE_AUGMENTED_ASPECTS
                    if asp not in self._aspects or asp in untrained
                ]
                if missing_skincare:
                    detected.extend(
                        self._run_lexicon_aspects(text, missing_skincare)
                    )
        else:
            backend_mode = "rule-fallback"
            detected = self._run_lexicon_aspects(text, CATEGORY_ASPECTS[category])
            cls_embedding = self._fallback_hash_embedding(text)

        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        response = ABSAAnalyzeResponse(
            modelVersion=MODEL_VERSION,
            category=category,
            inferenceTimeMs=elapsed_ms,
            backendMode=backend_mode,
            aspects=detected,
        )
        return response, cls_embedding

    def analyze(self, text: str, category: ProductCategory) -> ABSAAnalyzeResponse:
        response, _ = self.analyze_with_embedding(text, category)
        return response


absa_service = ABSAService()
