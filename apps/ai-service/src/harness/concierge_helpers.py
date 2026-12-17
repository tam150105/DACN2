import re
from typing import Any, Dict, List, Optional, Tuple

from ..model_absa.schemas import ProductCategory
from ..review_trust.sku_shield import (
    ASPECT_LABELS_VI,
    AspectCountInput,
    SkuShieldDto,
    compute_sku_shield,
)
from .compare_service import (
    CompareProductInput,
    CompareSummaryRequest,
    FRIENDLY_ASPECT_NAMES,
    KEY_ASPECT_BY_CATEGORY,
    generate_compare_summary,
)
from .schemas import CardVariantOptionDto, RecommendedProductCardDto

_CHIPS_BLOCK_REGEX = re.compile(r"\[\[CHIPS\s*:\s*([^\]]+)\]\]", re.IGNORECASE)
_CARD_TOKEN_REGEX = re.compile(r"\[\[CARD\s*:\s*\d+\]\]", re.IGNORECASE)


def extract_inline_chips(reply: str) -> Tuple[str, List[str]]:
    """
    Extracts optional trailing `[[CHIPS: opt 1 | opt 2 | opt 3]]` line from an LLM reply,
    returning `(cleaned_reply, chips)` so follow-up pills match the exact closing question.
    """
    if not reply:
        return "", []
    chips: List[str] = []
    for match in _CHIPS_BLOCK_REGEX.finditer(reply):
        raw = match.group(1)
        for part in raw.split("|"):
            item = part.strip(" -•\"'")
            if 2 <= len(item) <= 72 and item not in chips:
                chips.append(item)
    cleaned = _CHIPS_BLOCK_REGEX.sub("", reply)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    return cleaned, chips[:3]


def strip_card_tokens(reply: str) -> str:
    """Removes `[[CARD:n]]` markers when storing compact plain text into conversation memory."""
    cleaned = _CARD_TOKEN_REGEX.sub("", reply or "")
    return re.sub(r"\n{3,}", "\n\n", cleaned).strip()


def extract_review_metrics(product: Dict[str, Any]) -> Dict[str, Any]:
    """Reads Sprint 2/3 nested `reviewSummary` with backward-compat fallback."""
    rs = product.get("reviewSummary") or {}
    review_count = int(rs.get("reviewCount") or product.get("reviewCount") or 0)
    trust_rating = float(
        rs.get("trustWeightedRating")
        or rs.get("avgRating")
        or product.get("avgRating")
        or 0.0
    )
    raw_rating = float(rs.get("rawAvgRating") or trust_rating)
    trust_pct = int(
        rs.get("trustScorePercent")
        if rs.get("trustScorePercent") is not None
        else 100
    )
    suspicious_cnt = int(rs.get("suspiciousReviewCount") or 0)
    verified_cnt = int(rs.get("verifiedReviewCount") or max(0, review_count - suspicious_cnt))

    wilson_raw = rs.get("wilsonAspectScores") or {}
    wilson_map: Dict[str, AspectCountInput] = {}
    for asp, val in wilson_raw.items():
        if isinstance(val, dict):
            wilson_map[asp] = AspectCountInput(
                positive=int(val.get("positive") or 0),
                neutral=int(val.get("neutral") or 0),
                negative=int(val.get("negative") or 0),
                wilsonScore=float(val.get("wilsonScore") or 0.0),
            )
    if not wilson_map and isinstance(rs.get("aspectScores"), dict):
        for asp, val in rs["aspectScores"].items():
            if isinstance(val, dict):
                pos = int(val.get("positive") or 0)
                neu = int(val.get("neutral") or 0)
                neg = int(val.get("negative") or 0)
                tot = pos + neu + neg
                wilson_map[asp] = AspectCountInput(
                    positive=pos,
                    neutral=neu,
                    negative=neg,
                    wilsonScore=round((pos / tot) * 100.0, 1) if tot > 0 else 0.0,
                )

    cat_str = str(product.get("category") or "FASHION").upper()
    try:
        cat_enum = ProductCategory(cat_str)
    except ValueError:
        cat_enum = ProductCategory.FASHION

    shield: Optional[SkuShieldDto] = compute_sku_shield(cat_enum, wilson_map)
    return {
        "categoryEnum": cat_enum,
        "reviewCount": review_count,
        "trustWeightedRating": round(trust_rating, 2),
        "rawAvgRating": round(raw_rating, 2),
        "trustScorePercent": trust_pct,
        "suspiciousCount": suspicious_cnt,
        "verifiedCount": verified_cnt,
        "wilsonMap": wilson_map,
        "skuShield": shield,
    }


