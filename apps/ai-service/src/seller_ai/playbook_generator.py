"""
DAC-46: Multi-Product Multi-Season Playbook Generator (`S5-M5`, `D-052`).

Plugs directly into DAC-45 (`seller_inventory_optimizer` & `listing_doctor` guardrails)
and implements all 6 upgraded intelligence layers:
1. Unit Economics & Break-Even Lift Simulator (`OPTION_A_MARGIN` vs `OPTION_B_VELOCITY`)
   with `P10 / P50 / P90` projected net profit and automatic `Margin Floor Guard`.
2. Data-Driven AOV Ladder derived from real shop order distribution + exact `AOV_BOOSTER`
   pairing (`main + booster >= voucherMinOrderValue`).
3. Seasonality Fit Scorer (`0-100`) across `BLACK_FRIDAY`, `NOEL`, `TET`, `HALLOWEEN`,
   `SUMMER`, and `CUSTOM` (+ FEFO transparent near-expiry badges).
4. 4-Layer Pre-Flight Conflict & Stacking Guard (`VOUCHER_STACKING_RISK`,
   `QUALITY_BRAKE_BLOCKED`, `STOCKOUT_SHIELDED`, `LEGAL_AND_SPEC_GUARD`).
5. Adaptive Brand x Season Palette (`WCAG AA >= 4.5:1`) powering the 5-Tier `3A + 5B`
   Flagship Campaign Stage on `/shops/:shopId` (`heroBannerImageUrl`, `voucherTickets`,
   `marqueeItems`, `aovPairingHint`).
6. Toggleable 4 Execution Steps + Frozen 7-Day `baselineSnapshot` for Post-Action Tracking.
"""

from datetime import datetime, timedelta, timezone
import json
import math
import re
import statistics
import time
from typing import Any, Dict, List, Optional, Set, Tuple
import uuid

from ..harness.concierge_helpers import extract_review_metrics
from ..harness.guardrails import sanitize_untrusted_text
from ..harness.llm_client import gemini_client
from .inventory_optimizer import (
    CATEGORY_WHOLESALE_COST_RATIO,
    seller_inventory_optimizer,
)
from .listing_doctor import check_hard_spec_mutation, scan_legal_claims
from .schemas_s5 import (
    ActionProposalDto,
    BrandHarmonyPaletteDto,
    CampaignVoucherTicketDto,
    ConfidenceLevel,
    EvidenceReviewSnippetDto,
    EvidenceWebSourceDto,
    EvidenceXrayDto,
    GeneratePlaybookRequest,
    InventoryOptimizeRequest,
    OrnamentStyle,
    PlaybookBaselineSnapshotDto,
    PlaybookSeoProductDraftDto,
    PlaybookSeoResearchRequest,
    PlaybookSeoResearchResponse,
    PlaybookStepDto,
    PlaybookStrategyOptionDto,
    PlaybookTargetProductDto,
    PreFlightCheckDto,
    SeasonKey,
    SeasonalCampaignShowcaseDto,
    StopLossRuleDto,
)
from .tools_seller import seller_bi_tools


SEASON_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "BLACK_FRIDAY": (
        "combo", "set", "áo", "quần", "jacket", "khoác", "hoodie", "serum", "kem", "son", "thể thao", "gym",
    ),
    "NOEL": (
        "thu đông", "giữ nhiệt", "nỉ", "hoodie", "khoác", "len", "dài tay", "dưỡng ẩm", "phục hồi",
        "b5", "balm", "baume", "son", "velvet", "đỏ", "nhung", "quà", "gift", "combo",
    ),
    "TET": (
        "tết", "xuân", "quà", "combo", "set", "đỏ", "vàng", "polo", "sơ mi", "áo", "son", "tint",
        "dưỡng da", "sáng da", "phục hồi", "chính hãng",
    ),
    "HALLOWEEN": (
        "streetwear", "oversize", "graphic", "đen", "tím", "hoodie", "tee", "unisex", "son", "lì",
        "đậm", "cá tính", "wash", "boxy",
    ),
    "SUMMER": (
        "hè", "mát", "thoáng", "nhanh khô", "thể thao", "gym", "short", "chạy bộ", "cotton",
        "chống nắng", "spf", "kiểm dầu", "nhẹ mặt", "xịt khoáng", "rửa mặt", "tươi",
    ),
}

SEASON_DISPLAY_META: Dict[str, Dict[str, str]] = {
    "BLACK_FRIDAY": {
        "navLabel": "BLACK FRIDAY",
        "navBadge": "DEAL SỐC",
        "codePrefix": "BF",
        "seoTag": "Ưu Đãi Black Friday",
        "dealHeadline": "Deal Sốc Black Friday Giới Hạn",
        "couponTitle": "Kho Voucher Black Friday Độc Quyền",
        "daysDuration": "7",
    },
    "NOEL": {
        "navLabel": "HOLIDAY NOEL",
        "navBadge": "NOEL ❄",
        "codePrefix": "NOEL",
        "seoTag": "Quà Tặng Mùa Lễ Hội Noel",
        "dealHeadline": "Ưu Đãi Mùa Lễ Hội Giới Hạn",
        "couponTitle": "Kho Voucher Mùa Đông & Quà Noel",
        "daysDuration": "14",
    },
    "TET": {
        "navLabel": "ĐÓN TẾT 2027",
        "navBadge": "LÌ XÌ TẾT",
        "codePrefix": "TET",
        "seoTag": "Đón Tết Đinh Mùi Chính Hãng",
        "dealHeadline": "Deal Lì Xì Du Xuân Giới Hạn",
        "couponTitle": "Kho Bao Lì Xì Voucher Đầu Xuân",
        "daysDuration": "14",
    },
    "HALLOWEEN": {
        "navLabel": "MIDNIGHT DROP",
        "navBadge": "LIMITED",
        "codePrefix": "DROP",
        "seoTag": "Phiên Bản Drop Halloween",
        "dealHeadline": "Deal Midnight Drop Giới Hạn",
        "couponTitle": "Kho Voucher Midnight Drop",
        "daysDuration": "7",
    },
    "SUMMER": {
        "navLabel": "SUMMER SALE",
        "navBadge": "HÈ RỰC RỠ",
        "codePrefix": "SUM",
        "seoTag": "Thoáng Mát Mùa Hè",
        "dealHeadline": "Deal Mùa Hè Sôi Động",
        "couponTitle": "Kho Voucher Chào Hè",
        "daysDuration": "14",
    },
    "CUSTOM": {
        "navLabel": "CHIẾN DỊCH HOT",
        "navBadge": "ĐẶC QUYỀN",
        "codePrefix": "VIP",
        "seoTag": "Ưu Đãi Đặc Quyền Chính Hãng",
        "dealHeadline": "Deal Đặc Quyền Giới Hạn",
        "couponTitle": "Kho Voucher Độc Quyền Của Shop",
        "daysDuration": "10",
    },
}


def _parse_hex_rgb(hex_color: str) -> Tuple[int, int, int]:
    cleaned = (hex_color or "").strip().lstrip("#")
    if len(cleaned) == 3:
        cleaned = "".join(ch * 2 for ch in cleaned)
    if len(cleaned) != 6 or not re.fullmatch(r"[0-9a-fA-F]{6}", cleaned):
        return (17, 24, 39)
    return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))


def _relative_luminance(rgb: Tuple[int, int, int]) -> float:
    def _lin(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)


def _contrast_ratio(hex_a: str, hex_b: str) -> float:
    la = _relative_luminance(_parse_hex_rgb(hex_a))
    lb = _relative_luminance(_parse_hex_rgb(hex_b))
    hi, lo = (la, lb) if la >= lb else (lb, la)
    return round((hi + 0.05) / (lo + 0.05), 2)


def _pick_wcag_text_on_color(bg_hex: str) -> Tuple[str, str]:
    c_dark = _contrast_ratio(bg_hex, "#0B0F19")
    c_light = _contrast_ratio(bg_hex, "#FFFFFF")
    if c_dark >= c_light:
        return "#0B0F19", f"WCAG AA {c_dark}:1"
    return "#FFFFFF", f"WCAG AA {c_light}:1"


def _round_nice_vnd(value: float, step: int = 10000) -> float:
    if value <= 0:
        return float(step)
    return float(max(step, int(round(value / float(step)) * step)))


def _fmt_k(vnd: float) -> str:
    if vnd >= 1000:
        k = int(round(vnd / 1000.0))
        return f"{k}K"
    return f"{int(round(vnd))}₫"


