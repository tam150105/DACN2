import math
import os
import re
import time
import unicodedata
from pathlib import Path
from typing import List, Optional, Tuple

from ..model_absa.schemas import AspectSentimentItem, SentimentLabel
from ..model_absa.service import WORKSPACE_ROOT, absa_service
from .schemas import ReviewEvaluateRequest, ReviewEvaluateResponse, ReviewTrustSignals

SPAM_PROBE_PATH = Path(
    os.getenv(
        "SPAM_PROBE_CHECKPOINT",
        str(WORKSPACE_ROOT / "models" / "spam_probe" / "spam_probe.pt"),
    )
)

# Vietnamese e-commerce spam / coin-farming patterns (ViSpamReviews taxonomy)
COIN_FARMING_PATTERNS = [
    r"\bnhan\s*xu\b",
    r"\blay\s*xu\b",
    r"\bmang\s+tinh\s+chat\s+nhan\s+xu\b",
    r"\bhinh\s+anh\s+(?:chi\s+)?mang\s+tinh\s+chat\b",
    r"\bvideo\s+(?:chi\s+)?mang\s+tinh\s+chat\b",
    r"\bminh\s+hoa\s+nhan\s+xu\b",
    r"\bchua\s+dung\s+(?:nhung\s+)?(?:van\s+)?cho\s+5\s*(?:sao|\*)\b",
    r"\bmua\s+ngay\s+keo\s+lo\b",
    r"\b100\s*diem\s*khong\s*co\s*nhung\b",
]
CONTACT_OR_LINK_PATTERNS = [
    r"https?://\S+",
    r"\b(?:zalo|zl|fb|facebook|tele|telegram|ib|inbox)\s*[:\-]?\s*0?\d{8,11}\b",
    r"(?<!\d)0(?:3|5|7|8|9)\d{8}(?!\d)",
    r"\b(?:tuyen\s+ctv|viec\s+lam\s+tai\s+nha|kiem\s+tien\s+online)\b",
]
REPEATED_CHAR_REGEX = re.compile(r"(.)\1{4,}", re.IGNORECASE)
GIBBERISH_TOKEN_REGEX = re.compile(r"\b(?:asdf|qwer|zxcv|jkl|hjkl|aaaa|kkkk|hhhh){1,}\b", re.IGNORECASE)

# Thresholds calibrated so short honest buyer reviews ("Hàng ổn nha", short honest complaints)
# are NEVER falsely flagged; only near-identical copy-paste seeding (>= 0.95) triggers duplicate penalty
SIMILARITY_SUSPICIOUS_THRESHOLD = 0.95
BURST_REVIEW_COUNT_THRESHOLD = 5
FAST_REVIEW_MINUTES_THRESHOLD = 2.0
SUSPICIOUS_SPAM_PROB_THRESHOLD = 0.55


def _strip_accents_lower(text: str) -> str:
    norm = unicodedata.normalize("NFD", (text or "").replace("đ", "d").replace("Đ", "d"))
    cleaned = "".join(ch for ch in norm if unicodedata.category(ch) != "Mn")
    return " ".join(cleaned.lower().split())


def _sigmoid(x: float) -> float:
    if x >= 0:
        z = math.exp(-x)
        return 1.0 / (1.0 + z)
    z = math.exp(x)
    return z / (1.0 + z)


def compute_max_cosine_similarity(
    embedding: List[float], existing_embeddings: List[List[float]]
) -> float:
    """Computes max cosine similarity against prior product review embeddings."""
    if not embedding or not existing_embeddings:
        return 0.0
    dim = len(embedding)
    norm_a = math.sqrt(sum(v * v for v in embedding))
    if norm_a <= 1e-12:
        return 0.0

    best = 0.0
    for other in existing_embeddings:
        if len(other) != dim:
            continue
        norm_b = math.sqrt(sum(v * v for v in other))
        if norm_b <= 1e-12:
            continue
        dot = sum(a * b for a, b in zip(embedding, other))
        sim = dot / (norm_a * norm_b)
        if sim > best:
            best = sim
    return round(max(0.0, min(1.0, best)), 4)