def build_recommended_product_card(
    product: Dict[str, Any],
    similarity_percent: Optional[float] = None,
) -> RecommendedProductCardDto:
    variants = product.get("variants") or []
    prices = [int(v.get("sellingPrice") or 0) for v in variants if v.get("sellingPrice") is not None]
    min_price = min(prices) if prices else 0
    total_stock = sum(int(v.get("stock") or 0) for v in variants)
    in_stock_var = next((v for v in variants if int(v.get("stock") or 0) > 0), None)
    default_var = in_stock_var or (variants[0] if variants else None)

    images = [u for u in (product.get("images") or []) if isinstance(u, str) and u.strip()]
    metrics = extract_review_metrics(product)

    variant_options: List[CardVariantOptionDto] = []
    for v in variants[:8]:
        vid = str(v.get("id") or "")
        sku = str(v.get("skuCode") or "")
        if not vid:
            continue
        attrs = v.get("attributes") or {}
        attr_vals = [str(val).strip() for val in attrs.values() if str(val).strip()]
        label = " · ".join(attr_vals[:2]) if attr_vals else sku
        variant_options.append(
            CardVariantOptionDto(
                id=vid,
                skuCode=sku,
                label=label[:34],
                sellingPrice=int(v.get("sellingPrice") or min_price),
                stock=int(v.get("stock") or 0),
            )
        )

    return RecommendedProductCardDto(
        id=str(product.get("id") or product.get("_id") or ""),
        name=str(product.get("name") or ""),
        shopId=str(product.get("shopId") or ""),
        shopName=str(product.get("shopName") or ""),
        category=str(product.get("category") or "FASHION"),
        imageUrl=images[0] if images else None,
        minPrice=min_price,
        totalStock=total_stock,
        defaultVariantId=str(default_var.get("id")) if default_var and default_var.get("id") else None,
        defaultSkuCode=str(default_var.get("skuCode")) if default_var and default_var.get("skuCode") else None,
        variants=variant_options,
        trustWeightedRating=metrics["trustWeightedRating"],
        trustScorePercent=metrics["trustScorePercent"],
        reviewCount=metrics["reviewCount"],
        similarityPercent=similarity_percent,
        skuShield=metrics["skuShield"],
    )