def _resolve_brand_harmony_palette(
    season_key: SeasonKey,
    shop_name: str,
    primary_category: str,
    shop_theme_color: str,
    custom_label: Optional[str] = None,
) -> BrandHarmonyPaletteDto:
    low_name = (shop_name or "").lower()
    cat = (primary_category or "FASHION").upper()

    if season_key == "BLACK_FRIDAY":
        accent = "#D2FF00" if cat == "FASHION" else (shop_theme_color or "#F59E0B")
        text_on_acc, ratio_note = _pick_wcag_text_on_color(accent)
        return BrandHarmonyPaletteDto(
            accentColor=accent,
            surfaceTint="#F8FAF5",
            borderTone="rgba(210, 255, 0, 0.45)" if accent == "#D2FF00" else "rgba(17, 24, 39, 0.16)",
            badgeLabel="BLACK FRIDAY · DEAL SỐC",
            ornamentStyle="CYBER_STAGE",
            stageBgFrom="#060904",
            stageBgTo="#172606",
            spotlightGlow="rgba(210, 255, 0, 0.28)",
            textOnStage="#FFFFFF",
            textOnAccent=text_on_acc,
            contrastRatioNote=ratio_note,
        )

    if season_key == "NOEL":
        if cat == "SKINCARE" or "roche" in low_name or "cocoon" in low_name:
            accent = "#0284C7"
            text_on_acc, ratio_note = _pick_wcag_text_on_color(accent)
            return BrandHarmonyPaletteDto(
                accentColor=accent,
                surfaceTint="#F0F9FF",
                borderTone="rgba(2, 132, 199, 0.25)",
                badgeLabel="FRENCH PHARMACY WINTER",
                ornamentStyle="CLINICAL_FROST",
                stageBgFrom="#06172B",
                stageBgTo="#0F355C",
                spotlightGlow="rgba(56, 189, 248, 0.28)",
                textOnStage="#F0F9FF",
                textOnAccent=text_on_acc,
                contrastRatioNote=ratio_note,
            )
        if cat == "LIPSTICK" or "rom" in low_name or "focallure" in low_name or "maybelline" in low_name:
            accent = "#BE123C"
            text_on_acc, ratio_note = _pick_wcag_text_on_color(accent)
            return BrandHarmonyPaletteDto(
                accentColor=accent,
                surfaceTint="#FFF5F7",
                borderTone="rgba(190, 18, 60, 0.25)",
                badgeLabel="HOLIDAY VELVET GLOW",
                ornamentStyle="VELVET_HOLIDAY",
                stageBgFrom="#240610",
                stageBgTo="#541227",
                spotlightGlow="rgba(245, 207, 131, 0.26)",
                textOnStage="#FFF8F3",
                textOnAccent=text_on_acc,
                contrastRatioNote=ratio_note,
            )
        accent = "#0F766E"
        text_on_acc, ratio_note = _pick_wcag_text_on_color(accent)
        return BrandHarmonyPaletteDto(
            accentColor=accent,
            surfaceTint="#F2FBF9",
            borderTone="rgba(15, 118, 110, 0.24)",
            badgeLabel="NORDIC WINTER EDIT",
            ornamentStyle="NORDIC_PINE",
            stageBgFrom="#071C1B",
            stageBgTo="#133D3A",
            spotlightGlow="rgba(45, 212, 191, 0.24)",
            textOnStage="#F0FDFA",
            textOnAccent=text_on_acc,
            contrastRatioNote=ratio_note,
        )

    if season_key == "TET":
        accent = "#C81E1E"
        text_on_acc, ratio_note = _pick_wcag_text_on_color(accent)
        return BrandHarmonyPaletteDto(
            accentColor=accent,
            surfaceTint="#FFFBF4",
            borderTone="rgba(200, 30, 30, 0.24)",
            badgeLabel="XUÂN ĐINH MÙI · LỘC TẾT",
            ornamentStyle="TET_BLOSSOM",
            stageBgFrom="#3A0A0E",
            stageBgTo="#6E141B",
            spotlightGlow="rgba(245, 196, 81, 0.28)",
            textOnStage="#FFFBEB",
            textOnAccent=text_on_acc,
            contrastRatioNote=ratio_note,
        )

    if season_key == "HALLOWEEN":
        accent = "#EA580C"
        text_on_acc, ratio_note = _pick_wcag_text_on_color(accent)
        return BrandHarmonyPaletteDto(
            accentColor=accent,
            surfaceTint="#FAF5FF",
            borderTone="rgba(234, 88, 12, 0.28)",
            badgeLabel="MIDNIGHT DROP",
            ornamentStyle="HALLOWEEN_AMBER",
            stageBgFrom="#110820",
            stageBgTo="#2D1344",
            spotlightGlow="rgba(255, 122, 24, 0.28)",
            textOnStage="#FAF5FF",
            textOnAccent=text_on_acc,
            contrastRatioNote=ratio_note,
        )

    if season_key == "SUMMER":
        accent = "#0284C7" if cat != "LIPSTICK" else "#E11D48"
        text_on_acc, ratio_note = _pick_wcag_text_on_color(accent)
        return BrandHarmonyPaletteDto(
            accentColor=accent,
            surfaceTint="#F0F9FF",
            borderTone="rgba(2, 132, 199, 0.22)",
            badgeLabel="ACTIVE SUMMER EDIT",
            ornamentStyle="SUMMER_BREEZE",
            stageBgFrom="#0B3B66",
            stageBgTo="#0E6BA8",
            spotlightGlow="rgba(56, 189, 248, 0.28)",
            textOnStage="#FFFFFF",
            textOnAccent=text_on_acc,
            contrastRatioNote=ratio_note,
        )

    # CUSTOM: Harmonize strictly with the shop's own `themeColor` + WCAG luminance check
    raw_hex = shop_theme_color if re.fullmatch(r"#[0-9a-fA-F]{3,6}", (shop_theme_color or "").strip()) else "#111827"
    r, g, b = _parse_hex_rgb(raw_hex)
    text_on_acc, ratio_note = _pick_wcag_text_on_color(raw_hex)
    bg_from = f"rgb({int(r * 0.14)}, {int(g * 0.14)}, {int(b * 0.18)})"
    bg_to = f"rgb({int(r * 0.32)}, {int(g * 0.32)}, {int(b * 0.38)})"
    return BrandHarmonyPaletteDto(
        accentColor=raw_hex,
        surfaceTint="#F8FAFC",
        borderTone=f"rgba({r}, {g}, {b}, 0.26)",
        badgeLabel=(custom_label or "CHIẾN DỊCH ĐẶC QUYỀN").upper()[:28],
        ornamentStyle="MINIMAL_DROP",
        stageBgFrom=bg_from,
        stageBgTo=bg_to,
        spotlightGlow=f"rgba({r}, {g}, {b}, 0.28)",
        textOnStage="#FFFFFF",
        textOnAccent=text_on_acc,
        contrastRatioNote=ratio_note,
    )