def detect_sentiment_rating_mismatch(
    rating: int, aspects: List[AspectSentimentItem]
) -> bool:
    """Detects stark contradiction between star rating and BamiBERT aspect sentiments."""
    if not aspects:
        return False
    pos_cnt = sum(1 for a in aspects if a.sentiment == SentimentLabel.POSITIVE)
    neg_cnt = sum(1 for a in aspects if a.sentiment == SentimentLabel.NEGATIVE)
    if rating >= 4 and neg_cnt > pos_cnt and neg_cnt >= 1:
        return True
    if rating <= 2 and pos_cnt > neg_cnt and neg_cnt == 0:
        return True
    return False


class ReviewTrustService:
    """
    DAC-18 (`D-038`): Single-pass BamiBERT 17-head ABSA + 768-d semantic similarity
    + hollow-praise / rating-mismatch checks + pluggable Spam Probe Head & behavioral signals.
    """

    def __init__(self) -> None:
        self._probe_checked = False
        self._probe_model = None
        self._torch = None

    def _ensure_probe_loaded(self) -> None:
        if self._probe_checked:
            return
        self._probe_checked = True
        if not SPAM_PROBE_PATH.is_file():
            return
        try:
            import torch
            import torch.nn as nn

            state = torch.load(SPAM_PROBE_PATH, map_location="cpu", weights_only=True)
            in_dim = int(state.get("in_dim", 768))
            probe = nn.Linear(in_dim, 1)
            probe.load_state_dict(state["state_dict"])
            probe.eval()
            self._probe_model = probe
            self._torch = torch
        except Exception:
            self._probe_model = None

    def _score_text_spam_logit(
        self, raw_text: str, cls_embedding: List[float]
    ) -> Tuple[float, str, List[str]]:
        """
        Returns (spam_logit_delta, spam_model_mode, triggered_text_reasons).
        Uses trained `spam_probe.pt` (ViSpamReviews v2) when present, otherwise calibrated hybrid rules.
        """
        self._ensure_probe_loaded()
        reasons: List[str] = []
        norm_text = _strip_accents_lower(raw_text)
        text_delta = 0.0

        # Check explicit Vietnamese spam / coin-farming / contact-link patterns
        has_coin_farming = any(re.search(p, norm_text) for p in COIN_FARMING_PATTERNS)
        has_contact_link = any(re.search(p, norm_text) for p in CONTACT_OR_LINK_PATTERNS)
        has_repeated_chars = bool(REPEATED_CHAR_REGEX.search(raw_text))
        has_gibberish = bool(GIBBERISH_TOKEN_REGEX.search(norm_text))

        words = norm_text.split()
        unique_ratio = (len(set(words)) / len(words)) if words else 1.0
        has_word_spam_repeat = len(words) >= 6 and unique_ratio < 0.45

        if has_contact_link:
            text_delta += 3.6
            reasons.append("Chứa đường dẫn, số điện thoại hoặc nội dung quảng cáo/rác")
        if has_coin_farming:
            text_delta += 2.9
            reasons.append("Nội dung mang dấu hiệu cày xu hoặc khen mẫu rập khuôn")
        if has_repeated_chars or has_gibberish or has_word_spam_repeat:
            text_delta += 2.3
            reasons.append("Chứa chuỗi ký tự hoặc từ ngữ lặp vô nghĩa")

        if self._probe_model is not None and self._torch is not None and len(cls_embedding) == 768:
            with self._torch.no_grad():
                vec = self._torch.tensor([cls_embedding], dtype=self._torch.float32)
                probe_logit = float(self._probe_model(vec).item())
            return probe_logit + text_delta, "bamibert-spam-probe", reasons

        return text_delta, "calibrated-hybrid", reasons

    def evaluate(self, req: ReviewEvaluateRequest) -> ReviewEvaluateResponse:
        t0 = time.perf_counter()

        # 1. Single-pass BamiBERT forward: 17-head ABSA + 768-dim L2-normalized [CLS] vector
        absa_res, cls_embedding = absa_service.analyze_with_embedding(
            text=req.text,
            category=req.category,
        )
        aspects = absa_res.aspects

        # 2. Semantic plagiarism / coordinated seeding check via 768-d cosine similarity
        max_similarity = compute_max_cosine_similarity(
            cls_embedding, req.existingEmbeddings
        )

        # 3. Hollow praise & rating-sentiment contradiction checks from 17-head BamiBERT
        is_hollow_praise = req.rating == 5 and len(aspects) == 0
        sentiment_mismatch = detect_sentiment_rating_mismatch(req.rating, aspects)

        # 4. Order behavior signals (gracefully skipped when None, e.g. CSV audit)
        is_fast_review = (
            req.minutesFromDeliveryToReview is not None
            and req.minutesFromDeliveryToReview < FAST_REVIEW_MINUTES_THRESHOLD
        )
        is_burst_review = req.recentReviewCountLast15m >= BURST_REVIEW_COUNT_THRESHOLD

        # 5. Calibrated Logistic Fusion -> p_spam in [0, 1], credibilityWeight c_i = 1 - p_spam
        text_delta, spam_mode, reasons = self._score_text_spam_logit(
            req.text, cls_embedding
        )

        # Base prior log-odds = -2.75 => honest detailed review gets p_spam ~ 0.06 (c_i ~ 0.94)
        logit = -2.75 + text_delta

        if max_similarity >= SIMILARITY_SUSPICIOUS_THRESHOLD:
            # Strong semantic duplicate signal (0.95 -> +2.8, 0.99+ -> +4.2)
            sim_boost = 2.8 + min(1.5, (max_similarity - SIMILARITY_SUSPICIOUS_THRESHOLD) * 35.0)
            logit += sim_boost
            reasons.append(
                f"Nội dung rất giống ({round(max_similarity * 100)}%, nghi trùng lặp) với một đánh giá khác của sản phẩm này"
            )

        if is_hollow_praise:
            # Mild alone (+1.1 => p_spam ~ 0.16, c_i ~ 0.84 -> honest short review NOT flagged!)
            # Stronger if combined with long generic hype (> 8 words, 0 aspects)
            word_count = len(req.text.split())
            logit += 1.8 if word_count >= 10 else 1.1
            reasons.append(
                "Đánh giá 5 sao nhưng không đề cập bất kỳ khía cạnh thực chất nào của sản phẩm"
            )

        if sentiment_mismatch:
            logit += 2.6
            reasons.append(
                "Mâu thuẫn giữa điểm sao và cảm xúc phân tích từ nội dung đánh giá"
            )

        if is_fast_review:
            logit += 1.4
            reasons.append(
                f"Đánh giá quá nhanh ({req.minutesFromDeliveryToReview:.1f} phút) sau khi xác nhận nhận hàng"
            )

        if is_burst_review:
            logit += 1.8
            reasons.append(
                f"Xuất hiện dồn dập ({req.recentReviewCountLast15m} đánh giá trong 15 phút)"
            )

        spam_prob = round(max(0.01, min(0.99, _sigmoid(logit))), 4)
        credibility_weight = round(max(0.0, min(1.0, 1.0 - spam_prob)), 4)
        is_suspicious = spam_prob >= SUSPICIOUS_SPAM_PROB_THRESHOLD

        # Only surface suspicionReasons when flagged suspicious or mildly warned
        final_reasons = reasons if is_suspicious else []

        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return ReviewEvaluateResponse(
            modelVersion=absa_res.modelVersion,
            spamModelMode=spam_mode,
            category=req.category,
            aspects=aspects,
            clsEmbedding=cls_embedding,
            trustSignals=ReviewTrustSignals(
                spamProb=spam_prob,
                maxSimilarity=max_similarity,
                isHollowPraise=is_hollow_praise,
                sentimentRatingMismatch=sentiment_mismatch,
                minutesFromDeliveryToReview=req.minutesFromDeliveryToReview,
                isBurstReview=is_burst_review,
            ),
            credibilityWeight=credibility_weight,
            isSuspicious=is_suspicious,
            suspicionReasons=final_reasons,
            latencyMs=elapsed_ms,
        )


review_trust_service = ReviewTrustService()