def build_review_trust_qa_reply(
    product: Dict[str, Any],
    snippets: List[Dict[str, Any]],
) -> Tuple[str, List[str], Dict[str, Any]]:
    """Builds a natural, shopper-friendly summary of BamiBERT v3 aspect reviews & seeding check."""
    metrics = extract_review_metrics(product)
    name = product.get("name", "Sản phẩm")
    citations = [f"product:{product['id']}:reviews"]

    if metrics["reviewCount"] == 0:
        reply = (
            f"Sản phẩm **{name}** hiện chưa có đánh giá nào từ khách mua trước. "
            f"Bạn có thể xem kỹ mô tả chất liệu/phân loại hoặc hỏi mình thêm về chính sách đổi trả của shop nhé!"
        )
        return reply, citations, {"intent": "PRODUCT_REVIEW_QA", "reviewCount": 0, "productName": name}

    wilson_map: Dict[str, AspectCountInput] = metrics["wilsonMap"]
    praised = sorted(
        [(asp, st) for asp, st in wilson_map.items() if st.positive > 0],
        key=lambda x: (x[1].positive, x[1].wilsonScore),
        reverse=True,
    )[:3]
    criticized = sorted(
        [(asp, st) for asp, st in wilson_map.items() if st.negative > 0],
        key=lambda x: x[1].negative,
        reverse=True,
    )[:2]

    lines = [
        f"Tổng hợp trải nghiệm thực tế của **{name}** từ **{metrics['reviewCount']} đánh giá**:",
        f"- Điểm sao sau khi lọc ảo: **{metrics['trustWeightedRating']:.2f}/5** (độ tin cậy đánh giá **{metrics['trustScorePercent']}%**, có {metrics['suspiciousCount']} lượt nghi đánh giá ảo đã được tự động giảm ảnh hưởng).",
    ]
    if praised:
        praise_txt = ", ".join(
            f"{ASPECT_LABELS_VI.get(a, a)} ({st.positive} lượt khen)" for a, st in praised
        )
        lines.append(f"- Điểm khách khen nhiều nhất: {praise_txt}.")
    if criticized:
        crit_txt = ", ".join(
            f"{ASPECT_LABELS_VI.get(a, a)} ({st.negative} góp ý chưa hài lòng)"
            for a, st in criticized
        )
        lines.append(f"- Điểm cần lưu ý: {crit_txt}.")

    shield: Optional[SkuShieldDto] = metrics["skuShield"]
    if shield:
        icon = "Lưu ý chọn phân loại" if shield.status == "WARNING" else "Gợi ý chọn mua"
        lines.append(f"- {icon}: {shield.title} — {shield.message}")

    facts = {
        "intent": "PRODUCT_REVIEW_QA",
        "productName": name,
        "reviewCount": metrics["reviewCount"],
        "trustWeightedRating": metrics["trustWeightedRating"],
        "trustScoreDisplay": f"{metrics['trustScorePercent']}%",
        "suspiciousCount": metrics["suspiciousCount"],
        "praisedAspects": [
            {"aspect": ASPECT_LABELS_VI.get(a, a), "positive": st.positive}
            for a, st in praised
        ],
        "criticizedAspects": [
            {"aspect": ASPECT_LABELS_VI.get(a, a), "negative": st.negative}
            for a, st in criticized
        ],
        "skuShield": shield.model_dump() if shield else None,
        "sampleBuyerComments": snippets[:3],
    }
    return "\n".join(lines), citations, facts


def _summarize_variant_options(product: Dict[str, Any]) -> str:
    variants = product.get("variants") or []
    if not variants:
        return "Tiêu chuẩn"
    buckets: Dict[str, List[str]] = {}
    for v in variants:
        attrs = v.get("attributes") or {}
        for k, val in attrs.items():
            sval = str(val).strip()
            if sval:
                lst = buckets.setdefault(k, [])
                if sval not in lst:
                    lst.append(sval)
    if not buckets:
        return f"{len(variants)} phân loại"
    parts = []
    for vals in list(buckets.values())[:2]:
        if len(vals) <= 3:
            parts.append(", ".join(vals))
        else:
            parts.append(f"{len(vals)} tùy chọn ({vals[0]}…)")
    return " · ".join(parts)


def _format_aspect_cell(wilson_map: Dict[str, AspectCountInput], aspect: str) -> str:
    st = wilson_map.get(aspect)
    if not st or (st.positive + st.neutral + st.negative) == 0:
        return "Chưa nhiều phản hồi"
    if st.negative >= 2 and st.negative >= st.positive:
        return f"Cần lưu ý ({st.negative} góp ý, {st.positive} khen)"
    if st.positive >= 2 and st.negative == 0:
        return f"Khách khen nhiều ({st.positive} lượt)"
    if st.positive > st.negative:
        return f"Đa số khen ({st.positive} khen, {st.negative} góp ý)" if st.negative > 0 else f"Khách khen ({st.positive} lượt)"
    if st.negative > 0:
        if st.positive == 0:
            return f"Có {st.negative} góp ý nhỏ"
        return f"Trái chiều ({st.positive} khen, {st.negative} góp ý)"
    return "Ổn định"