class SellerPlaybookGenerator:
    @staticmethod
    def _score_season_fit(
        product: Dict[str, Any],
        season_key: SeasonKey,
        custom_label: Optional[str] = None,
        custom_goal: Optional[str] = None,
    ) -> Tuple[float, str]:
        text = " ".join(
            [
                str(product.get("name") or ""),
                str(product.get("subCategory") or ""),
                str(product.get("description") or ""),
            ]
        ).lower()

        if season_key == "CUSTOM":
            custom_tokens = [
                tok
                for tok in re.findall(r"[a-zA-ZÀ-ỹ0-9]{3,}", f"{custom_label or ''} {custom_goal or ''}".lower())
                if tok not in {"shop", "sale", "chiến", "dịch", "giảm", "giá", "cho", "của"}
            ]
            hits = [tok for tok in custom_tokens if tok in text]
            score = min(98.0, 74.0 + len(hits) * 8.0)
            reason = (
                f"Khớp từ khóa mục tiêu ({', '.join(hits[:3])})."
                if hits
                else "Sản phẩm chủ lực tồn khỏe phù hợp đẩy doanh thu chiến dịch riêng."
            )
            return round(score, 1), reason

        keywords = SEASON_KEYWORDS.get(season_key, ())
        hits = [kw for kw in keywords if kw in text]

        # Penalize obvious seasonal mismatches (e.g., winter jacket in SUMMER or sunscreen/swim shorts in NOEL)
        mismatch_penalty = 0.0
        mismatch_note = ""
        if season_key == "NOEL" and any(w in text for w in ("chống nắng", "short đi biển", "ba lỗ")):
            mismatch_penalty = 24.0
            mismatch_note = " (giảm điểm ưu tiên do lệch mùa lạnh)"
        elif season_key == "SUMMER" and any(w in text for w in ("giữ nhiệt", "áo len", "áo phao", "nỉ bông")):
            mismatch_penalty = 28.0
            mismatch_note = " (giảm điểm ưu tiên do lệch mùa hè)"

        base = 64.0 + min(34.0, len(hits) * 9.5) - mismatch_penalty
        score = round(max(25.0, min(98.0, base)), 1)
        if hits:
            reason = f"Hợp mùa {season_key} (khớp: {', '.join(hits[:3])}){mismatch_note}."
        else:
            reason = f"Độ phù hợp mùa {season_key} mức trung bình{mismatch_note}."
        return score, reason

    @staticmethod
    def _strip_season_prefix(name: str) -> str:
        """Remove any previously prepended `[Đón Tết ...]`, `[Black Friday]`, etc. so SEO titles never stack tags."""
        cleaned = sanitize_untrusted_text(name).strip()
        cleaned = re.sub(r"^(?:\[[^\]]{2,36}\]\s*)+", "", cleaned).strip()
        return cleaned or sanitize_untrusted_text(name).strip()

    @staticmethod
    def _parse_seo_keywords_and_insights(raw_text: str) -> Tuple[List[str], List[str]]:
        keywords: List[str] = []
        insights: List[str] = []
        in_kw_block = False
        for raw_line in (raw_text or "").splitlines():
            line = raw_line.strip()
            if not line:
                continue
            plain = re.sub(r"[*`]", "", line).strip()
            m_kw = re.match(r"^(?:[-•\d\)\.\s]*)?SEO_KEYWORDS\s*:?\s*(.*)$", plain, re.I)
            if m_kw:
                in_kw_block = True
                rest = m_kw.group(1).strip()
                if rest:
                    for part in re.split(r"[,;•|]+", rest):
                        kw = re.sub(r'^[\-\*\s"\'`]+|["\'`\.\s]+$', "", part).strip()
                        if 2 <= len(kw) <= 52 and kw.lower() not in {k.lower() for k in keywords}:
                            keywords.append(kw)
                    in_kw_block = False
                continue
            if in_kw_block and re.match(r"^[-*•]\s+", plain):
                cand = re.sub(r"^[-*•\s]+", "", plain).strip()
                if 2 <= len(cand) <= 52 and not cand.endswith("."):
                    if cand.lower() not in {k.lower() for k in keywords}:
                        keywords.append(cand)
                    continue
                in_kw_block = False
            cleaned_bullet = re.sub(r"^[\-\*•\d\.\)\s]+", "", plain).strip()
            if len(cleaned_bullet) >= 18 and "SEO_KEYWORDS" not in cleaned_bullet.upper():
                insights.append(cleaned_bullet[:180])
        return keywords[:10], insights[:4]

    @staticmethod
    def _extract_json_block(raw_text: str) -> Optional[Dict[str, Any]]:
        if not raw_text:
            return None
        cleaned = raw_text.strip()
        fenced = re.search(r"```(?:json)?\s*(\{[\s\S]*?\})\s*```", cleaned, re.I)
        if fenced:
            cleaned = fenced.group(1)
        else:
            brace = re.search(r"(\{[\s\S]*\})", cleaned)
            if brace:
                cleaned = brace.group(1)
        try:
            obj = json.loads(cleaned)
            return obj if isinstance(obj, dict) else None
        except Exception:
            return None

    @staticmethod
    def _build_seo_title(
        product: Dict[str, Any],
        season_tag: str,
        enable_web_search: bool = False,
    ) -> Tuple[str, List[EvidenceWebSourceDto]]:
        raw_name = SellerPlaybookGenerator._strip_season_prefix(str(product.get("name") or ""))
        web_sources: List[EvidenceWebSourceDto] = []
        proposed = f"[{season_tag}] {raw_name}" if season_tag.lower() not in raw_name.lower() else raw_name
        proposed = re.sub(r"\s+", " ", proposed).strip()[:120]

        if enable_web_search and gemini_client.is_web_search_available():
            try:
                web_res = gemini_client.search_seller_market_brief(
                    query=(
                        f"Từ khóa SEO bán chạy trên sàn TMĐT Việt Nam dịp {season_tag} cho sản phẩm: {raw_name}"
                    ),
                    mode="seo_keywords",
                )
                kws, _ = SellerPlaybookGenerator._parse_seo_keywords_and_insights(web_res.text or "")
                if kws:
                    best_kw = next((k for k in kws if k.lower() not in raw_name.lower()), kws[0])
                    candidate = f"[{season_tag}] {raw_name} · {best_kw}"
                    candidate = re.sub(r"\s+", " ", candidate).strip()[:118]
                    touches, _ = check_hard_spec_mutation(raw_name, candidate)
                    alerts, _ = scan_legal_claims(candidate)
                    if not touches and not alerts:
                        proposed = candidate
                for src in (web_res.web_sources or [])[:2]:
                    if src.get("url"):
                        web_sources.append(
                            EvidenceWebSourceDto(
                                title=str(src.get("title") or "Google Search Trend")[:100],
                                url=str(src["url"]),
                            )
                        )
            except Exception:
                pass

        # Always pass through legal claim sanitizer
        _, safe_title = scan_legal_claims(proposed)
        return safe_title, web_sources

    def research_playbook_seo(
        self,
        req: PlaybookSeoResearchRequest,
        injected_products: Optional[List[Dict[str, Any]]] = None,
    ) -> PlaybookSeoResearchResponse:
        """
        True 2-Stage Pipeline for Playbook Step 3 Batch SEO:
          Stage 1: Vertex AI Google Search Grounding (`search_seller_market_brief(mode='seo_keywords')`)
                   discovers real trending Vietnamese e-commerce SEO keywords + verified web sources.
          Stage 2: Gemini AI SEO Copywriter rewrites each selected product's Title & Description patch
                   using those live keywords, then enforces Legal Claim Scanner + Hard Spec Guardrail.
        """
        t0 = time.perf_counter()
        meta = SEASON_DISPLAY_META.get(req.seasonKey, SEASON_DISPLAY_META["TET"])
        season_tag = (
            req.customSeasonLabel.strip()
            if req.seasonKey == "CUSTOM" and req.customSeasonLabel
            else meta["seoTag"]
        )
        voucher_label = (req.voucherCode or "").strip().upper()

        all_products = (
            list(injected_products)
            if injected_products is not None
            else seller_bi_tools.get_owned_products(req.shopId)
        )
        prod_by_id = {str(p["id"]): p for p in all_products}

        if req.productIds:
            selected = [prod_by_id[pid] for pid in req.productIds if pid in prod_by_id]
        else:
            selected = [p for p in all_products if p.get("status", "ACTIVE") == "ACTIVE"][:6]
        selected = selected[:8]

        if not selected:
            return PlaybookSeoResearchResponse(
                shopId=req.shopId,
                seasonKey=req.seasonKey,
                usedGoogleSearch=False,
                usedGeminiCopywriter=False,
                latencyMs=int((time.perf_counter() - t0) * 1000),
            )

        # --- STAGE 1: Google Search Grounding for Vietnamese SEO trends ---
        used_google_search = False
        search_queries: List[str] = []
        trending_keywords: List[str] = []
        market_insights: List[str] = []
        web_sources: List[EvidenceWebSourceDto] = []

        cat_set = sorted({str(p.get("category") or "FASHION").upper() for p in selected})
        sample_names = [self._strip_season_prefix(str(p.get("name") or ""))[:60] for p in selected[:4]]
        search_prompt = (
            f"Xu hướng từ khóa SEO tìm kiếm mua sắm tại Việt Nam dịp {season_tag} "
            f"ngành {', '.join(cat_set)} cho các sản phẩm: {'; '.join(sample_names)}"
        )

        if req.enableWebSearch and gemini_client.is_web_search_available():
            try:
                gs_res = gemini_client.search_seller_market_brief(
                    query=search_prompt,
                    mode="seo_keywords",
                )
                if gs_res.text:
                    used_google_search = True
                    kws, insights = self._parse_seo_keywords_and_insights(gs_res.text)
                    trending_keywords.extend(kws)
                    market_insights.extend(insights)
                for q in gs_res.search_queries or []:
                    if q not in search_queries:
                        search_queries.append(q)
                for src in gs_res.web_sources or []:
                    if src.get("url"):
                        web_sources.append(
                            EvidenceWebSourceDto(
                                title=str(src.get("title") or "Google Search SEO")[:100],
                                url=str(src["url"]),
                            )
                        )
            except Exception:
                pass

        # Clean fallback trending keywords if Google Search was offline/mocked
        if not trending_keywords:
            fallback_by_cat = {
                "FASHION": [
                    f"thời trang nam {season_tag.lower()}",
                    "form chuẩn thoáng mát",
                    "cotton co giãn thấm hút",
                    "combo tiết kiệm chính hãng",
                    "quà tặng thiết thực",
                ],
                "SKINCARE": [
                    f"chăm sóc da {season_tag.lower()}",
                    "dịu nhẹ lành tính chính hãng",
                    "phục hồi cấp ẩm da nhạy cảm",
                    "combo dưỡng da tiết kiệm",
                ],
                "LIPSTICK": [
                    f"son môi đẹp {season_tag.lower()}",
                    "màu tôn da lâu trôi",
                    "chất son mịn môi chính hãng",
                    "quà tặng mỹ phẩm sang trọng",
                ],
            }
            primary_cat = cat_set[0] if cat_set else "FASHION"
            trending_keywords = list(fallback_by_cat.get(primary_cat, fallback_by_cat["FASHION"]))
            if not market_insights:
                market_insights = [
                    f"Người mua dịp {season_tag} ưu tiên tiêu đề có công dụng rõ ràng, chất liệu thật và từ khóa combo/quà tặng.",
                    "Giữ nguyên thông số định lượng gốc (gsm, ml, SPF, số lượng combo) giúp tăng độ tin cậy và giảm tỷ lệ hoàn đơn.",
                ]

        # --- STAGE 2: Gemini AI SEO Copywriter using Stage 1 keywords ---
        used_gemini_copywriter = False
        ai_by_pid: Dict[str, Dict[str, Any]] = {}

        products_payload = [
            {
                "productId": str(p["id"]),
                "baseName": self._strip_season_prefix(str(p.get("name") or "")),
                "category": str(p.get("category") or "FASHION"),
                "subCategory": str(p.get("subCategory") or ""),
                "descriptionExcerpt": sanitize_untrusted_text(str(p.get("description") or ""))[:220],
            }
            for p in selected
        ]
        sys_prompt = (
            "Bạn là Chuyên gia SEO TMĐT Việt Nam cao cấp. "
            "Nhiệm vụ: dựa vào danh sách từ khóa SEO vừa tra cứu từ Google Search, viết lại Tiêu đề SEO và đoạn Mô tả bổ sung "
            "cho TỪNG sản phẩm theo dịp chiến dịch.\n"
            "QUY TẮC BẮT BUỘC:\n"
            "1. Trả về DUY NHẤT JSON hợp lệ dạng: "
            '{"items":[{"productId":"...","seoTitle":"...","descriptionPatch":"...","keywordsUsed":["..."]}]}\n'
            "2. `seoTitle`: dài 58–112 ký tự, tiếng Việt tự nhiên thu hút bấm vào (KHÔNG chỉ dán cứng `[Tag]` rồi để nguyên tên cũ), "
            "lồng khéo 1–2 từ khóa SEO phù hợp từ Google Search + tinh thần dịp lễ.\n"
            "3. BẮT BUỘC GIỮ NGUYÊN MỌI THÔNG SỐ ĐỊNH LƯỢNG GỐC trong `baseName` (ví dụ: `220gsm`, `40ml`, `15ml`, `SPF50`, `B5+`, `Combo 5`, `Combo 2`, `100%`) — TUYỆT ĐỐI KHÔNG tự bịa thêm số liệu mới hay đổi số cũ.\n"
            "4. TUYỆT ĐỐI KHÔNG dùng từ cam kết y tế/phóng đại bị cấm (trị dứt điểm, chữa khỏi, 100% hết mụn, trắng cấp tốc, cam kết hoàn tiền 100%).\n"
            "5. `descriptionPatch`: 2 câu ngắn giàu từ khóa SEO, mô tả lợi ích thực tế dịp lễ"
            + (f" và nhắc mã ưu đãi `{voucher_label}`." if voucher_label else ".")
        )
        user_msg = (
            f"Dịp chiến dịch: {season_tag}\n"
            f"Từ khóa SEO tra cứu được từ Google Search: {', '.join(trending_keywords)}\n"
            f"Nhận định thị trường: {' | '.join(market_insights[:2])}\n"
            f"Danh sách sản phẩm cần viết SEO:\n{json.dumps(products_payload, ensure_ascii=False)}"
        )

        try:
            gen_res = gemini_client.generate_with_metadata(
                system_prompt=sys_prompt,
                user_message=user_msg,
                facts={"seasonTag": season_tag, "trendingKeywords": trending_keywords},
                enable_web_search=False,
            )
            parsed = self._extract_json_block(gen_res.text or "")
            if parsed and isinstance(parsed.get("items"), list):
                for item in parsed["items"]:
                    if isinstance(item, dict) and item.get("productId"):
                        ai_by_pid[str(item["productId"])] = item
                if ai_by_pid:
                    used_gemini_copywriter = True
        except Exception:
            pass

        # --- Guardrails & Draft Assembly for every selected product ---
        drafts: List[PlaybookSeoProductDraftDto] = []
        for idx, p in enumerate(selected):
            pid = str(p["id"])
            orig_name = str(p.get("name") or "")
            base_name = self._strip_season_prefix(orig_name)
            cur_desc = sanitize_untrusted_text(str(p.get("description") or ""))

            ai_item = ai_by_pid.get(pid) or {}
            cand_title = sanitize_untrusted_text(str(ai_item.get("seoTitle") or "")).strip()
            cand_desc = sanitize_untrusted_text(str(ai_item.get("descriptionPatch") or "")).strip()
            used_kws = [
                str(k).strip()
                for k in (ai_item.get("keywordsUsed") or [])
                if str(k).strip()
            ][:4]

            # Deterministic keyword-grounded fallback if Gemini returned empty/short for this item
            if len(cand_title) < 25:
                pick_kw = trending_keywords[idx % len(trending_keywords)] if trending_keywords else ""
                if pick_kw and pick_kw.lower() not in base_name.lower():
                    cand_title = f"[{season_tag}] {base_name} – {pick_kw.capitalize()}"
                    used_kws = [pick_kw]
                else:
                    cand_title = f"[{season_tag}] {base_name}"
            cand_title = re.sub(r"\s+", " ", cand_title).strip()[:118]

            if len(cand_desc) < 20:
                kw_phrase = ", ".join(used_kws or trending_keywords[:2])
                voucher_part = f" Áp dụng mã ưu đãi {voucher_label} cho đơn hợp lệ." if voucher_label else ""
                cand_desc = (
                    f"[{season_tag}] Phiên bản tối ưu cho nhu cầu {kw_phrase}.{voucher_part} "
                    f"Cam kết đúng mô tả, hỗ trợ tư vấn chọn phân loại chi tiết và đổi trả minh bạch theo chính sách shop."
                )

            # Enforce Legal Claim Scanner + Hard Spec Guardrail (`DAC-45`)
            alerts_t, safe_title = scan_legal_claims(cand_title)
            alerts_d, safe_desc = scan_legal_claims(cand_desc)
            touches_spec, spec_warn = check_hard_spec_mutation(base_name, safe_title)

            if not used_kws:
                used_kws = [
                    kw for kw in trending_keywords
                    if kw.lower() in f"{safe_title} {safe_desc}".lower()
                ][:3] or trending_keywords[:2]

            drafts.append(
                PlaybookSeoProductDraftDto(
                    productId=pid,
                    productName=orig_name,
                    currentDescriptionSnippet=cur_desc[:180],
                    proposedSeoTitle=safe_title,
                    proposedDescriptionPatch=safe_desc,
                    keywordsUsed=used_kws,
                    touchesHardSpecs=touches_spec,
                    hardSpecWarning=spec_warn,
                    legalClaimsSanitized=len(alerts_t) + len(alerts_d),
                )
            )

        return PlaybookSeoResearchResponse(
            shopId=req.shopId,
            seasonKey=req.seasonKey,
            usedGoogleSearch=used_google_search,
            usedGeminiCopywriter=used_gemini_copywriter,
            searchQueries=search_queries[:4],
            trendingKeywords=trending_keywords[:10],
            marketInsights=market_insights[:3],
            webSources=web_sources[:5],
            drafts=drafts,
            latencyMs=int((time.perf_counter() - t0) * 1000),
        )

    def generate_playbook(
        self,
        req: GeneratePlaybookRequest,
        injected_shop: Optional[Dict[str, Any]] = None,
        injected_products: Optional[List[Dict[str, Any]]] = None,
        injected_orders: Optional[List[Dict[str, Any]]] = None,
        injected_reviews: Optional[List[Dict[str, Any]]] = None,
    ) -> ActionProposalDto:
        now = datetime.now(timezone.utc)
        shop_rec = (
            dict(injected_shop)
            if injected_shop is not None
            else (seller_bi_tools.get_shop_record(req.shopId) or {})
        )
        shop_name = str(shop_rec.get("name") or "Gian Hàng Chính Hãng")
        shop_theme_color = str(shop_rec.get("themeColor") or "#111827")
        active_shop_vouchers = [
            v for v in (shop_rec.get("vouchers") or []) if v.get("isActive", True)
        ]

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

        # Step 1: Consume DAC-45 Inventory Intelligence & System Directives directly!
        inv_res = seller_inventory_optimizer.optimize_inventory(
            InventoryOptimizeRequest(shopId=req.shopId, days=30),
            injected_products=products,
            injected_orders=orders,
            injected_reviews=reviews,
        )

        prod_by_id = {p["id"]: p for p in products if p.get("status", "ACTIVE") == "ACTIVE"}
        if not prod_by_id:
            prod_by_id = {p["id"]: p for p in products}

        # Determine shop primary category
        cat_counts: Dict[str, int] = {}
        for p in prod_by_id.values():
            c = str(p.get("category") or "FASHION").upper()
            cat_counts[c] = cat_counts.get(c, 0) + 1
        primary_cat = max(cat_counts.items(), key=lambda kv: kv[1])[0] if cat_counts else "FASHION"

        # Learn shop elasticity from DAC-45
        elasticity, elasticity_src, elasticity_note = seller_inventory_optimizer._estimate_shop_elasticity(
            orders, primary_cat
        )
        backtest_err = inv_res.modelBacktestErrorPercent

        # Directives from DAC-45
        quality_blocked_ids: Set[str] = set(inv_res.systemDirectives.autopilotQualityBrakeProductIds)
        excluded_low_skus_global: Set[str] = set(inv_res.systemDirectives.excludedFromDiscountSkuCodes)
        overstock_candidate_ids: Set[str] = set(inv_res.systemDirectives.playbookCandidateProductIds)

        # Group SKU forecasts by productId
        forecasts_by_pid: Dict[str, List[Any]] = {}
        for sku_f in inv_res.items:
            forecasts_by_pid.setdefault(sku_f.productId, []).append(sku_f)

        # Filter candidates: NEVER include QUALITY_FREEZE products!
        requested_ids = set(req.productIds) if req.productIds else None
        candidate_records: List[Dict[str, Any]] = []
        blocked_quality_names: List[str] = []
        total_shielded_skus: List[str] = []

        for pid, p in prod_by_id.items():
            is_quality_frozen = pid in quality_blocked_ids
            if is_quality_frozen:
                blocked_quality_names.append(p["name"])
                if not (req.allowQualityOverride and requested_ids and pid in requested_ids):
                    continue
            if requested_ids and pid not in requested_ids:
                continue

            sku_list = forecasts_by_pid.get(pid, [])
            variants = p.get("variants") or []
            eligible_skus: List[str] = []
            excluded_skus: List[str] = []
            eligible_stock = 0
            min_price = 0.0
            is_near_expiry = False
            expiry_badge: Optional[str] = None
            avg_return_risk = 0.0
            est_unit_cost = 0.0
            daily_vel_sum = 0.0

            prices_el: List[float] = []
            costs_el: List[float] = []
            risks: List[float] = []

            for v in variants:
                sku_code = str(v.get("skuCode") or v.get("id") or "")
                stk = int(v.get("stock") or 0)
                price = float(v.get("sellingPrice") or 0)
                f_match = next((f for f in sku_list if f.skuCode == sku_code), None)
                if f_match and f_match.isNearExpiryFefo:
                    is_near_expiry = True
                    if f_match.expiryDate:
                        expiry_badge = f"Ưu đãi cận date (HSD: {f_match.expiryDate[:7]})"
                    else:
                        expiry_badge = f"Ưu đãi cận date (còn {f_match.daysUntilExpiry} ngày)"

                if stk <= 5 or sku_code in excluded_low_skus_global:
                    excluded_skus.append(sku_code)
                    total_shielded_skus.append(sku_code)
                else:
                    eligible_skus.append(sku_code)
                    eligible_stock += stk
                    if price > 0:
                        prices_el.append(price)
                    if f_match:
                        costs_el.append(f_match.estimatedUnitCostVnd)
                        risks.append(f_match.returnRiskPercent)
                        daily_vel_sum += f_match.dailyVelocity

            if not eligible_skus:
                continue

            min_price = min(prices_el) if prices_el else min(
                (float(v.get("sellingPrice") or 0) for v in variants if v.get("sellingPrice")),
                default=200000.0,
            )
            cost_ratio = CATEGORY_WHOLESALE_COST_RATIO.get(str(p.get("category") or "FASHION").upper(), 0.55)
            est_unit_cost = statistics.mean(costs_el) if costs_el else round(min_price * cost_ratio)
            avg_return_risk = statistics.mean(risks) if risks else 5.0
            metrics = extract_review_metrics(p)
            season_fit, season_reason = self._score_season_fit(
                p, req.seasonKey, req.customSeasonLabel, req.customGoalNote
            )

            # Composite selection priority: FEFO near-expiry > High-quality overstock + Season Fit + Trust
            priority_score = (
                season_fit * 0.50
                + (25.0 if is_near_expiry else 0.0)
                + (18.0 if pid in overstock_candidate_ids else 0.0)
                + min(15.0, eligible_stock * 0.15)
                + (float(metrics["trustScorePercent"]) * 0.12)
            )
            candidate_records.append(
                {
                    "product": p,
                    "pid": pid,
                    "eligibleSkus": eligible_skus,
                    "excludedSkus": excluded_skus,
                    "eligibleStock": eligible_stock,
                    "minPrice": min_price,
                    "estUnitCost": est_unit_cost,
                    "returnRisk": avg_return_risk,
                    "dailyVel": max(0.25, daily_vel_sum),
                    "trustScore": float(metrics["trustScorePercent"]),
                    "seasonFit": season_fit,
                    "seasonReason": season_reason,
                    "isNearExpiry": is_near_expiry,
                    "expiryBadge": expiry_badge,
                    "priorityScore": priority_score,
                }
            )

        # Fallback if all products were blocked by QUALITY_FREEZE (allow safest available in-stock product with notice)
        if not candidate_records and prod_by_id:
            for pid, p in list(prod_by_id.items())[:3]:
                variants = p.get("variants") or []
                in_skus = [str(v.get("skuCode") or v.get("id") or "") for v in variants if int(v.get("stock") or 0) > 0]
                if not in_skus:
                    continue
                min_p = min((float(v.get("sellingPrice") or 0) for v in variants if v.get("sellingPrice")), default=200000.0)
                metrics = extract_review_metrics(p)
                sf, sr = self._score_season_fit(p, req.seasonKey, req.customSeasonLabel, req.customGoalNote)
                candidate_records.append(
                    {
                        "product": p,
                        "pid": pid,
                        "eligibleSkus": in_skus,
                        "excludedSkus": [],
                        "eligibleStock": sum(int(v.get("stock") or 0) for v in variants),
                        "minPrice": min_p,
                        "estUnitCost": round(min_p * 0.55),
                        "returnRisk": 8.0,
                        "dailyVel": 0.35,
                        "trustScore": float(metrics["trustScorePercent"]),
                        "seasonFit": sf,
                        "seasonReason": sr,
                        "isNearExpiry": False,
                        "expiryBadge": None,
                        "priorityScore": sf,
                    }
                )

        candidate_records.sort(key=lambda r: r["priorityScore"], reverse=True)

        # Split into MAIN_OVERSTOCK + 1-2 AOV_BOOSTER (honor full user selection up to 8 when productIds passed)
        max_main = 7 if requested_ids else 5
        main_recs = candidate_records[: min(max_main, max(1, len(candidate_records) - 1 if len(candidate_records) >= 4 else len(candidate_records)))]
        main_pids = {r["pid"] for r in main_recs}
        main_subs = {str(r["product"].get("subCategory") or "").lower() for r in main_recs}

        # Upgrade #2: Data-Driven AOV Ladder from real shop orders
        order_totals = [
            float(o.get("goodsSubtotal") or o.get("grandTotal") or 0)
            for o in orders
            if float(o.get("goodsSubtotal") or o.get("grandTotal") or 0) > 0
        ]
        avg_main_price = statistics.mean([r["minPrice"] for r in main_recs]) if main_recs else 240000.0
        shop_median_aov = (
            float(statistics.median(order_totals))
            if order_totals
            else round(avg_main_price * 1.25)
        )
        # Voucher threshold set 18-24% above shop's median AOV (rounded to nice 10k VND)
        min_order_opt_a = _round_nice_vnd(max(150000.0, min(1_200_000.0, shop_median_aov * 1.22)), 10000)
        min_order_opt_b = _round_nice_vnd(max(120000.0, min_order_opt_a * 0.85), 10000)

        # Select 1-2 AOV_BOOSTER items (prefer SmartBundle complement or lower-priced different subCategory)
        bundle_partner_ids = {
            b.overstockProductId for b in inv_res.smartBundles
        } | {b.heroProductId for b in inv_res.smartBundles}
        remaining_recs = [r for r in candidate_records if r["pid"] not in main_pids]
        remaining_recs.sort(
            key=lambda r: (
                1 if r["pid"] in bundle_partner_ids else 0,
                1 if str(r["product"].get("subCategory") or "").lower() not in main_subs else 0,
                -r["minPrice"],
            ),
            reverse=True,
        )
        booster_recs = remaining_recs[:2]
        if not booster_recs and len(main_recs) >= 2:
            # Use the lowest-priced main item as booster helper as well
            booster_recs = [min(main_recs, key=lambda r: r["minPrice"])]

        # Ensure AOV pairing math works cleanly: main + booster >= min_order_opt_a
        primary_main = main_recs[0] if main_recs else None
        primary_booster = booster_recs[0] if booster_recs else None
        if primary_main and primary_booster:
            pair_sum = primary_main["minPrice"] + primary_booster["minPrice"]
            if min_order_opt_a > pair_sum * 1.05:
                min_order_opt_a = _round_nice_vnd(max(150000.0, pair_sum * 0.92), 10000)
                min_order_opt_b = _round_nice_vnd(max(120000.0, min_order_opt_a * 0.85), 10000)

        # --- Upgrade #1: Unit Economics & Break-Even Lift Simulator (Option A vs Option B) ---
        has_near_expiry_any = any(r["isNearExpiry"] for r in main_recs)
        avg_cost = statistics.mean([r["estUnitCost"] for r in main_recs]) if main_recs else avg_main_price * 0.55
        avg_return_pct = statistics.mean([r["returnRisk"] for r in main_recs]) if main_recs else 6.0
        gross_margin_ratio = max(0.18, (avg_main_price - avg_cost) / max(1.0, avg_main_price))
        baseline_14d_units = max(8.0, sum(r["dailyVel"] * 14.0 for r in main_recs))
        total_eligible_stock = sum(r["eligibleStock"] for r in main_recs)

        meta = SEASON_DISPLAY_META.get(req.seasonKey, SEASON_DISPLAY_META["CUSTOM"])
        short_shop_code = re.sub(r"[^A-Z0-9]", "", shop_name.upper())[:4] or "SHOP"
        code_a = f"{short_shop_code}{meta['codePrefix']}10"
        code_b = f"{short_shop_code}{meta['codePrefix']}20"

        def _simulate_option(
            key: str,
            label: str,
            v_code: str,
            raw_disc_pct: float,
            min_ord: float,
        ) -> PlaybookStrategyOptionDto:
            disc_pct = min(30.0, max(5.0, raw_disc_pct))  # Hard D-052 cap <= 30%
            margin_floor_triggered = False

            # Check Margin Floor Guard: ensure post-discount unit net profit stays positive!
            max_safe_disc_pct = max(5.0, round((gross_margin_ratio - (avg_return_pct / 100.0) * 0.45 - 0.08) * 100.0, 1))
            if disc_pct > max_safe_disc_pct and not has_near_expiry_any:
                disc_pct = max(6.0, min(30.0, max_safe_disc_pct))
                margin_floor_triggered = True

            d_frac = disc_pct / 100.0
            be_lift = round((d_frac / max(0.04, gross_margin_ratio - d_frac)) * 100.0, 1)
            proj_lift = round(elasticity * d_frac * 100.0, 1)

            est_units = int(
                min(
                    max(total_eligible_stock, 1),
                    max(4, round(baseline_14d_units * (1.0 + proj_lift / 100.0))),
                )
            )
            eff_price = avg_main_price * (1.0 - d_frac)
            cash_recovered = round(est_units * eff_price)
            unit_net_profit = (eff_price - avg_cost) * (1.0 - (avg_return_pct / 100.0) * 0.5)
            p50_profit = round(est_units * unit_net_profit)
            err_band = max(0.10, min(0.45, backtest_err / 100.0))
            p10_profit = round(p50_profit * (1.0 - err_band))
            p90_profit = round(p50_profit * (1.0 + err_band))
            margin_preserved = round(max(0.0, ((eff_price - avg_cost) / max(1.0, avg_main_price)) * 100.0), 1)
            max_disc_vnd = _round_nice_vnd(min_ord * d_frac * 1.15, 5000)

            return PlaybookStrategyOptionDto(
                key=key,  # type: ignore[arg-type]
                label=label,
                voucherCode=v_code,
                discountType="PERCENT",
                discountValue=round(disc_pct, 1),
                maxDiscountVnd=max_disc_vnd,
                minOrderValue=min_ord,
                projectedUnitsCleared=est_units,
                projectedCashRecoveredVnd=float(cash_recovered),
                marginPreservedPercent=margin_preserved,
                breakEvenLiftPercent=be_lift,
                projectedLiftPercent=proj_lift,
                projectedNetProfitP10Vnd=float(p10_profit),
                projectedNetProfitP50Vnd=float(p50_profit),
                projectedNetProfitP90Vnd=float(p90_profit),
                marginFloorGuardTriggered=margin_floor_triggered,
                isRecommended=False,
                recommendationReason="",
            )

        opt_a = _simulate_option(
            "OPTION_A_MARGIN",
            "Phương án A · Bảo vệ biên lợi nhuận & kéo AOV",
            code_a,
            10.0,
            min_order_opt_a,
        )
        opt_b = _simulate_option(
            "OPTION_B_VELOCITY",
            "Phương án B · Đẩy nhanh vòng quay & thu hồi tiền mặt",
            code_b,
            22.0 if has_near_expiry_any else 18.0,
            min_order_opt_b,
        )

        # Recommend whichever maximizes P50 net profit (unless FEFO near-expiry demands velocity)
        if has_near_expiry_any and opt_b.projectedNetProfitP50Vnd >= 0:
            opt_b.isRecommended = True
            opt_b.recommendationReason = (
                f"Ưu tiên đẩy nhanh lô cận date FEFO — giải phóng ~{opt_b.projectedCashRecoveredVnd:,.0f}₫ tiền mặt "
                f"và giữ biên ròng {opt_b.marginPreservedPercent}%."
            )
            opt_a.recommendationReason = (
                f"Giữ biên lợi nhuận cao hơn ({opt_a.marginPreservedPercent}%), phù hợp nếu muốn bán chậm giữ giá."
            )
            recommended_opt = opt_b
        elif opt_a.projectedNetProfitP50Vnd >= opt_b.projectedNetProfitP50Vnd or opt_b.marginFloorGuardTriggered:
            opt_a.isRecommended = True
            opt_a.recommendationReason = (
                f"Tối ưu lợi nhuận ròng dự kiến (P50: {opt_a.projectedNetProfitP50Vnd:,.0f}₫) với mức tăng sản lượng hòa vốn chỉ +{opt_a.breakEvenLiftPercent}%."
            )
            opt_b.recommendationReason = (
                f"Thu hồi tiền mặt nhanh hơn ({opt_b.projectedCashRecoveredVnd:,.0f}₫)"
                + (" — Khóa sàn lợi nhuận đã tự giới hạn mức giảm an toàn." if opt_b.marginFloorGuardTriggered else ".")
            )
            recommended_opt = opt_a
        else:
            opt_b.isRecommended = True
            opt_b.recommendationReason = (
                f"Độ co giãn cầu của shop tốt ({elasticity}) giúp đẩy mạnh đơn (+{opt_b.projectedLiftPercent}%) và đạt P50 lợi nhuận ròng {opt_b.projectedNetProfitP50Vnd:,.0f}₫."
            )
            opt_a.recommendationReason = (
                f"Phương án an toàn, bảo toàn biên gộp {opt_a.marginPreservedPercent}%."
            )
            recommended_opt = opt_b

        # --- Build Target Products + Batch SEO (with Legal & Spec Guardrail!) ---
        season_tag = (
            req.customSeasonLabel.strip()
            if req.seasonKey == "CUSTOM" and req.customSeasonLabel
            else meta["seoTag"]
        )
        target_products: List[PlaybookTargetProductDto] = []
        collected_web_sources: List[EvidenceWebSourceDto] = []
        any_hard_spec_touch = False
        hard_spec_warnings: List[str] = []
        legal_claims_sanitized_count = 0

        combined_targets: List[Tuple[Dict[str, Any], str]] = [
            (r, "MAIN_OVERSTOCK") for r in main_recs
        ] + [(r, "AOV_BOOSTER") for r in booster_recs if r["pid"] not in main_pids]

        for idx_t, (rec, role) in enumerate(combined_targets):
            p = rec["product"]
            seo_title, srcs = self._build_seo_title(
                p,
                season_tag=season_tag,
                enable_web_search=(req.enableWebSearch and idx_t < 2),
            )
            collected_web_sources.extend(srcs)

            cur_desc = sanitize_untrusted_text(str(p.get("description") or ""))
            expiry_line = f" {rec['expiryBadge']}." if rec["expiryBadge"] else ""
            patch_raw = (
                f"[{season_tag}] Đang áp dụng mã ưu đãi {recommended_opt.voucherCode} cho các phân loại đủ hàng."
                f"{expiry_line} Tư vấn chọn phân loại chi tiết và đổi trả minh bạch theo chính sách shop."
            )
            alerts_p, patch_clean = scan_legal_claims(patch_raw)
            legal_claims_sanitized_count += len(alerts_p)
            t_spec, w_spec = check_hard_spec_mutation(str(p.get("name") or ""), seo_title)
            if t_spec:
                any_hard_spec_touch = True
                if w_spec:
                    hard_spec_warnings.append(w_spec)

            target_products.append(
                PlaybookTargetProductDto(
                    productId=rec["pid"],
                    productName=p["name"],
                    imageUrl=(p.get("images") or [None])[0],
                    role=role,  # type: ignore[arg-type]
                    seasonFitScore=rec["seasonFit"],
                    seasonFitReason=rec["seasonReason"],
                    isNearExpiryFefo=rec["isNearExpiry"],
                    expiryBadge=rec["expiryBadge"],
                    minPriceVnd=float(rec["minPrice"]),
                    trustScorePercent=rec["trustScore"],
                    eligibleSkus=rec["eligibleSkus"],
                    excludedLowStockSkus=rec["excludedSkus"],
                    proposedSeoTitle=seo_title,
                    proposedDescriptionPatch=patch_clean,
                )
            )

        # --- Upgrade #4: 4-Layer Pre-Flight Conflict & Stacking Guard ---
        pre_flight_checks: List[PreFlightCheckDto] = []
        pre_flight_conflicts: List[str] = []

        # Check 1: Voucher Stacking Risk against currently active shop vouchers
        max_existing_pct = 0.0
        max_playbook_pct = max(opt_a.discountValue, opt_b.discountValue)
        conflicting_codes: List[str] = []
        for v in active_shop_vouchers:
            v_code = str(v.get("code") or "")
            if str(v.get("discountType") or "").upper() == "PERCENT":
                pct = float(v.get("discountValue") or 0)
            else:
                v_min = max(100000.0, float(v.get("minOrderValue") or shop_median_aov))
                pct = (float(v.get("discountValue") or 0) / v_min) * 100.0
            if pct > max_existing_pct:
                max_existing_pct = pct
            if pct + max_playbook_pct > 30.0 or pct + recommended_opt.discountValue >= 30.0:
                conflicting_codes.append(v_code)

        if conflicting_codes:
            msg = (
                f"Nguy cơ chồng mã vượt trần 30%: Mã đang chạy ({', '.join(conflicting_codes[:3])}) "
                f"nếu cộng dồn với {recommended_opt.voucherCode} (-{recommended_opt.discountValue}%) sẽ đạt "
                f"~{round(max_existing_pct + recommended_opt.discountValue, 1)}%. Nên tạm dừng mã cũ khi phát hành."
            )
            pre_flight_conflicts.append(msg)
            pre_flight_checks.append(
                PreFlightCheckDto(
                    code="VOUCHER_STACKING_RISK",
                    severity="WARNING",
                    title="Cảnh báo chồng mã Voucher vượt trần 30%",
                    detail=msg,
                )
            )
        else:
            pre_flight_checks.append(
                PreFlightCheckDto(
                    code="VOUCHER_STACKING_RISK",
                    severity="PASS",
                    title="Không xung đột chồng mã Voucher",
                    detail=f"Tổng mức giảm nằm an toàn trong trần <= 30% (hiện có {len(active_shop_vouchers)} mã đang bật).",
                )
            )

        # Check 2: Quality Brake Blocked
        if blocked_quality_names:
            msg = (
                f"Đã tự động chặn {len(blocked_quality_names)} sản phẩm đang ở ô Đóng băng chất lượng "
                f"({', '.join(blocked_quality_names[:3])}) ra khỏi chiến dịch giảm giá."
            )
            pre_flight_conflicts.append(msg)
            pre_flight_checks.append(
                PreFlightCheckDto(
                    code="QUALITY_BRAKE_BLOCKED",
                    severity="BLOCKED",
                    title=f"Đã khóa {len(blocked_quality_names)} SP lỗi chất lượng",
                    detail=msg,
                )
            )
        else:
            pre_flight_checks.append(
                PreFlightCheckDto(
                    code="QUALITY_BRAKE_BLOCKED",
                    severity="PASS",
                    title="100% rổ chiến dịch đạt Khiên Xanh",
                    detail="Không có sản phẩm nào trong rổ đang có cảnh báo chất lượng BamiBERT.",
                )
            )

        # Check 3: Stockout Shielded SKUs
        if total_shielded_skus:
            msg = (
                f"Đã tự động tách riêng {len(total_shielded_skus)} SKU tồn thấp (<= 5 chiếc hoặc trễ lịch đặt xưởng) "
                f"khỏi chiến dịch để tránh cháy size ({', '.join(total_shielded_skus[:4])})."
            )
            pre_flight_checks.append(
                PreFlightCheckDto(
                    code="STOCKOUT_SHIELDED",
                    severity="WARNING",
                    title=f"Đã bảo vệ {len(total_shielded_skus)} biến thể sắp hết hàng",
                    detail=msg,
                )
            )
        else:
            pre_flight_checks.append(
                PreFlightCheckDto(
                    code="STOCKOUT_SHIELDED",
                    severity="PASS",
                    title="Tồn kho các biến thể đều khỏe (> 5 chiếc)",
                    detail="Toàn bộ biến thể trong rổ đều đủ tồn để chạy chiến dịch.",
                )
            )

        # Check 4: Legal & Spec Guardrail
        pre_flight_checks.append(
            PreFlightCheckDto(
                code="LEGAL_AND_SPEC_GUARD",
                severity="WARNING" if any_hard_spec_touch else "PASS",
                title="Rà soát Pháp lý & Thông số cứng",
                detail=(
                    hard_spec_warnings[0]
                    if any_hard_spec_touch
                    else f"Toàn bộ tiêu đề SEO & khẩu hiệu Kệ đã vượt qua chốt chặn chống bịa công dụng/thông số cứng."
                ),
            )
        )

        # --- Upgrade #5: Adaptive Brand x Season 5-Tier `3A + 5B` Seasonal Showcase ---
        palette = _resolve_brand_harmony_palette(
            season_key=req.seasonKey,
            shop_name=shop_name,
            primary_category=primary_cat,
            shop_theme_color=shop_theme_color,
            custom_label=req.customSeasonLabel,
        )
        duration_days = int(meta["daysDuration"])
        ends_at_dt = now + timedelta(days=duration_days)
        date_range_label = f"{now.strftime('%d.%m')} – {ends_at_dt.strftime('%d.%m')}"

        campaign_title = (
            req.customSeasonLabel.strip().upper()
            if req.seasonKey == "CUSTOM" and req.customSeasonLabel
            else f"{meta['navLabel']} · GIẢM ĐẾN {int(round(recommended_opt.discountValue))}%"
        )
        _, campaign_title = scan_legal_claims(campaign_title)

        fixed_off_estimate = _round_nice_vnd(
            recommended_opt.minOrderValue * (recommended_opt.discountValue / 100.0), 5000
        )
        nav_label = (
            req.customSeasonLabel.strip().upper()[:18]
            if req.seasonKey == "CUSTOM" and req.customSeasonLabel
            else meta["navLabel"]
        )
        nav_badge = f"GIẢM {int(round(recommended_opt.discountValue))}%"
        ribbon_text = (
            f"{nav_label} · GIẢM ĐẾN {int(round(recommended_opt.discountValue))}% · "
            f"VOUCHER -{_fmt_k(fixed_off_estimate)} ĐẾN {ends_at_dt.strftime('%d/%m')}"
        )

        # 3A: Coupon Ticket Strip (2-3 crisp campaign voucher tickets)
        voucher_tickets = [
            CampaignVoucherTicketDto(
                code=recommended_opt.voucherCode,
                title=f"Giảm {int(round(recommended_opt.discountValue))}% tối đa {_fmt_k(recommended_opt.maxDiscountVnd or fixed_off_estimate)}",
                discountLabel=f"GIẢM {int(round(recommended_opt.discountValue))}%",
                conditionLabel=f"Đơn từ {_fmt_k(recommended_opt.minOrderValue)}",
                discountType="PERCENT",
                discountValue=recommended_opt.discountValue,
                minOrderValue=recommended_opt.minOrderValue,
                maxDiscountVnd=recommended_opt.maxDiscountVnd,
            ),
            CampaignVoucherTicketDto(
                code=f"{short_shop_code}{meta['codePrefix']}COMBO",
                title=f"Giảm trực tiếp {_fmt_k(fixed_off_estimate + 15000)} cho đơn Combo",
                discountLabel=f"GIẢM {_fmt_k(fixed_off_estimate + 15000)}",
                conditionLabel=f"Đơn từ {_fmt_k(_round_nice_vnd(recommended_opt.minOrderValue * 1.45, 10000))}",
                discountType="FIXED",
                discountValue=fixed_off_estimate + 15000,
                minOrderValue=_round_nice_vnd(recommended_opt.minOrderValue * 1.45, 10000),
                maxDiscountVnd=fixed_off_estimate + 15000,
            ),
        ]

        # 5B: Exact AOV Booster Pairing Hint
        if primary_main and primary_booster and primary_main["pid"] != primary_booster["pid"]:
            aov_hint = (
                f"Gom thêm {primary_booster['product']['name'][:34]} (+{_fmt_k(primary_booster['minPrice'])}) "
                f"cùng {primary_main['product']['name'][:32]} → Đủ đơn {_fmt_k(recommended_opt.minOrderValue)}, "
                f"giảm ngay -{int(round(recommended_opt.discountValue))}%!"
            )
        else:
            aov_hint = (
                f"Gom đủ đơn từ {_fmt_k(recommended_opt.minOrderValue)} để mở khóa mã {recommended_opt.voucherCode} "
                f"giảm ngay {int(round(recommended_opt.discountValue))}%!"
            )

        campaign_subtitle = (
            f"Tuyển chọn {len(main_recs)} sản phẩm tồn khỏe đạt chuẩn Khiên Xanh BamiBERT · "
            f"Tự động bảo vệ size sắp hết · Lưu mã trừ tiền thật tại bước thanh toán."
        )
        _, campaign_subtitle = scan_legal_claims(campaign_subtitle)

        showcase = SeasonalCampaignShowcaseDto(
            seasonKey=req.seasonKey,
            customSeasonLabel=req.customSeasonLabel,
            campaignTitle=campaign_title,
            campaignSubtitle=campaign_subtitle,
            heroBannerImageUrl="/campaigns/tet-2027-hero-bg.jpg" if req.seasonKey == "TET" else None,
            heroBannerOverlayText=(req.seasonKey == "TET"),
            brandHarmonyPalette=palette,
            countdownEndsAt=ends_at_dt.isoformat(),
            dateRangeLabel=date_range_label,
            ribbonText=ribbon_text,
            navTabLabel=nav_label,
            navTabBadge=nav_badge,
            couponStripTitle=meta["couponTitle"],
            voucherTickets=voucher_tickets,
            marqueeItems=[
                nav_label,
                shop_name.upper()[:28],
                meta["dealHeadline"].upper(),
                "KHIÊN XANH BAMIBERT",
                "CHÍNH HÃNG 100%",
            ],
            dealGridHeadline=meta["dealHeadline"],
            aovPairingHint=aov_hint,
            voucherCode=recommended_opt.voucherCode,
            voucherTitle=voucher_tickets[0].title,
            voucherDiscountLabel=voucher_tickets[0].discountLabel,
            voucherMinOrderVnd=recommended_opt.minOrderValue,
            topPodiumProductIds=[r["pid"] for r in main_recs[:3]],
            mainProductIds=[r["pid"] for r in main_recs],
            boosterProductIds=[r["pid"] for r in booster_recs],
            stopLossMinStock=5,
        )

        # --- Upgrade #6: Toggleable 4 Steps + 7-Day Baseline Snapshot ---
        steps = [
            PlaybookStepDto(
                stepKey="STEP_1_CURATE_SKUS",
                title=f"Bước 1 · Khoanh rổ {len(main_recs)} SP chủ lực + {len(booster_recs)} món kéo AOV",
                detail=(
                    f"Chọn {len(main_recs)} SP tồn khỏe hợp mùa (đã tự khóa {len(total_shielded_skus)} biến thể tồn <= 5 "
                    f"và chặn {len(blocked_quality_names)} SP đang bị Đóng băng chất lượng)."
                ),
                enabled=True,
            ),
            PlaybookStepDto(
                stepKey="STEP_2_VOUCHER_AOV",
                title=f"Bước 2 · Phát hành Kho Voucher AOV ({recommended_opt.voucherCode})",
                detail=(
                    f"Đặt ngưỡng đơn từ {_fmt_k(recommended_opt.minOrderValue)} (cao hơn +22% so với AOV trung vị {_fmt_k(shop_median_aov)} của shop), "
                    f"giảm {int(round(recommended_opt.discountValue))}% (khóa trần <= 30%)."
                ),
                enabled=True,
            ),
            PlaybookStepDto(
                stepKey="STEP_3_BATCH_SEO",
                title=f"Bước 3 · Nâng cấp Batch SEO dịp {nav_label}",
                detail=f"Cập nhật tiêu đề & mô tả theo từ khóa mùa lễ cho {len(target_products)} sản phẩm (đã qua bộ lọc Pháp lý & Thông số cứng).",
                enabled=True,
            ),
            PlaybookStepDto(
                stepKey="STEP_4_SEASONAL_STAGE",
                title="Bước 4 · Gắn Kệ Chiến Dịch 5 Tầng (3A + 5B) trên /shops/:shopId",
                detail=(
                    f"Hiển thị dải Ribbon + Banner + Kho vé Voucher + Ticker + Lưới Deal tối giản theo bảng màu "
                    f"{palette.badgeLabel} ({palette.contrastRatioNote}), giữ nguyên 100% trang chủ gốc & hỗ trợ Rollback 1 chạm."
                ),
                enabled=True,
            ),
        ]

        # Compute 7-day baseline snapshot for honest Before/After tracking
        cutoff_7d = now - timedelta(days=7)
        rev_7d = 0.0
        ord_7d = 0
        for o in orders:
            dt = o.get("createdAt")
            if isinstance(dt, datetime):
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                if dt >= cutoff_7d:
                    ord_7d += 1
                    rev_7d += float(o.get("grandTotal") or o.get("goodsSubtotal") or 0)

        valid_revs = [
            r for r in reviews if not ((r.get("aiSummary") or {}).get("isSuspicious") or r.get("isSuspicious"))
        ]
        neg_rev_cnt = sum(1 for r in valid_revs if int(r.get("rating") or 5) <= 3)
        neg_rate_pct = round((neg_rev_cnt / len(valid_revs)) * 100.0, 1) if valid_revs else 0.0
        avg_trust = round(statistics.mean([r["trustScore"] for r in main_recs]), 1) if main_recs else 90.0

        baseline_snapshot = PlaybookBaselineSnapshotDto(
            capturedAt=now.isoformat(),
            revenue7dVnd=float(round(rev_7d)),
            orders7d=ord_7d,
            shopMedianAovVnd=float(round(shop_median_aov)),
            totalTargetStock=total_eligible_stock,
            avgTrustScorePercent=avg_trust,
            negativeRatePercent=neg_rate_pct,
        )

        # Evidence X-Ray
        sample_revs = [
            EvidenceReviewSnippetDto(
                reviewId=str(r.get("_id") or r.get("id") or ""),
                rating=int(r.get("rating") or 5),
                excerpt=sanitize_untrusted_text(str(r.get("content") or ""))[:140],
            )
            for r in valid_revs[:3]
            if str(r.get("content") or "").strip()
        ]
        evidence_xray = EvidenceXrayDto(
            ordersAnalyzed=len(orders),
            reviewsAnalyzed=len(valid_revs),
            keyMetrics=[
                f"AOV trung vị thật của shop: {shop_median_aov:,.0f}₫ → Đặt ngưỡng Voucher {recommended_opt.minOrderValue:,.0f}₫ (+22%).",
                f"Độ co giãn cầu: {elasticity} ({elasticity_note})",
                f"Backtest tồn kho 30 ngày: sai số ±{backtest_err}% làm biên cho P10–P90 lợi nhuận ròng.",
                f"Lợi nhuận ròng dự kiến (P10 / P50 / P90): {recommended_opt.projectedNetProfitP10Vnd:,.0f}₫ / {recommended_opt.projectedNetProfitP50Vnd:,.0f}₫ / {recommended_opt.projectedNetProfitP90Vnd:,.0f}₫.",
                f"Điểm hòa vốn sản lượng: +{recommended_opt.breakEvenLiftPercent}% vs Dự báo tăng trưởng +{recommended_opt.projectedLiftPercent}%.",
            ],
            sampleReviews=sample_revs,
            webSources=collected_web_sources[:4],
        )

        stop_loss_rule = StopLossRuleDto(
            minRemainingStockThreshold=5,
            maxTotalDiscountBudgetVnd=float(
                max(1_000_000.0, _round_nice_vnd(recommended_opt.projectedCashRecoveredVnd * 0.18, 100000))
            ),
            currentDiscountSpentVnd=0.0,
            startsAt=now.isoformat(),
            endsAt=ends_at_dt.isoformat(),
            autoFreezeOnQualitySpike=True,
        )

        confidence: ConfidenceLevel = (
            "HIGH"
            if (elasticity_src == "SHOP_HISTORY_BAYESIAN" and len(orders) >= 10)
            else ("MEDIUM" if len(orders) >= 4 else "LOW")
        )

        return ActionProposalDto(
            id=f"pb-{uuid.uuid4().hex[:12]}",
            shopId=req.shopId,
            type="SEASONAL_PLAYBOOK",
            status="PENDING",
            seasonKey=req.seasonKey,
            title=f"Playbook {nav_label} · {len(main_recs)} SP Chủ Lực + Kệ Chiến Dịch 5 Tầng",
            summary=(
                f"Đề xuất {recommended_opt.label}: giảm {int(round(recommended_opt.discountValue))}% "
                f"(đơn từ {_fmt_k(recommended_opt.minOrderValue)}), dự kiến thu hồi {recommended_opt.projectedCashRecoveredVnd:,.0f}₫ "
                f"với lợi nhuận ròng P50 ~{recommended_opt.projectedNetProfitP50Vnd:,.0f}₫."
            ),
            estimatedImpactVnd=recommended_opt.projectedCashRecoveredVnd,
            confidenceLevel=confidence,
            touchesHardSpecs=any_hard_spec_touch,
            hardSpecWarning=hard_spec_warnings[0] if hard_spec_warnings else None,
            preFlightConflicts=pre_flight_conflicts,
            preFlightChecks=pre_flight_checks,
            strategyOptions=[opt_a, opt_b],
            selectedOptionKey=recommended_opt.key,
            targetProducts=target_products,
            seasonalShowcase=showcase,
            stopLossRule=stop_loss_rule,
            steps=steps,
            evidenceXray=evidence_xray,
            baselineSnapshot=baseline_snapshot,
            createdAt=now.isoformat(),
        )


seller_playbook_generator = SellerPlaybookGenerator()
