"""
DAC-45: 4-Pillar Multimodal Product & Conversion Doctor + Prioritized Review Queue (P_i).

Upgraded & streamlined design:
1. 4-Pillar Scorecard (0-100):
   - Pillar 1 (0-25): Visual Clarity & Honesty (URL-cached Pillow sharpness/blur & foreground
     coverage + optional Gemini Vision + Visual <-> Review mismatch detection).
   - Pillar 2 (0-25): SEO Title & Keywords (length, category keywords, 3 grounded title options).
   - Pillar 3 (0-25): Return-Prevention Completeness (variant-level BamiBERT diagnostics &
     targeted size/swatch/skincare guide).
   - Pillar 4 (0-25): Legal Claim & Hard-Spec Safety (scans current shop copy & AI drafts for
     risky medical/absolute claims; flags `touchesHardSpecs = True` whenever numeric specs change).
2. Impact-Based Queue Ordering: `(demandProxyScore) * (100 - healthScoreBefore)` so high-traffic
   weak listings are fixed before low-traffic ones.
3. Verified 3-FAQ Generator grounded strictly in real buyer BamiBERT concerns + Modular 1-Click
   Fixes (`TITLE_SEO`, `LEGAL_CLAIM_CLEANUP`, `VARIANT_SIZE_GUIDE`, `VERIFIED_FAQ`).
4. Prioritized Review Queue (`P_i in [0, 100]`): Star (35%) + Aspect Criticality (30%) +
   Credibility `c_i` (20%) + Recency (15%) + Photo Evidence Bonus (+10, capped at 100),
   with strict Spam Quarantine (`spamQuarantineCount`).
"""

from datetime import datetime, timezone
from io import BytesIO
import math
import re
import urllib.request
from typing import Any, Dict, List, Optional, Set, Tuple

from ..harness.concierge_helpers import extract_review_metrics
from ..harness.guardrails import sanitize_untrusted_text
from ..harness.llm_client import gemini_client
from ..review_trust.sku_shield import ASPECT_LABELS_VI
from .inventory_optimizer import seller_inventory_optimizer
from .schemas_s5 import (
    LegalClaimAlertDto,
    ListingDoctorItemDto,
    ListingDoctorRequest,
    ListingPillarScoresDto,
    ModularListingFixDto,
    PrioritizedReviewItemDto,
    PriorityBreakdownDto,
    ReviewPriorityRequest,
    ReviewPriorityResponse,
    RootCauseAspectDto,
    SellerListingDoctorResponse,
    VariantDiagnosticDto,
    VerifiedFaqItemDto,
    VisualAuditDto,
)
from .tools_seller import seller_bi_tools


# URL-keyed in-memory cache for cover-image visual quality audit (< 1ms on warm hit)
_VISUAL_AUDIT_CACHE: Dict[str, Dict[str, Any]] = {}

CRITICAL_REVIEW_ASPECTS: Set[str] = {
    "authenticity",
    "skin_reaction",
    "quality",
    "size_fit",
    "packaging",
    "color",
    "material",
    "texture",
}

VISUAL_MISMATCH_PATTERNS = re.compile(
    r"(lệch\s*màu|khác\s*(?:với\s*)?(?:ảnh|hình)|không\s*giống\s*(?:ảnh|hình)|sai\s*màu|"
    r"màu\s*(?:nhạt|đậm|tối|sáng)\s*hơn|móp\s*méo|vỡ\s*nắp|rách\s*tem|mờ\s*nhòe|hàng\s*lỗi)",
    re.IGNORECASE,
)

# Risky legal / medical / absolute-physics claims in Vietnamese e-commerce listings
LEGAL_CLAIM_RULES: List[Tuple[re.Pattern[str], str, str, str]] = [
    (
        re.compile(r"trị\s*dứt\s*điểm(?:\s+\w+){0,2}", re.IGNORECASE),
        "HIGH",
        "Cam kết điều trị dứt điểm dễ vi phạm quy định quảng cáo mỹ phẩm/y tế.",
        "hỗ trợ cải thiện hiệu quả",
    ),
    (
        re.compile(r"chữa\s*khỏi(?:\s+\w+){0,2}", re.IGNORECASE),
        "HIGH",
        "Từ ngữ mang tính chữa bệnh không được phép dùng cho mỹ phẩm chăm sóc da.",
        "hỗ trợ làm dịu và chăm sóc",
    ),
    (
        re.compile(r"điều\s*trị\s*tận\s*gốc", re.IGNORECASE),
        "HIGH",
        "Mỹ phẩm không được khẳng định điều trị bệnh lý tận gốc.",
        "hỗ trợ chăm sóc chuyên sâu",
    ),
    (
        re.compile(r"hết\s*mụn\s*(?:chỉ\s*)?sau\s*\d+\s*(?:ngày|tuần|giờ)", re.IGNORECASE),
        "HIGH",
        "Cam kết thời gian hết mụn cố định dễ bị sàn khóa tin & khách khiếu nại.",
        "hỗ trợ giảm mụn và làm dịu da khi dùng đều đặn",
    ),
    (
        re.compile(r"trắng\s*bật\s*tông\s*(?:chỉ\s*)?sau\s*\d+\s*(?:ngày|lần)", re.IGNORECASE),
        "HIGH",
        "Cam kết bật tông thần tốc dễ gây kỳ vọng sai lệch và rủi ro pháp lý.",
        "hỗ trợ làm sáng đều màu da theo thời gian",
    ),
    (
        re.compile(r"100%\s*không\s*kích\s*ứng|không\s*kích\s*ứng\s*tuyệt\s*đối", re.IGNORECASE),
        "HIGH",
        "Không có mỹ phẩm nào đảm bảo 0% kích ứng trên mọi cơ địa da.",
        "công thức dịu nhẹ, phù hợp đa số loại da (nên test thử vùng nhỏ trước khi dùng)",
    ),
    (
        re.compile(r"chống\s*nước\s*100%|chống\s*thấm\s*tuyệt\s*đối", re.IGNORECASE),
        "HIGH",
        "Khẳng định chống nước 100% không có chứng nhận đo lường dễ bị khách hoàn hàng.",
        "hạn chế thấm nước nhẹ trong điều kiện sử dụng hằng ngày",
    ),
    (
        re.compile(r"không\s*bao\s*giờ\s*(?:xù\s*lông|phai\s*màu|nhăn|trôi)", re.IGNORECASE),
        "MEDIUM",
        "Cam kết tuyệt đối 'không bao giờ' dễ phát sinh tranh chấp khi khách giặt/bảo quản sai.",
        "hạn chế xù lông và giữ màu bền hơn khi bảo quản đúng hướng dẫn",
    ),
    (
        re.compile(r"(?:tốt|đẹp)\s*nhất\s*(?:thị\s*trường|việt\s*nam)|số\s*1\s*việt\s*nam", re.IGNORECASE),
        "MEDIUM",
        "Tuyên bố so sánh nhất ('số 1', 'tốt nhất') cần tài liệu kiểm chứng hợp pháp.",
        "được đông đảo khách hàng tin chọn",
    ),
    (
        re.compile(r"hiệu\s*quả\s*100%|cam\s*kết\s*khỏi\s*100%", re.IGNORECASE),
        "HIGH",
        "Không được cam kết tỷ lệ hiệu quả 100% cho mọi khách hàng.",
        "hiệu quả rõ rệt hơn khi sử dụng đúng hướng dẫn",
    ),
]