def build_grounded_compare_markdown_table(
    category: ProductCategory,
    same_cat_raw: List[Dict[str, Any]],
    cards: List[RecommendedProductCardDto],
) -> str:
    """
    Builds a 100% deterministic, grounded Markdown comparison table (Shopee Migoo style)
    using live Atlas prices, variants, trust ratings, BamiBERT v3 aspect stats, and SKU Shield.
    """
    short_headers = []
    for idx, c in enumerate(cards, start=1):
        short_name = c.name if len(c.name) <= 30 else c.name[:29].rstrip() + "…"
        short_name = short_name.replace("|", "/")
        short_headers.append(f"[{short_name}](card:{idx})")

    lines = [
        "| Tiêu chí | " + " | ".join(short_headers) + " |",
        "| --- | " + " | ".join(["---"] * len(cards)) + " |",
    ]

    # Row 1: Price
    price_cells = [f"**{c.minPrice:,}**đ".replace(",", ".") for c in cards]
    lines.append("| Giá bán | " + " | ".join(price_cells) + " |")

    # Row 2: Shop
    shop_cells = [c.shopName.replace("|", "/") for c in cards]
    lines.append("| Gian hàng | " + " | ".join(shop_cells) + " |")

    # Row 3: Verified Rating & Trust
    rating_cells = [
        (
            f"{c.trustWeightedRating:.1f}/5 sao ({c.reviewCount} lượt · tin cậy {c.trustScorePercent}%)"
            if c.reviewCount > 0
            else "Chưa có đánh giá"
        )
        for c in cards
    ]
    lines.append("| Đánh giá thật | " + " | ".join(rating_cells) + " |")

    # Row 4: Variants / sizes / colors
    variant_cells = [
        _summarize_variant_options(p).replace("|", "/") for p in same_cat_raw
    ]
    lines.append("| Phân loại | " + " | ".join(variant_cells) + " |")

    # Rows 5..7: Key domain aspects from BamiBERT v3 (only include aspects that have data on >=1 product)
    metrics_list = [extract_review_metrics(p) for p in same_cat_raw]
    domain_aspects = [a for a in KEY_ASPECT_BY_CATEGORY.get(category, []) if a != "price"]
    added_aspect_rows = 0
    for asp in domain_aspects:
        has_any = any(
            asp in m["wilsonMap"]
            and (
                m["wilsonMap"][asp].positive
                + m["wilsonMap"][asp].neutral
                + m["wilsonMap"][asp].negative
            )
            > 0
            for m in metrics_list
        )
        if not has_any:
            continue
        label = FRIENDLY_ASPECT_NAMES.get(asp, asp).capitalize()
        cells = [_format_aspect_cell(m["wilsonMap"], asp) for m in metrics_list]
        lines.append(f"| {label} | " + " | ".join(cells) + " |")
        added_aspect_rows += 1
        if added_aspect_rows >= 3:
            break

    # Final Row: Smart SKU Shield takeaway
    shield_cells = [
        (c.skuShield.title.replace("|", "/") if c.skuShield else "Chưa ghi nhận cảnh báo")
        for c in cards
    ]
    lines.append("| Lưu ý chọn mua | " + " | ".join(shield_cells) + " |")

    return "\n".join(lines)