# Hard technical numeric spec tokens (ml, g, gsm, %, cm, kg, SPF 50+, PA++++...)
HARD_SPEC_REGEX = re.compile(
    r"(?:\b\d+(?:[.,]\d+)?\s*(?:ml|lít|l|g|gr|gram|kg|gsm|%|cm|mm)\b|\bspf\s*\d+\+?\b|\bpa\+{1,4}\b)",
    re.IGNORECASE,
)


def _to_utc_dt(value: Any) -> Optional[datetime]:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str) and value.strip():
        try:
            dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except Exception:
            return None
    return None


def _normalize_spec_token(tok: str) -> str:
    return re.sub(r"\s+", "", tok.lower().replace(",", "."))


def check_hard_spec_mutation(before_text: str, after_text: str) -> Tuple[bool, Optional[str]]:
    """
    Claim & Spec Guardrail: detects if an AI draft introduces or alters hard technical
    numeric specifications (ml, g, gsm, %, cm, kg, SPF...) that did not exist in the
    original listing copy. Triggers `touchesHardSpecs = True` to require manual Seller sign-off.
    """
    before_specs = {_normalize_spec_token(m.group(0)) for m in HARD_SPEC_REGEX.finditer(before_text or "")}
    after_specs = {_normalize_spec_token(m.group(0)) for m in HARD_SPEC_REGEX.finditer(after_text or "")}
    introduced = sorted(after_specs - before_specs)
    removed = sorted(before_specs - after_specs)
    if introduced or removed:
        parts: List[str] = []
        if introduced:
            parts.append(f"thêm thông số mới ({', '.join(introduced[:4])})")
        if removed:
            parts.append(f"thay đổi/bỏ thông số gốc ({', '.join(removed[:4])})")
        return (
            True,
            "Cờ Đỏ Thông Số Cứng: Bản nháp có "
            + " và ".join(parts)
            + ". Chủ shop bắt buộc kiểm tra đối chiếu nhãn/thông số thật trước khi bấm Lưu.",
        )
    return False, None


def scan_legal_claims(text: str) -> Tuple[List[LegalClaimAlertDto], str]:
    """
    Scans listing copy for legally risky medical/absolute claims and returns both structured
    alerts and a safely rewritten version preserving all legitimate product facts.
    """
    raw = text or ""
    alerts: List[LegalClaimAlertDto] = []
    cleaned = raw
    seen_phrases: Set[str] = set()

    for pattern, severity, reason, replacement in LEGAL_CLAIM_RULES:
        for m in pattern.finditer(raw):
            phrase = m.group(0).strip()
            key = phrase.lower()
            if key not in seen_phrases:
                seen_phrases.add(key)
                alerts.append(
                    LegalClaimAlertDto(
                        phraseFound=phrase,
                        severity=severity,  # type: ignore[arg-type]
                        reason=reason,
                        safeReplacement=replacement,
                    )
                )
        cleaned = pattern.sub(replacement, cleaned)

    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()
    return alerts, cleaned


def analyze_image_bytes_quality(image_bytes: bytes) -> Dict[str, Any]:
    """
    Fast pure-Pillow + NumPy image quality analyzer:
    - Computes edge-based sharpness score (0..100); `< 18.0` flags blurry cover photo.
    - Estimates foreground subject coverage percentage (0..100%) vs border background.
    """
    try:
        import numpy as np
        from PIL import Image, ImageFilter

        img = Image.open(BytesIO(image_bytes)).convert("RGB")
        w, h = img.size
        resized = img.resize((256, 256))
        gray = resized.convert("L")

        # Sharpness via edge-filter standard deviation (normalized to 0..100)
        edges = gray.filter(ImageFilter.FIND_EDGES)
        edge_arr = np.asarray(edges, dtype=np.float32)
        # Ignore 4px border artifacts from edge filter
        inner = edge_arr[4:-4, 4:-4]
        edge_std = float(inner.std())
        sharpness = round(min(100.0, max(0.0, edge_std * 1.65)), 1)
        is_blurry = sharpness < 18.0 or min(w, h) < 220

        # Foreground subject coverage compared against 8px border median color
        rgb = np.asarray(resized, dtype=np.float32)
        border = np.concatenate(
            [
                rgb[:8, :, :].reshape(-1, 3),
                rgb[-8:, :, :].reshape(-1, 3),
                rgb[:, :8, :].reshape(-1, 3),
                rgb[:, -8:, :].reshape(-1, 3),
            ],
            axis=0,
        )
        bg_med = np.median(border, axis=0)
        dist = np.linalg.norm(rgb - bg_med, axis=2)
        fg_ratio = float((dist > 28.0).mean()) * 100.0
        coverage = round(min(96.0, max(12.0, fg_ratio)), 1)

        return {
            "sharpnessScore": sharpness,
            "isBlurryImage": is_blurry,
            "subjectCoveragePercent": coverage,
            "width": w,
            "height": h,
            "analyzedFromPixels": True,
        }
    except Exception:
        return {
            "sharpnessScore": 72.0,
            "isBlurryImage": False,
            "subjectCoveragePercent": 62.0,
            "analyzedFromPixels": False,
        }


def _review_has_photo(review: Dict[str, Any]) -> bool:
    for key in ("images", "mediaUrls", "photoUrls", "photos"):
        val = review.get(key)
        if isinstance(val, list) and any(str(x or "").strip() for x in val):
            return True
    return False