def build_in_chat_compare(
    products: List[Dict[str, Any]],
) -> Optional[
    Tuple[
        str,
        List[str],
        List[RecommendedProductCardDto],
        List[str],
        str,
        List[Dict[str, Any]],
        str,
        ProductCategory,
    ]
]:
    """Picks 2–3 same-category products and builds DAC-23 grounded compare verdict + Migoo-style table."""
    if len(products) < 2:
        return None
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for p in products:
        cat_key = str(p.get("category") or "FASHION").upper()
        grouped.setdefault(cat_key, []).append(p)

    primary_cat: Optional[str] = None
    same_cat: List[Dict[str, Any]] = []
    for cat_key, items in grouped.items():
        if len(items) >= 2:
            primary_cat = cat_key
            same_cat = items[:3]
            break
    if not primary_cat or len(same_cat) < 2:
        return None

    try:
        cat_enum = ProductCategory(primary_cat)
    except ValueError:
        cat_enum = ProductCategory.FASHION

    inputs: List[CompareProductInput] = []
    cards: List[RecommendedProductCardDto] = []
    citations: List[str] = []

    for p in same_cat:
        metrics = extract_review_metrics(p)
        card = build_recommended_product_card(p)
        cards.append(card)
        citations.append(f"product:{card.id}")
        inputs.append(
            CompareProductInput(
                id=card.id,
                name=card.name,
                shopName=card.shopName,
                category=cat_enum,
                minPrice=float(card.minPrice),
                totalStock=card.totalStock,
                reviewCount=metrics["reviewCount"],
                trustWeightedRating=metrics["trustWeightedRating"],
                rawAvgRating=metrics["rawAvgRating"],
                trustScorePercent=metrics["trustScorePercent"],
                wilsonAspectScores=metrics["wilsonMap"],
                skuShield=metrics["skuShield"],
            )
        )

    cmp_res = generate_compare_summary(
        CompareSummaryRequest(category=cat_enum, products=inputs)
    )
    md_table = build_grounded_compare_markdown_table(cat_enum, same_cat, cards)
    card_tokens = "\n\n".join(f"[[CARD:{idx}]]" for idx in range(1, len(cards) + 1))
    fallback_reply = (
        f"Dưới đây là bảng so sánh chi tiết **{len(cards)} sản phẩm** cùng ngành giúp bạn dễ chọn:\n\n"
        f"{card_tokens}\n\n"
        f"{md_table}\n\n"
        f"**Gợi ý chốt chọn:** {cmp_res.verdict}"
    )
    return (
        fallback_reply,
        cmp_res.highlights,
        cards,
        citations,
        cmp_res.modelUsed,
        same_cat,
        md_table,
        cat_enum,
    )


def build_follow_up_prompts(
    intent: str,
    cards: List[RecommendedProductCardDto],
    focused_product: Optional[Dict[str, Any]],
    shop_info: Optional[Dict[str, Any]],
) -> List[str]:
    prompts: List[str] = []

    if intent == "VISUAL_SEARCH_CHAT":
        if len(cards) >= 2 and cards[0].category == cards[1].category:
            prompts.append("So sánh 2 mẫu giống nhất này")
        if cards:
            prompts.append("Xem review thật của mẫu đầu")
        prompts.append("Lọc mẫu tương tự dưới 250k")
        return prompts[:3]

    if intent == "PRODUCT_COMPARE":
        if cards:
            prompts.append(f'Chính sách đổi trả của "{cards[0].name[:26]}"?')
            prompts.append("Xem review chi tiết mẫu nổi bật hơn")
        return prompts[:3]

    if intent == "PRODUCT_REVIEW_QA" and (focused_product or cards):
        prompts.append("Còn những phân loại nào và giá bao nhiêu?")
        prompts.append("So sánh với mẫu tương tự cùng ngành")
        prompts.append("Chính sách đổi trả của shop")
        return prompts[:3]

    if len(cards) >= 2 and cards[0].category == cards[1].category:
        prompts.append("So sánh 2 mẫu hàng đầu này giúp mình")
    if cards:
        prompts.append(f'Khách mua "{cards[0].name[:28]}" khen chê gì?')
    if shop_info:
        prompts.append(f"Chính sách đổi trả của {shop_info['name']}")
    elif cards:
        prompts.append("Ưu tiên mẫu dưới 250k đáng tin cậy nhất")
    else:
        prompts.extend(
            [
                "Gợi ý phối đồ đi chơi cuối tuần dưới 500k",
                "Routine skincare cho da dầu mụn",
                "So sánh 2 mẫu nổi bật trên sàn",
            ]
        )

    # Deduplicate preserving order
    out: List[str] = []
    for p in prompts:
        if p not in out:
            out.append(p)
    return out[:3]