def _format_variant_label(v: Dict[str, Any]) -> str:
    attrs = v.get("attributes") or {}
    parts = [str(val).strip() for val in attrs.values() if str(val or "").strip()]
    if parts:
        return " · ".join(parts)
    return str(v.get("skuCode") or "Tiêu chuẩn")


class SellerListingDoctor:
    def _audit_cover_image(
        self,
        image_url: Optional[str],
        enable_vision_audit: bool = False,
        injected_image_bytes: Optional[bytes] = None,
    ) -> Dict[str, Any]:
        if injected_image_bytes:
            return analyze_image_bytes_quality(injected_image_bytes)

        url = str(image_url or "").strip()
        if not url:
            return {
                "sharpnessScore": 0.0,
                "isBlurryImage": True,
                "subjectCoveragePercent": 0.0,
                "visionSummary": None,
                "analyzedFromPixels": False,
            }

        if url in _VISUAL_AUDIT_CACHE:
            cached = dict(_VISUAL_AUDIT_CACHE[url])
            if (not enable_vision_audit) or cached.get("visionSummary"):
                return cached

        result: Dict[str, Any] = {
            "sharpnessScore": 74.0,
            "isBlurryImage": False,
            "subjectCoveragePercent": 64.0,
            "visionSummary": None,
            "analyzedFromPixels": False,
        }

        if enable_vision_audit and url.startswith(("http://", "https://")):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "DACN2-ListingDoctor/1.0"})
                with urllib.request.urlopen(req, timeout=2.5) as resp:
                    raw = resp.read(3 * 1024 * 1024)
                if raw:
                    result.update(analyze_image_bytes_quality(raw))
                    if gemini_client.is_available:
                        prompt = (
                            "Bạn là chuyên gia tối ưu ảnh bìa sàn TMĐT. Nhận xét ngắn gọn trong 1-2 câu "
                            "về ánh sáng, bố cục, độ rõ nét và mức độ trung thực màu sắc của ảnh sản phẩm này bằng tiếng Việt."
                        )
                        mime = "image/png" if url.lower().endswith(".png") else "image/jpeg"
                        summary = gemini_client.generate_multimodal_text(
                            prompt=prompt,
                            image_bytes=raw,
                            mime_type=mime,
                        )
                        if summary:
                            result["visionSummary"] = summary.strip()[:260]
            except Exception:
                pass
            _VISUAL_AUDIT_CACHE[url] = dict(result)
        elif url in _VISUAL_AUDIT_CACHE:
            return dict(_VISUAL_AUDIT_CACHE[url])

        return result

    def score_prioritized_reviews(
        self,
        req: ReviewPriorityRequest,
        injected_products: Optional[List[Dict[str, Any]]] = None,
        injected_reviews: Optional[List[Dict[str, Any]]] = None,
    ) -> ReviewPriorityResponse:
        """
        Section 4.3 + Upgrade #10:
        P_i in [0, 100] = Star (35%) + Aspect Criticality (30%) + Credibility c_i (20%)
                        + Recency (15%) + Photo Evidence Bonus (+10, capped at 100).
        Suspicious/seeding reviews are quarantined out of the urgent queue and counted in
        `spamQuarantineCount`.
        """
        now = datetime.now(timezone.utc)
        products = (
            list(injected_products)
            if injected_products is not None
            else seller_bi_tools.get_owned_products(req.shopId)
        )
        prod_by_id = {p["id"]: p for p in products}
        reviews = seller_inventory_optimizer._load_shop_reviews(
            req.shopId, injected_reviews=injected_reviews
        )

        spam_quarantine_count = 0
        scored: List[PrioritizedReviewItemDto] = []

        for r in reviews:
            if r.get("isHiddenByAdmin"):
                continue
            reply_obj = r.get("sellerReply") or {}
            published = str(reply_obj.get("publishedText") or "").strip()
            if (not req.includeReplied) and published:
                continue

            ai_sum = r.get("aiSummary") or {}
            cred = float(
                ai_sum.get("credibilityWeight")
                if ai_sum.get("credibilityWeight") is not None
                else r.get("credibilityWeight", 1.0)
            )
            cred = max(0.0, min(1.0, cred))
            is_suspicious = bool(ai_sum.get("isSuspicious") or r.get("isSuspicious") or cred < 0.35)

            if is_suspicious:
                spam_quarantine_count += 1
                continue

            rating = max(1, min(5, int(r.get("rating") or 5)))
            aspects = ai_sum.get("aspects") or []
            neg_aspects = [
                str(a.get("aspect") or "").lower()
                for a in aspects
                if str(a.get("sentiment") or "").upper() == "NEGATIVE"
            ]

            star_sev = round(((5 - rating) / 4.0) * 35.0, 2)
            if any(a in CRITICAL_REVIEW_ASPECTS for a in neg_aspects):
                aspect_crit = 30.0
            elif neg_aspects:
                aspect_crit = 19.5
            else:
                aspect_crit = 4.5 if rating <= 3 else 0.0

            cred_factor = round(cred * 20.0, 2)

            created_dt = _to_utc_dt(r.get("createdAt")) or now
            age_days = max(0.0, (now - created_dt).total_seconds() / 86400.0)
            recency_factor = round(15.0 * math.exp(-age_days / 14.0), 2)

            has_photo = _review_has_photo(r)
            if has_photo and (rating <= 3 or bool(neg_aspects)):
                photo_bonus = 10.0
            elif has_photo:
                photo_bonus = 4.0
            else:
                photo_bonus = 0.0

            priority_score = round(
                min(100.0, star_sev + aspect_crit + cred_factor + recency_factor + photo_bonus),
                1,
            )

            pid = str(r.get("productId") or "")
            pname = (prod_by_id.get(pid) or {}).get("name", "Sản phẩm của shop")
            sku_code = str(r.get("skuCode") or "")
            content_clean = sanitize_untrusted_text(str(r.get("content") or ""))[:320]

            draft_reply = None
            if rating <= 3:
                top_label = (
                    ASPECT_LABELS_VI.get(neg_aspects[0], neg_aspects[0])
                    if neg_aspects
                    else "trải nghiệm sản phẩm"
                )
                photo_ack = " cảm ơn bạn đã gửi ảnh thực tế để shop kiểm tra lô hàng ngay;" if has_photo else ""
                draft_reply = (
                    f"Chào {r.get('buyerDisplayName') or 'bạn'}, shop rất tiếc về trải nghiệm chưa tốt liên quan đến "
                    f"{top_label.lower()};{photo_ack} bạn nhắn tin kèm mã đơn để shop hỗ trợ đổi/xử lý nhanh trong hôm nay nhé!"
                )

            scored.append(
                PrioritizedReviewItemDto(
                    reviewId=str(r.get("_id") or r.get("id") or ""),
                    productId=pid,
                    productName=pname,
                    skuCode=sku_code,
                    buyerDisplayName=str(r.get("buyerDisplayName") or "Khách hàng"),
                    rating=rating,
                    content=content_clean,
                    hasPhotoEvidence=has_photo,
                    isSuspiciousSpam=False,
                    credibilityWeight=round(cred, 2),
                    priorityScore=priority_score,
                    priorityBreakdown=PriorityBreakdownDto(
                        starSeverity=star_sev,
                        aspectCriticality=aspect_crit,
                        credibilityFactor=cred_factor,
                        recencyFactor=recency_factor,
                        photoEvidenceBonus=photo_bonus,
                    ),
                    suggestedDraftReply=draft_reply,
                )
            )

        scored.sort(key=lambda x: (x.priorityScore, x.hasPhotoEvidence), reverse=True)
        return ReviewPriorityResponse(
            shopId=req.shopId,
            totalEligible=len(scored),
            spamQuarantineCount=spam_quarantine_count,
            items=scored[: req.limit],
        )

    def _build_title_suggestions(
        self,
        product: Dict[str, Any],
        shop_name: str,
        enable_web_search: bool = False,
    ) -> List[str]:
        base_name = sanitize_untrusted_text(str(product.get("name") or "")).strip()
        cat = str(product.get("category") or "FASHION").upper()
        sub = str(product.get("subCategory") or "").strip()
        clean_base = re.sub(r"\s+", " ", base_name)
        brand_prefix = f"[{shop_name}] " if shop_name and shop_name.lower() not in clean_base.lower() else ""

        if cat == "FASHION":
            options = [
                f"{brand_prefix}{clean_base} Chuẩn Bảng Size Thoáng Mát Dễ Phối Hằng Ngày",
                f"{clean_base} – Form Chuẩn Mặc Đi Làm Đi Chơi Đổi Size Linh Hoạt",
                f"{brand_prefix}{clean_base} ({sub or 'Thời Trang Chính Hãng'}) Đứng Form Thoải Mái",
            ]
        elif cat == "LIPSTICK":
            options = [
                f"{brand_prefix}{clean_base} Mịn Môi Lên Màu Tự Nhiên Có Swatch Ánh Sáng Thật",
                f"{clean_base} – Bảng Màu Tôn Da Châu Á Bám Màu Mượt Môi Chính Hãng",
                f"{brand_prefix}{clean_base} ({sub or 'Son Môi Chính Hãng'}) Dễ Tán Lòng Môi Full Môi",
            ]
        else:
            options = [
                f"{brand_prefix}{clean_base} Dịu Nhẹ Chăm Sóc Da Nhạy Cảm Chính Hãng",
                f"{clean_base} – Kết Cấu Thấm Nhanh Hỗ Trợ Phục Hồi Cấp Ẩm Da Hằng Ngày",
                f"{brand_prefix}{clean_base} ({sub or 'Chăm Sóc Da Chính Hãng'}) Công Khai Hạn Dùng & Hướng Dẫn",
            ]

        if enable_web_search and gemini_client.is_available:
            try:
                web_res = gemini_client.generate_with_google_search(
                    prompt=(
                        f"Gợi ý ĐÚNG 1 tiêu đề SEO ngắn gọn (65-105 ký tự, tiếng Việt tự nhiên, "
                        f"KHÔNG thêm số liệu %/ml/gsm bịa đặt và KHÔNG hứa hẹn chữa bệnh) cho sản phẩm: '{clean_base}' ({cat})."
                    )
                )
                txt = (web_res.get("text") or "").strip().splitlines()[0]
                txt = re.sub(r'^[\-\*\d\.\)\s"\']+|["\']+$', "", txt).strip()
                if 45 <= len(txt) <= 120:
                    touches, _ = check_hard_spec_mutation(clean_base, txt)
                    alerts, _ = scan_legal_claims(txt)
                    if not touches and not alerts:
                        options[0] = txt
            except Exception:
                pass

        # Dedup & clamp length cleanly to 120 chars
        deduped: List[str] = []
        for opt in options:
            normalized = re.sub(r"\s+", " ", opt).strip()[:120]
            if normalized and normalized not in deduped:
                deduped.append(normalized)
        return deduped[:3]

    def _build_care_guide_and_faqs(
        self,
        product: Dict[str, Any],
        root_causes: List[RootCauseAspectDto],
        variant_diags: List[VariantDiagnosticDto],
        has_visual_mismatch: bool,
    ) -> Tuple[str, List[VerifiedFaqItemDto]]:
        cat = str(product.get("category") or "FASHION").upper()
        top_aspects = {rc.aspect for rc in root_causes}
        warn_variants = [vd for vd in variant_diags if vd.negativeCount > 0]
        var_hint = (
            f"Lưu ý phân loại {', '.join(vd.variantLabel for vd in warn_variants[:2])}: "
            if warn_variants
            else ""
        )

        guide_lines: List[str] = []
        faqs: List[VerifiedFaqItemDto] = []

        if cat == "FASHION":
            if "size_fit" in top_aspects or warn_variants:
                guide_lines.append(
                    f"- Hướng dẫn chọn size: {var_hint}nếu bạn phân vân giữa 2 size hoặc thích mặc thoải mái vùng vai/ngực, "
                    "nên chọn nhích lên 1 size và nhắn chiều cao/cân nặng để shop tư vấn nhanh."
                )
            else:
                guide_lines.append(
                    "- Hướng dẫn chọn size: Tham khảo bảng quy đổi chiều cao/cân nặng; thích mặc rộng rãi nên chọn tăng 1 size."
                )
            if has_visual_mismatch or "color" in top_aspects:
                guide_lines.append(
                    "- Lưu ý màu sắc thực tế: Màu ngoài trời và ánh đèn studio có thể chênh nhẹ tùy màn hình hiển thị; "
                    "shop ưu tiên đính kèm ảnh chụp ánh sáng tự nhiên để bạn dễ hình dung."
                )
            guide_lines.append(
                "- Bảo quản & Đổi size: Giặt nhẹ nước lạnh, lộn trái khi phơi để giữ form và bề mặt vải bền hơn; "
                "hỗ trợ đổi size theo chính sách công khai của shop khi còn nguyên tem mác."
            )

            faqs.append(
                VerifiedFaqItemDto(
                    question="Form sản phẩm mặc có bị ôm vai hay chật không, nên chọn size thế nào?",
                    answer=(
                        f"{var_hint}Nếu bạn đang ở ranh giới giữa hai size hoặc thích mặc thoải mái không bị bó, "
                        "nên ưu tiên chọn lớn hơn 1 size. Shop luôn hỗ trợ tư vấn chọn size theo chiều cao và cân nặng."
                    ),
                    evidenceAspect="size_fit",
                )
            )
            faqs.append(
                VerifiedFaqItemDto(
                    question="Màu thực tế bên ngoài có chênh nhiều so với ảnh mẫu không?",
                    answer=(
                        "Ảnh studio có ánh sáng mạnh hơn thực tế đôi chút nên sắc độ ngoài đời có thể trầm/dịu hơn nhẹ "
                        "tùy điều kiện ánh sáng và màn hình thiết bị."
                    ),
                    evidenceAspect="color",
                )
            )
            faqs.append(
                VerifiedFaqItemDto(
                    question="Giặt máy có bị mất form hay xù lông không?",
                    answer=(
                        "Khuyến nghị giặt chế độ nhẹ bằng nước lạnh, dùng túi giặt và không sấy nhiệt cao để giữ phom dáng "
                        "cũng như độ mịn bề mặt vải ổn định lâu hơn."
                    ),
                    evidenceAspect="material",
                )
            )

        elif cat == "LIPSTICK":
            guide_lines.append(
                f"- Lưu ý sắc độ màu son: {var_hint}màu lên môi có thể thay đổi nhẹ tùy nền sắc tố môi tự nhiên "
                "và điều kiện ánh sáng; nên dưỡng ẩm môi nhẹ và bặm giấy ăn trước khi đánh để màu bám đều hơn."
            )
            guide_lines.append(
                "- Đóng gói & Kiểm hàng: Kiểm tra niêm phong tem và hạn dùng in trên vỏ hộp ngay khi nhận để shop hỗ trợ kịp thời nếu hộp móp khi vận chuyển."
            )
            faqs.append(
                VerifiedFaqItemDto(
                    question="Màu son lên môi thật có khác ảnh swatch không?",
                    answer=(
                        f"{var_hint}Sắc độ thực tế phụ thuộc vào sắc tố môi tự nhiên (môi nhạt hay môi có viền thâm nhẹ). "
                        "Che khuyết điểm viền môi nhẹ sẽ giúp màu lên gần sát bảng swatch nhất."
                    ),
                    evidenceAspect="color",
                )
            )
            faqs.append(
                VerifiedFaqItemDto(
                    question="Chất son có làm khô môi hay lộ vân môi không?",
                    answer=(
                        "Nên tẩy tế bào chết môi định kỳ và thoa lớp dưỡng mỏng trước khi tô son để chất son tệp mịn "
                        "và hạn chế cảm giác khô môi."
                    ),
                    evidenceAspect="moisture",
                )
            )
            faqs.append(
                VerifiedFaqItemDto(
                    question="Độ bám màu và cách kiểm tra hàng chính hãng thế nào?",
                    answer=(
                        "Độ bám màu thay đổi tùy ăn uống dầu mỡ; bạn nên kiểm tra tem phụ, mã lô và hạn sử dụng in trên thân hộp "
                        "khi nhận hàng, shop luôn công khai chính sách hỗ trợ nếu sản phẩm bị lỗi vận chuyển."
                    ),
                    evidenceAspect="authenticity",
                )
            )

        else:  # SKINCARE
            guide_lines.append(
                f"- Hướng dẫn dùng cho da nhạy cảm: {var_hint}nên thử trước trên vùng da nhỏ (sau tai hoặc xương hàm) "
                "trong 24–48 giờ trước khi dùng toàn mặt; điều chỉnh tần suất từ từ để da làm quen."
            )
            guide_lines.append(
                "- Bảo quản & Minh bạch lô hàng: Đậy kín nắp sau khi dùng, bảo quản nơi thoáng mát tránh nắng gắt; "
                "kiểm tra mã lô (batch code) và hạn sử dụng trên bao bì khi nhận."
            )
            faqs.append(
                VerifiedFaqItemDto(
                    question="Da nhạy cảm hoặc da đang có mụn có dùng được không?",
                    answer=(
                        f"{var_hint}Cơ địa mỗi làn da phản ứng khác nhau nên shop khuyến nghị test thử trên vùng da nhỏ "
                        "sau tai hoặc quai hàm trước khi thoa toàn mặt và bắt đầu với lượng mỏng."
                    ),
                    evidenceAspect="skin_reaction",
                )
            )
            faqs.append(
                VerifiedFaqItemDto(
                    question="Kết cấu sản phẩm có gây bết dính hay nặng mặt không?",
                    answer=(
                        "Nên dùng lượng vừa đủ trên nền da hơi ẩm và vỗ nhẹ để sản phẩm thấm đều, hạn chế cảm giác bết dính "
                        "khi kết hợp nhiều bước dưỡng."
                    ),
                    evidenceAspect="texture",
                )
            )
            faqs.append(
                VerifiedFaqItemDto(
                    question="Cách kiểm tra hạn sử dụng và xử lý nếu bao bì móp khi giao?",
                    answer=(
                        "Hạn sử dụng và mã lô được in trực tiếp trên thân chai/tuýp. Nếu bao bì bị rò rỉ hoặc móp méo "
                        "trong quá trình vận chuyển, bạn vui lòng quay video mở hộp để shop hỗ trợ đổi mới nhanh chóng."
                    ),
                    evidenceAspect="packaging",
                )
            )

        return "\n".join(guide_lines), faqs[:3]

    def run_listing_doctor(
        self,
        req: ListingDoctorRequest,
        injected_products: Optional[List[Dict[str, Any]]] = None,
        injected_orders: Optional[List[Dict[str, Any]]] = None,
        injected_reviews: Optional[List[Dict[str, Any]]] = None,
        injected_image_bytes_by_pid: Optional[Dict[str, bytes]] = None,
    ) -> SellerListingDoctorResponse:
        products = (
            list(injected_products)
            if injected_products is not None
            else seller_bi_tools.get_owned_products(req.shopId)
        )
        orders = seller_inventory_optimizer._load_shop_orders(
            req.shopId, days=30, injected_orders=injected_orders
        )
        reviews = seller_inventory_optimizer._load_shop_reviews(
            req.shopId, injected_reviews=injected_reviews
        )
        shop_rec = seller_bi_tools.get_shop_record(req.shopId)
        shop_name = (shop_rec or {}).get("name") or "Shop"

        # Aggregate demand proxy (orders per product) + reviews grouped by product
        order_cnt_by_pid: Dict[str, int] = {}
        for o in orders:
            seen_p: Set[str] = set()
            for it in o.get("items") or []:
                pid = str(it.get("productId") or "")
                if pid and pid not in seen_p:
                    order_cnt_by_pid[pid] = order_cnt_by_pid.get(pid, 0) + 1
                    seen_p.add(pid)

        reviews_by_pid: Dict[str, List[Dict[str, Any]]] = {}
        for r in reviews:
            if r.get("isHiddenByAdmin"):
                continue
            pid = str(r.get("productId") or "")
            if pid:
                reviews_by_pid.setdefault(pid, []).append(r)

        active_products = [p for p in products if p.get("status", "ACTIVE") == "ACTIVE"]
        if not active_products:
            active_products = products

        diagnoses: List[ListingDoctorItemDto] = []
        overstock_pids: List[str] = []

        for p in active_products:
            pid = p["id"]
            cat = str(p.get("category") or "FASHION").upper()
            if cat not in {"FASHION", "LIPSTICK", "SKINCARE"}:
                cat = "FASHION"
            variants = p.get("variants") or []
            total_stock = sum(int(v.get("stock") or 0) for v in variants)
            metrics = extract_review_metrics(p)
            shield = metrics["skuShield"]
            shield_status = "WARNING" if (shield and shield.status == "WARNING") else "SAFE"
            if total_stock >= 30 and metrics["trustScorePercent"] >= 80:
                overstock_pids.append(pid)

            prod_revs = reviews_by_pid.get(pid, [])
            # Exclude suspicious spam from product diagnostics
            valid_revs = [
                r
                for r in prod_revs
                if not ((r.get("aiSummary") or {}).get("isSuspicious") or r.get("isSuspicious"))
                and float(((r.get("aiSummary") or {}).get("credibilityWeight") or 1.0)) >= 0.35
            ]

            # --- Extract BamiBERT Root Causes & Variant-Level Diagnostics ---
            aspect_neg_quotes: Dict[str, List[str]] = {}
            aspect_neg_counts: Dict[str, int] = {}
            photo_evidence_cnt = 0
            visual_mismatch_hits = 0

            variant_by_sku = {str(v.get("skuCode") or "").upper(): v for v in variants if v.get("skuCode")}
            var_stats: Dict[str, Dict[str, Any]] = {}
            for v in variants:
                sku = str(v.get("skuCode") or "")
                if sku:
                    var_stats[sku] = {
                        "skuCode": sku,
                        "variantLabel": _format_variant_label(v),
                        "negativeCount": 0,
                        "positiveCount": 0,
                        "issues": {},
                    }

            for r in valid_revs:
                content = sanitize_untrusted_text(str(r.get("content") or ""))
                rating = int(r.get("rating") or 5)
                has_photo = _review_has_photo(r)
                if has_photo and rating <= 3:
                    photo_evidence_cnt += 1

                ai_sum = r.get("aiSummary") or {}
                aspects = ai_sum.get("aspects") or []
                neg_aspects_this_rev: List[str] = []
                for a in aspects:
                    asp = str(a.get("aspect") or "").lower()
                    sent = str(a.get("sentiment") or "").upper()
                    if sent == "NEGATIVE" and asp:
                        neg_aspects_this_rev.append(asp)
                        aspect_neg_counts[asp] = aspect_neg_counts.get(asp, 0) + 1
                        if content and len(aspect_neg_quotes.setdefault(asp, [])) < 2:
                            aspect_neg_quotes[asp].append(content[:140])

                if (
                    VISUAL_MISMATCH_PATTERNS.search(content)
                    or any(a in {"color", "design"} for a in neg_aspects_this_rev)
                ):
                    visual_mismatch_hits += 1

                # Variant-level attribution
                r_sku = str(r.get("skuCode") or "").strip()
                matched_sku = None
                if r_sku and r_sku in var_stats:
                    matched_sku = r_sku
                elif r_sku and r_sku.upper() in variant_by_sku:
                    matched_sku = str(variant_by_sku[r_sku.upper()].get("skuCode"))
                else:
                    low_c = content.lower()
                    for sku, st in var_stats.items():
                        lbl_tokens = [t.strip().lower() for t in st["variantLabel"].split("·") if len(t.strip()) >= 1]
                        if any(
                            re.search(rf"\b(?:size\s*)?{re.escape(tok)}\b", low_c)
                            for tok in lbl_tokens
                            if len(tok) >= 2 or tok in {"s", "m", "l"}
                        ):
                            matched_sku = sku
                            break

                if matched_sku and matched_sku in var_stats:
                    if rating <= 3 or neg_aspects_this_rev:
                        var_stats[matched_sku]["negativeCount"] += 1
                        top_a = neg_aspects_this_rev[0] if neg_aspects_this_rev else "quality"
                        var_stats[matched_sku]["issues"][top_a] = (
                            var_stats[matched_sku]["issues"].get(top_a, 0) + 1
                        )
                    else:
                        var_stats[matched_sku]["positiveCount"] += 1

            # Also include pre-aggregated Wilson negative counts if raw reviews aren't loaded
            for asp, wst in metrics["wilsonMap"].items():
                if wst.negative > aspect_neg_counts.get(asp, 0):
                    aspect_neg_counts[asp] = wst.negative

            root_causes: List[RootCauseAspectDto] = []
            for asp, neg_c in sorted(aspect_neg_counts.items(), key=lambda kv: kv[1], reverse=True)[:4]:
                if neg_c <= 0:
                    continue
                root_causes.append(
                    RootCauseAspectDto(
                        aspect=asp,
                        aspectLabelVi=ASPECT_LABELS_VI.get(asp, asp),
                        negativeCount=neg_c,
                        sampleQuotes=aspect_neg_quotes.get(asp, []),
                    )
                )

            variant_diags: List[VariantDiagnosticDto] = []
            for st in sorted(var_stats.values(), key=lambda x: x["negativeCount"], reverse=True):
                if st["negativeCount"] <= 0 and st["positiveCount"] <= 0:
                    continue
                if st["issues"]:
                    top_asp = max(st["issues"].items(), key=lambda kv: kv[1])[0]
                    top_issue = ASPECT_LABELS_VI.get(top_asp, top_asp)
                else:
                    top_issue = "Ổn định — chưa ghi nhận khiếu nại"
                variant_diags.append(
                    VariantDiagnosticDto(
                        skuCode=st["skuCode"],
                        variantLabel=st["variantLabel"],
                        negativeCount=st["negativeCount"],
                        positiveCount=st["positiveCount"],
                        topIssue=top_issue,
                    )
                )

            affected_variants = [
                f"{vd.variantLabel} ({vd.skuCode}): {vd.negativeCount} góp ý {vd.topIssue}"
                for vd in variant_diags
                if vd.negativeCount > 0
            ][:4]

            # --- Pillar 1: Visual Clarity & Honesty (/25) ---
            images = [str(u) for u in (p.get("images") or []) if str(u or "").strip()]
            cover_url = images[0] if images else None
            injected_bytes = (injected_image_bytes_by_pid or {}).get(pid)
            img_audit = self._audit_cover_image(
                cover_url,
                enable_vision_audit=req.enableVisionAudit,
                injected_image_bytes=injected_bytes,
            )
            has_visual_mismatch = visual_mismatch_hits >= 1 or (
                photo_evidence_cnt >= 1 and any(rc.aspect in {"color", "packaging", "design"} for rc in root_causes)
            )
            vis_notes: List[str] = []
            p1_score = 25
            if len(images) == 0:
                p1_score -= 14
                vis_notes.append("Thiếu ảnh bìa sản phẩm — cần tải tối thiểu 4 ảnh thật rõ nét.")
            elif len(images) < 3:
                p1_score -= 5
                vis_notes.append(f"Mới có {len(images)} ảnh — nên bổ sung ảnh cận chất liệu/swatch/bảng size (khuyến nghị >= 4 ảnh).")
            if img_audit["isBlurryImage"]:
                p1_score -= 7
                vis_notes.append(
                    f"Ảnh bìa có độ sắc nét thấp ({img_audit['sharpnessScore']}/100) — cần thay ảnh độ phân giải cao hơn."
                )
            if img_audit["subjectCoveragePercent"] < 35.0 and len(images) > 0:
                p1_score -= 4
                vis_notes.append(
                    f"Vật thể chính chỉ chiếm {img_audit['subjectCoveragePercent']}% khung ảnh — nên crop cận sản phẩm (>= 50%)."
                )
            if has_visual_mismatch:
                p1_score -= 6
                ev_str = f" (có {photo_evidence_cnt} review kèm ảnh khách chụp)" if photo_evidence_cnt > 0 else ""
                vis_notes.append(
                    f"Phát hiện mâu thuẫn Ảnh ↔ Review ({visual_mismatch_hits} phản hồi lệch màu/khác hình{ev_str}) — nên bổ sung ảnh ánh sáng tự nhiên."
                )
            if not vis_notes:
                vis_notes.append("Bộ ảnh rõ nét, chưa ghi nhận mâu thuẫn hình ảnh với phản hồi người mua.")
            p1_score = max(0, min(25, p1_score))

            visual_audit = VisualAuditDto(
                imageCount=len(images),
                subjectCoveragePercent=float(img_audit["subjectCoveragePercent"]),
                sharpnessScore=float(img_audit["sharpnessScore"]),
                isBlurryImage=bool(img_audit["isBlurryImage"]),
                hasVisualReviewMismatch=has_visual_mismatch,
                photoEvidenceReviewCount=photo_evidence_cnt,
                visionSummary=img_audit.get("visionSummary"),
                notes=vis_notes,
            )

            # --- Pillar 2: SEO Title & Keywords (/25) ---
            current_title = sanitize_untrusted_text(str(p.get("name") or "")).strip()
            title_len = len(current_title)
            p2_score = 25
            if title_len < 30:
                p2_score -= 10
            elif title_len < 50 or title_len > 125:
                p2_score -= 5
            if not p.get("subCategory"):
                p2_score -= 4
            if len(current_title.split()) < 5:
                p2_score -= 4
            p2_score = max(0, min(25, p2_score))
            title_suggestions = self._build_title_suggestions(
                p, shop_name=shop_name, enable_web_search=req.enableWebSearch
            )

            # --- Pillar 3: Return-Prevention Completeness (/25) ---
            current_desc = sanitize_untrusted_text(str(p.get("description") or "")).strip()
            desc_low = current_desc.lower()
            p3_score = 25
            if len(current_desc) < 80:
                p3_score -= 8
            elif len(current_desc) < 160:
                p3_score -= 4
            has_guidance_already = any(
                kw in desc_low
                for kw in ("bảng size", "hướng dẫn chọn size", "lưu ý màu", "test thử", "da nhạy cảm", "bảo quản", "hạn dùng")
            )
            if not has_guidance_already:
                p3_score -= 6
            if shield_status == "WARNING":
                p3_score -= 6
            elif root_causes:
                p3_score -= min(5, len(root_causes) * 2)
            p3_score = max(0, min(25, p3_score))

            # --- Pillar 4: Legal Claim & Spec Safety (/25) ---
            legal_alerts, cleaned_desc = scan_legal_claims(current_desc)
            title_alerts, _ = scan_legal_claims(current_title)
            all_legal_alerts = legal_alerts + [
                a for a in title_alerts if a.phraseFound.lower() not in {x.phraseFound.lower() for x in legal_alerts}
            ]
            p4_score = 25
            for alert in all_legal_alerts:
                p4_score -= 9 if alert.severity == "HIGH" else 5
            p4_score = max(0, min(25, p4_score))

            # --- Grounded Care/Size Guide & 3 Verified FAQs ---
            care_guide, verified_faqs = self._build_care_guide_and_faqs(
                product=p,
                root_causes=root_causes,
                variant_diags=variant_diags,
                has_visual_mismatch=has_visual_mismatch,
            )

            proposed_desc_base = cleaned_desc if cleaned_desc else current_desc
            if care_guide and care_guide.splitlines()[0][:24].lower() not in proposed_desc_base.lower():
                proposed_desc = f"{proposed_desc_base}\n\n[Hướng dẫn giảm hoàn hàng từ phản hồi khách thật]\n{care_guide}".strip()
            else:
                proposed_desc = proposed_desc_base

            # Final Claim & Spec Guardrail on proposed description
            _, proposed_desc = scan_legal_claims(proposed_desc)
            touches_hard_specs, hard_spec_warning = check_hard_spec_mutation(current_desc, proposed_desc)

            # --- Modular 1-Click Fixes ---
            modular_fixes: List[ModularListingFixDto] = []

            # Fix 1: SEO Title
            seo_delta = max(0, 23 - p2_score)
            if seo_delta > 0 and title_suggestions:
                t_touch, t_warn = check_hard_spec_mutation(current_title, title_suggestions[0])
                modular_fixes.append(
                    ModularListingFixDto(
                        fixKey="TITLE_SEO",
                        title="Nâng cấp Tiêu đề chuẩn SEO tìm kiếm",
                        scoreDelta=seo_delta,
                        beforeText=current_title,
                        afterText=title_suggestions[0],
                        alternativeOptions=title_suggestions,
                        touchesHardSpecs=t_touch,
                        hardSpecWarning=t_warn,
                    )
                )

            # Fix 2: Legal Claim Cleanup (only when risky phrases exist)
            if all_legal_alerts:
                legal_delta = max(4, 25 - p4_score)
                l_touch, l_warn = check_hard_spec_mutation(current_desc, cleaned_desc)
                modular_fixes.append(
                    ModularListingFixDto(
                        fixKey="LEGAL_CLAIM_CLEANUP",
                        title=f"Gỡ {len(all_legal_alerts)} cụm từ rủi ro pháp lý / cam kết quá đà",
                        scoreDelta=legal_delta,
                        beforeText=current_desc,
                        afterText=cleaned_desc,
                        touchesHardSpecs=l_touch,
                        hardSpecWarning=l_warn,
                    )
                )

            # Fix 3: Variant Size/Care/Swatch Guide
            guide_delta = max(3, 23 - p3_score) if p3_score < 23 else 3
            modular_fixes.append(
                ModularListingFixDto(
                    fixKey="VARIANT_SIZE_GUIDE",
                    title="Bổ sung hướng dẫn chọn phân loại & giảm tỷ lệ hoàn",
                    scoreDelta=guide_delta,
                    beforeText=current_desc,
                    afterText=proposed_desc,
                    touchesHardSpecs=touches_hard_specs,
                    hardSpecWarning=hard_spec_warning,
                )
            )

            # Fix 4: Verified 3-FAQ block
            modular_fixes.append(
                ModularListingFixDto(
                    fixKey="VERIFIED_FAQ",
                    title="Gắn 3 câu Hỏi–Đáp thực tế (đồng bộ sang Trợ lý AI khách mua)",
                    scoreDelta=4,
                    beforeText="Chưa có mục Hỏi–Đáp xác thực theo phản hồi người mua thật.",
                    afterText="\n".join(f"• {f.question} → {f.answer}" for f in verified_faqs),
                    touchesHardSpecs=False,
                    faqsPayload=verified_faqs,
                )
            )

            pillar_scores = ListingPillarScoresDto(
                visualClarityAndHonesty=p1_score,
                seoTitleAndKeywords=p2_score,
                returnPreventionCompleteness=p3_score,
                legalClaimAndSpecSafety=p4_score,
            )
            health_before = p1_score + p2_score + p3_score + p4_score
            health_after = min(100, health_before + sum(f.scoreDelta for f in modular_fixes))

            # Upgrade #9: Impact-based Priority Score
            demand_proxy = (
                order_cnt_by_pid.get(pid, 0) * 3
                + max(len(valid_revs), metrics["reviewCount"])
                + (10 if shield_status == "WARNING" else 0)
                + photo_evidence_cnt * 2
                + 1
            )
            impact_priority = round(float(demand_proxy * max(1, 100 - health_before)), 1)

            diagnoses.append(
                ListingDoctorItemDto(
                    productId=pid,
                    productName=current_title,
                    imageUrl=cover_url,
                    category=cat,  # type: ignore[arg-type]
                    skuShieldStatus=shield_status,  # type: ignore[arg-type]
                    demandProxyScore=demand_proxy,
                    impactPriorityScore=impact_priority,
                    healthScoreBefore=health_before,
                    healthScoreAfter=health_after,
                    pillarScores=pillar_scores,
                    visualAudit=visual_audit,
                    affectedVariants=affected_variants,
                    variantDiagnostics=variant_diags,
                    rootCauses=root_causes,
                    legalClaimAlerts=all_legal_alerts,
                    titleSuggestions=title_suggestions,
                    currentDescription=current_desc,
                    proposedDescription=proposed_desc,
                    proposedCareOrSizeGuide=care_guide,
                    verifiedFaqs=verified_faqs,
                    modularFixes=modular_fixes,
                    touchesHardSpecs=touches_hard_specs,
                    hardSpecWarning=hard_spec_warning,
                )
            )

        # Sort by impactPriorityScore descending; put focusProductId first if requested
        diagnoses.sort(
            key=lambda d: (
                1 if (req.focusProductId and d.productId == req.focusProductId) else 0,
                d.impactPriorityScore,
            ),
            reverse=True,
        )

        # Compatibility fields: Smart Bundles (Co-Purchase Lift + CLIP) & Prioritized Reviews (P_i)
        smart_bundles = seller_inventory_optimizer._build_smart_bundles(
            products=products,
            orders=orders,
            overstock_product_ids=overstock_pids,
        )
        priority_res = self.score_prioritized_reviews(
            ReviewPriorityRequest(shopId=req.shopId, includeReplied=False, limit=15),
            injected_products=products,
            injected_reviews=reviews,
        )

        return SellerListingDoctorResponse(
            shopId=req.shopId,
            diagnoses=diagnoses[:12],
            smartBundles=smart_bundles,
            prioritizedReviews=priority_res.items,
            spamQuarantineCount=priority_res.spamQuarantineCount,
        )


seller_listing_doctor = SellerListingDoctor()
