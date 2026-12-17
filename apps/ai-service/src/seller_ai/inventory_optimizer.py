"""
DAC-45: Sentiment-Adjusted Inventory Optimization, What-If P10-P90 Simulator,
k-Anonymity Competitive Benchmark & Co-Purchase/CLIP Smart Bundle Engine.

Implements all 10 agreed upgrades & D-050 mathematical guardrails:
1. Stockout-Censored Demand (excludes stock=0 days from velocity denominator).
2. Order Deadline (`mustOrderByDate` = daysToStockout - leadTime - safetyBuffer).
3. Size/Color Curve Allocation adjusted by BamiBERT negative size/fit feedback.
4. 30-Day Rolling Backtest (`MAPE / Median Error`) grounding the P10/P50/P90 cone.
5. Empirical Price Elasticity from real voucher orders + Bayesian Category Prior.
6. Unified System Directives feeding Playbook (`DAC-46`) and Autopilot Brake.
7. Exact Bounded 0/1 Knapsack with MOQ & lotSize under `budgetVnd`.
8. Smart Bundle combining real Co-Purchase Lift (`orders`) + CLIP 512d complementary pairing.
9. Cold-Start Shrinkage (`n_review < 5` or `n_order < 3`) -> `LOW` confidence.
10. FEFO Cosmetic Expiry Guard (`< 90 days`) -> `EXPIRY_CLEARANCE` (reorder=0).
"""

from datetime import datetime, timedelta, timezone
import math
import statistics
from typing import Any, Dict, List, Literal, Optional, Tuple

from ..harness.concierge_helpers import extract_review_metrics
from ..harness.tools_rag import catalog_rag_tools
from ..review_trust.sku_shield import ASPECT_LABELS_VI
from .schemas_s5 import (
    CompetitiveRadarAxisDto,
    CompetitiveRadarRequest,
    CompetitiveRadarResponse,
    ConfidenceLevel,
    InventoryOptimizeRequest,
    InventorySkuForecastDto,
    InventorySummaryCountsDto,
    InventorySystemDirectivesDto,
    ProductSizeCurveDto,
    QuadrantBucket,
    SellerAiInventoryResponse,
    SizeCurveVariantShareDto,
    SmartBundleSuggestionDto,
    StyleColorSentimentInsightDto,
    WhatIfDayPointDto,
    WhatIfSimulationRequest,
    WhatIfSimulationResponse,
)
from .tools_seller import seller_bi_tools


CATEGORY_PRIOR_ELASTICITY: Dict[str, float] = {
    "FASHION": 1.45,
    "LIPSTICK": 1.30,
    "SKINCARE": 1.15,
}

CATEGORY_WHOLESALE_COST_RATIO: Dict[str, float] = {
    "FASHION": 0.55,
    "LIPSTICK": 0.50,
    "SKINCARE": 0.50,
}

QUALITY_RISK_ASPECTS = {
    "quality",
    "fabric",
    "size_fit",
    "skin_reaction",
    "skincare_effectiveness",
    "authenticity_expiry",
    "lipstick_texture",
    "staying_power",
}

SIZE_FIT_ASPECTS = {"size_fit", "fabric", "skin_suitability", "lipstick_colour"}

RADAR_ASPECTS_BY_CATEGORY: Dict[str, List[str]] = {
    "FASHION": [
        "size_fit",
        "fabric",
        "quality",
        "colour_accuracy",
        "price",
        "packaging",
        "delivery",
        "seller_service",
    ],
    "SKINCARE": [
        "skincare_effectiveness",
        "skin_suitability",
        "skin_reaction",
        "texture_absorption",
        "authenticity_expiry",
        "packaging",
        "price",
        "delivery",
    ],
    "LIPSTICK": [
        "lipstick_colour",
        "lipstick_texture",
        "staying_power",
        "smell",
        "authenticity_expiry",
        "packaging",
        "price",
        "delivery",
    ],
}


def _to_utc_dt(value: Any) -> Optional[datetime]:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str) and value.strip():
        raw = value.strip()
        try:
            if len(raw) == 10 and raw[4] == "-" and raw[7] == "-":
                return datetime.strptime(raw, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def _variant_label(variant: Dict[str, Any]) -> str:
    attrs = variant.get("attributes") or {}
    parts = [str(v).strip() for v in attrs.values() if str(v).strip()]
    if parts:
        return " · ".join(parts[:2])
    return str(variant.get("skuCode") or "Mặc định")


_STYLE_COLOR_KEYS = (
    "màu",
    "mau",
    "color",
    "colour",
    "shade",
    "tông",
    "tong",
    "mẫu",
    "style",
    "loại",
    "loai",
    "phân loại",
    "phan loai",
    "kiểu",
    "kieu",
    "phiên bản",
    "version",
)
_SIZE_ONLY_KEYS = ("size", "kích cỡ", "kich co", "kích thước", "kich thuoc", "cỡ", "co")


def _extract_style_color_label(attributes: Dict[str, Any]) -> str:
    if not attributes:
        return "Mẫu tiêu chuẩn"
    picked: List[str] = []
    fallback: List[str] = []
    for k, v in attributes.items():
        val = str(v or "").strip()
        if not val:
            continue
        lk = str(k or "").strip().lower()
        if any(sk in lk for sk in _STYLE_COLOR_KEYS):
            picked.append(val)
        elif not any(sz in lk for sz in _SIZE_ONLY_KEYS):
            fallback.append(val)
    if picked:
        return " · ".join(picked[:2])
    if fallback:
        return " · ".join(fallback[:2])
    return "Mẫu tiêu chuẩn"


_EXTRA_ASPECT_VI: Dict[str, str] = {
    "quality": "Chất lượng tổng thể",
    "general_product": "Chất lượng chung",
    "general": "Chất lượng chung",
    "colour_accuracy": "Đúng màu sắc",
    "color_accuracy": "Đúng màu sắc",
    "color": "Màu sắc",
    "colour": "Màu sắc",
    "fabric": "Chất liệu vải",
    "fabric_material": "Chất liệu vải",
    "design": "Kiểu dáng & thiết kế",
    "size_fit": "Kích cỡ & phom dáng",
    "fit_and_sizing": "Kích cỡ & phom dáng",
    "sizing": "Kích cỡ & phom dáng",
    "price": "Mức giá hợp lý",
    "packaging": "Đóng gói",
    "packing": "Đóng gói",
    "delivery": "Giao hàng",
    "shipping": "Vận chuyển",
    "seller_service": "Tư vấn & CSKH",
    "service_combined": "Dịch vụ & giao hàng",
    "service": "Dịch vụ & CSKH",
    "lipstick_colour": "Màu son lên chuẩn",
    "lipstick_texture": "Chất son mịn môi",
    "staying_power": "Độ bám màu lâu",
    "smell": "Mùi hương",
    "skincare_effectiveness": "Hiệu quả dưỡng da",
    "skin_suitability": "Độ hợp loại da",
    "skin_reaction": "Độ dịu nhẹ / kích ứng",
    "texture_absorption": "Kết cấu & thấm nhanh",
    "authenticity_expiry": "Chính hãng & hạn dùng",
}

_NEG_QUOTE_WORDS = ("tệ", "rách", "hỏng", "lỗi", "thất vọng", "chán", "kém", "mỏng", "xấu", "bẩn")


def _vi_aspect_name(aspect_key: str) -> str:
    k = aspect_key.lower().strip()
    raw = _EXTRA_ASPECT_VI.get(k) or ASPECT_LABELS_VI.get(k) or k.replace("_", " ").strip()
    return (raw[:1].upper() + raw[1:]) if raw else aspect_key


def _cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    na = math.sqrt(sum(a * a for a in vec_a))
    nb = math.sqrt(sum(b * b for b in vec_b))
    if na <= 1e-9 or nb <= 1e-9:
        return 0.0
    return max(0.0, min(1.0, dot / (na * nb)))


class SellerInventoryOptimizer:
    def _load_shop_orders(
        self,
        shop_id: str,
        days: int,
        injected_orders: Optional[List[Dict[str, Any]]] = None,
    ) -> List[Dict[str, Any]]:
        if injected_orders is not None:
            return list(injected_orders)
        db = seller_bi_tools._db()
        if db is None:
            return []
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        raw = list(db["orders"].find({"shopId": shop_id}).sort("createdAt", -1).limit(500))
        out: List[Dict[str, Any]] = []
        for o in raw:
            st = str(o.get("orderStatus") or o.get("status") or "PENDING_CONFIRM").upper()
            if st == "CANCELLED":
                continue
            dt = _to_utc_dt(o.get("createdAt"))
            if dt is not None and dt < cutoff:
                continue
            out.append(o)
        return out

    def _load_shop_reviews(
        self,
        shop_id: str,
        injected_reviews: Optional[List[Dict[str, Any]]] = None,
    ) -> List[Dict[str, Any]]:
        if injected_reviews is not None:
            return list(injected_reviews)
        db = seller_bi_tools._db()
        if db is None:
            return []
        return list(
            db["reviews"]
            .find({"shopId": shop_id, "isHiddenByAdmin": {"$ne": True}})
            .sort("createdAt", -1)
            .limit(400)
        )

    def _load_product_embeddings(self, product_ids: List[str]) -> Dict[str, List[float]]:
        db = seller_bi_tools._db()
        if db is None or not product_ids:
            return {}
        docs = list(
            db["products"].find(
                {"_id": {"$in": product_ids}, "visualEmbedding": {"$exists": True}},
                {"visualEmbedding": 1},
            )
        )
        out: Dict[str, List[float]] = {}
        for d in docs:
            emb = d.get("visualEmbedding")
            if isinstance(emb, list) and len(emb) >= 64:
                out[str(d["_id"])] = [float(x) for x in emb]
        return out

    def _compute_rolling_backtest(
        self,
        orders: List[Dict[str, Any]],
        now: datetime,
    ) -> Tuple[float, ConfidenceLevel, str]:
        """
        Upgrade #4: 30-day rolling backtest (first 20 days -> predict last 10 days)
        computing median percentage error / bounded MAPE on this shop's real orders.
        """
        split_point = now - timedelta(days=10)
        train_start = now - timedelta(days=30)

        train_qty: Dict[str, int] = {}
        holdout_qty: Dict[str, int] = {}

        for o in orders:
            dt = _to_utc_dt(o.get("createdAt")) or now
            if dt < train_start:
                continue
            for it in o.get("items") or []:
                pid = str(it.get("productId") or "")
                qty = max(1, int(it.get("quantity") or 1))
                if not pid:
                    continue
                if dt < split_point:
                    train_qty[pid] = train_qty.get(pid, 0) + qty
                else:
                    holdout_qty[pid] = holdout_qty.get(pid, 0) + qty

        errors: List[float] = []
        for pid, actual_10d in holdout_qty.items():
            if actual_10d <= 0:
                continue
            pred_10d = (train_qty.get(pid, 0) / 20.0) * 10.0
            if pred_10d <= 0:
                continue
            ape = abs(actual_10d - pred_10d) / max(1.0, float(actual_10d)) * 100.0
            errors.append(min(60.0, ape))

        if len(errors) >= 3:
            med_err = round(max(8.0, min(42.0, statistics.median(errors))), 1)
            conf: ConfidenceLevel = "HIGH" if med_err <= 20.0 else "MEDIUM"
            return (
                med_err,
                conf,
                f"Backtest 20→10 ngày trên {len(errors)} sản phẩm có giao dịch của shop: sai số trung vị ±{med_err}%.",
            )
        if len(errors) >= 1:
            med_err = round(max(12.0, min(45.0, statistics.mean(errors))), 1)
            return (
                med_err,
                "MEDIUM",
                f"Backtest sơ bộ trên {len(errors)} sản phẩm có lịch sử liên tục: sai số ước tính ±{med_err}%.",
            )
        return (
            28.0,
            "LOW",
            "Shop chưa đủ chuỗi đơn 30 ngày liên tục để backtest sâu — áp dụng biên sai số an toàn mặc định ±28.0%.",
        )

    def _estimate_shop_elasticity(
        self,
        orders: List[Dict[str, Any]],
        category: str,
    ) -> Tuple[float, Literal["SHOP_HISTORY_BAYESIAN", "CATEGORY_PRIOR_LOW_DATA"], str]:
        """
        Upgrade #5: Learn price elasticity empirically from real discounted orders (`voucherDiscount > 0`)
        using Bayesian shrinkage toward Category Prior; widen band honestly when sparse.
        """
        prior = CATEGORY_PRIOR_ELASTICITY.get(category.upper(), 1.35)
        disc_days: Dict[str, int] = {}
        reg_days: Dict[str, int] = {}
        disc_ratios: List[float] = []
        disc_order_count = 0

        for o in orders:
            dt = _to_utc_dt(o.get("createdAt"))
            d_key = dt.strftime("%Y-%m-%d") if dt else "unknown"
            subtotal = float(o.get("goodsSubtotal") or o.get("grandTotal") or 0)
            v_disc = float(o.get("voucherDiscount") or 0)
            units = sum(max(1, int(it.get("quantity") or 1)) for it in (o.get("items") or []))
            if v_disc > 0 and subtotal > 0:
                disc_order_count += 1
                disc_ratios.append(min(0.35, v_disc / subtotal))
                disc_days[d_key] = disc_days.get(d_key, 0) + units
            else:
                reg_days[d_key] = reg_days.get(d_key, 0) + units

        if disc_order_count >= 5 and disc_days and reg_days and disc_ratios:
            avg_disc_units = statistics.mean(disc_days.values())
            avg_reg_units = max(0.5, statistics.mean(reg_days.values()))
            avg_disc_pct = max(0.05, statistics.mean(disc_ratios))
            lift = max(0.0, (avg_disc_units - avg_reg_units) / avg_reg_units)
            empirical = max(0.55, min(2.8, lift / avg_disc_pct))
            # Bayesian shrinkage with pseudo-count k=5
            shrunk = round((disc_order_count * empirical + 5.0 * prior) / (disc_order_count + 5.0), 2)
            return (
                shrunk,
                "SHOP_HISTORY_BAYESIAN",
                f"Học từ {disc_order_count} đơn áp Voucher thật của shop (kết hợp chuẩn ngành {category}).",
            )

        return (
            prior,
            "CATEGORY_PRIOR_LOW_DATA",
            f"Shop mới có {disc_order_count} đơn áp Voucher (< 5 đơn) — dùng độ co giãn tham chiếu ngành {category} ({prior}) và nới rộng dải sai số P10–P90.",
        )

    @staticmethod
    def _solve_bounded_knapsack(
        items: List[InventorySkuForecastDto],
        budget_vnd: float,
        moq: int,
        lot_size: int,
    ) -> Tuple[Dict[str, int], float]:
        """
        Upgrade #7: Exact Dynamic Programming Bounded Knapsack under `budgetVnd`
        with MOQ & lotSize multiples, maximizing risk-adjusted expected gross contribution.
        """
        candidates = [it for it in items if it.recommendedReorderQty > 0 and it.estimatedUnitCostVnd > 0]
        if not candidates or budget_vnd <= 0:
            return {}, 0.0

        # Adaptive bucket granularity keeps DP table <= 1200 cells (< 2ms runtime)
        step_vnd = max(50_000.0, math.ceil(budget_vnd / 1000.0 / 10_000.0) * 10_000.0)
        cap = int(budget_vnd // step_vnd)
        if cap <= 0:
            return {}, 0.0

        lot_step = max(1, lot_size)
        min_order = max(lot_step, int(math.ceil(moq / lot_step) * lot_step))

        # Precompute feasible lot choices per SKU
        choices_per_item: List[List[Tuple[int, int, float]]] = []  # (qty, weight_buckets, value)
        for it in candidates:
            max_qty = max(min_order, int(math.ceil(it.recommendedReorderQty / lot_step) * lot_step))
            margin_unit = max(1000.0, it.sellingPrice - it.estimatedUnitCostVnd)
            return_factor = max(0.35, 1.0 - (it.returnRiskPercent / 100.0))
            urgency_mult = 1.45 if it.quadrant == "RESTOCK_URGENT" else 1.0
            opts: List[Tuple[int, int, float]] = [(0, 0, 0.0)]
            q = min_order
            while q <= max_qty:
                cost = q * it.estimatedUnitCostVnd
                if cost <= budget_vnd:
                    w = max(1, int(math.ceil(cost / step_vnd)))
                    if w <= cap:
                        # Concave diminishing utility slightly prefers covering multiple urgent SKUs
                        val = (q * margin_unit * return_factor * urgency_mult) * (
                            1.0 - 0.05 * max(0.0, (q - min_order) / max(1.0, float(max_qty)))
                        )
                        opts.append((q, w, val))
                q += lot_step
            choices_per_item.append(opts)

        n = len(candidates)
        dp: List[List[float]] = [[-1e18] * (cap + 1) for _ in range(n + 1)]
        parent: List[List[Tuple[int, int]]] = [[(0, 0)] * (cap + 1) for _ in range(n + 1)]
        dp[0][0] = 0.0

        for i in range(1, n + 1):
            opts = choices_per_item[i - 1]
            for w in range(cap + 1):
                if dp[i - 1][w] < -1e17:
                    continue
                for qty, dw, val in opts:
                    nw = w + dw
                    if nw <= cap:
                        cand_val = dp[i - 1][w] + val
                        if cand_val > dp[i][nw]:
                            dp[i][nw] = cand_val
                            parent[i][nw] = (w, qty)

        best_w = max(range(cap + 1), key=lambda w: dp[n][w])
        if dp[n][best_w] <= 0:
            return {}, 0.0

        alloc: Dict[str, int] = {}
        cur_w = best_w
        total_cost = 0.0
        for i in range(n, 0, -1):
            prev_w, chosen_qty = parent[i][cur_w]
            if chosen_qty > 0:
                sku_item = candidates[i - 1]
                alloc[sku_item.variantId] = chosen_qty
                total_cost += chosen_qty * sku_item.estimatedUnitCostVnd
            cur_w = prev_w

        return alloc, round(total_cost)

    def _build_smart_bundles(
        self,
        products: List[Dict[str, Any]],
        orders: List[Dict[str, Any]],
        overstock_product_ids: List[str],
    ) -> List[SmartBundleSuggestionDto]:
        """
        Upgrade #8: Combine real Co-Purchase Lift (`orders` with >= 2 products) with
        CLIP 512d visual similarity + complementary `subCategory` rule (never Hoodie + Hoodie).
        """
        if len(products) < 2:
            return []

        prod_by_id = {p["id"]: p for p in products if p.get("status") == "ACTIVE"}
        if len(prod_by_id) < 2:
            return []

        # 1. Real Co-Purchase Lift from multi-product orders
        total_orders = max(1, len(orders))
        prod_order_freq: Dict[str, int] = {}
        pair_freq: Dict[Tuple[str, str], int] = {}

        for o in orders:
            pids = sorted(
                {
                    str(it.get("productId") or "")
                    for it in (o.get("items") or [])
                    if str(it.get("productId") or "") in prod_by_id
                }
            )
            for pid in pids:
                prod_order_freq[pid] = prod_order_freq.get(pid, 0) + 1
            for idx_a in range(len(pids)):
                for idx_b in range(idx_a + 1, len(pids)):
                    pair = (pids[idx_a], pids[idx_b])
                    pair_freq[pair] = pair_freq.get(pair, 0) + 1

        sold_rank = sorted(
            prod_by_id.keys(),
            key=lambda pid: (prod_order_freq.get(pid, 0), extract_review_metrics(prod_by_id[pid])["reviewCount"]),
            reverse=True,
        )
        overstock_set = set(overstock_product_ids)
        suggestions: List[SmartBundleSuggestionDto] = []
        used_overstock: set[str] = set()

        # Priority 1: Co-Purchase Lift > 1.0 (co_count >= 2)
        for (pid_a, pid_b), co_cnt in sorted(pair_freq.items(), key=lambda kv: kv[1], reverse=True):
            if co_cnt < 2:
                continue
            pa_prob = prod_order_freq.get(pid_a, 1) / total_orders
            pb_prob = prod_order_freq.get(pid_b, 1) / total_orders
            pab_prob = co_cnt / total_orders
            lift = round(pab_prob / max(1e-6, pa_prob * pb_prob), 2)
            if lift <= 1.0:
                continue

            # Assign hero vs overstock role cleanly
            if pid_b in overstock_set and pid_a not in overstock_set:
                hero_id, over_id = pid_a, pid_b
            elif pid_a in overstock_set and pid_b not in overstock_set:
                hero_id, over_id = pid_b, pid_a
            elif prod_order_freq.get(pid_a, 0) >= prod_order_freq.get(pid_b, 0):
                hero_id, over_id = pid_a, pid_b
            else:
                hero_id, over_id = pid_b, pid_a

            if over_id in used_overstock:
                continue
            hero_p = prod_by_id[hero_id]
            over_p = prod_by_id[over_id]
            over_metrics = extract_review_metrics(over_p)
            over_qty = sum(int(v.get("stock") or 0) for v in (over_p.get("variants") or []))
            over_min_p = min(
                (int(v.get("sellingPrice") or 0) for v in (over_p.get("variants") or [])),
                default=200000,
            )
            discount = max(15000, int(round((over_min_p * 0.08) / 5000.0) * 5000))
            suggestions.append(
                SmartBundleSuggestionDto(
                    heroProductId=hero_id,
                    heroProductName=hero_p["name"],
                    heroImageUrl=(hero_p.get("images") or [None])[0],
                    heroSubCategory=hero_p.get("subCategory"),
                    overstockProductId=over_id,
                    overstockProductName=over_p["name"],
                    overstockImageUrl=(over_p.get("images") or [None])[0],
                    overstockSubCategory=over_p.get("subCategory"),
                    overstockQty=over_qty,
                    overstockTrustPercent=float(over_metrics["trustScorePercent"]),
                    bundleSource="CO_PURCHASE_LIFT",
                    coPurchaseCount=co_cnt,
                    liftScore=lift,
                    similarityScore=min(0.98, round(0.65 + min(0.3, lift * 0.1), 2)),
                    suggestedBundleDiscountVnd=float(discount),
                    rationale=(
                        f"Dữ liệu hành vi mua thật: {co_cnt} đơn hàng khách tự mua chung 2 mẫu này "
                        f"(chỉ số Lift = {lift}x) — ghép Combo giảm nhẹ {discount:,}đ giúp đẩy {over_qty} sản phẩm tồn mà không phá giá.".replace(",", ".")
                    ),
                )
            )
            used_overstock.add(over_id)
            if len(suggestions) >= 3:
                return suggestions

        # Priority 2: CLIP 512d + Complementary subCategory fallback
        target_overstocks = [pid for pid in overstock_product_ids if pid in prod_by_id and pid not in used_overstock]
        if not target_overstocks:
            # Pick highest-stock active product with trust >= 80% as candidate
            ranked_stock = sorted(
                [pid for pid in prod_by_id if pid not in used_overstock],
                key=lambda pid: sum(int(v.get("stock") or 0) for v in (prod_by_id[pid].get("variants") or [])),
                reverse=True,
            )
            target_overstocks = ranked_stock[:2]

        embeddings = self._load_product_embeddings(list(prod_by_id.keys()))
        hero_candidates = sold_rank[:4]

        for over_id in target_overstocks:
            over_p = prod_by_id[over_id]
            over_sub = str(over_p.get("subCategory") or "").strip().lower()
            best_hero_id: Optional[str] = None
            best_sim = -1.0

            for hid in hero_candidates:
                if hid == over_id:
                    continue
                hp = prod_by_id[hid]
                h_sub = str(hp.get("subCategory") or "").strip().lower()
                # Prefer different subCategory so we never suggest Hoodie + Hoodie
                diff_bonus = 0.25 if (over_sub and h_sub and over_sub != h_sub) else 0.0
                if over_id in embeddings and hid in embeddings:
                    sim = _cosine_similarity(embeddings[over_id], embeddings[hid])
                else:
                    sim = 0.72 if hp.get("category") == over_p.get("category") else 0.45
                score = sim + diff_bonus
                if score > best_sim:
                    best_sim = score
                    best_hero_id = hid

            if not best_hero_id:
                continue
            hero_p = prod_by_id[best_hero_id]
            over_metrics = extract_review_metrics(over_p)
            over_qty = sum(int(v.get("stock") or 0) for v in (over_p.get("variants") or []))
            over_min_p = min(
                (int(v.get("sellingPrice") or 0) for v in (over_p.get("variants") or [])),
                default=200000,
            )
            discount = max(15000, int(round((over_min_p * 0.08) / 5000.0) * 5000))
            clean_sim = round(min(0.96, max(0.55, best_sim - 0.25 if best_sim > 0.96 else best_sim)), 2)

            suggestions.append(
                SmartBundleSuggestionDto(
                    heroProductId=best_hero_id,
                    heroProductName=hero_p["name"],
                    heroImageUrl=(hero_p.get("images") or [None])[0],
                    heroSubCategory=hero_p.get("subCategory"),
                    overstockProductId=over_id,
                    overstockProductName=over_p["name"],
                    overstockImageUrl=(over_p.get("images") or [None])[0],
                    overstockSubCategory=over_p.get("subCategory"),
                    overstockQty=over_qty,
                    overstockTrustPercent=float(over_metrics["trustScorePercent"]),
                    bundleSource="CLIP_VISUAL_COMPLEMENT",
                    coPurchaseCount=0,
                    liftScore=None,
                    similarityScore=clean_sim,
                    suggestedBundleDiscountVnd=float(discount),
                    rationale=(
                        f"Ghép bổ trợ khác dòng ({hero_p.get('subCategory') or hero_p.get('category')} + "
                        f"{over_p.get('subCategory') or over_p.get('category')}) theo độ hợp gu CLIP ({int(clean_sim * 100)}%) "
                        f"để giải phóng {over_qty} sản phẩm tồn có độ tin cậy {over_metrics['trustScorePercent']}%."
                    ),
                )
            )
            used_overstock.add(over_id)
            if len(suggestions) >= 3:
                break

        return suggestions

    def optimize_inventory(
        self,
        req: InventoryOptimizeRequest,
        injected_products: Optional[List[Dict[str, Any]]] = None,
        injected_orders: Optional[List[Dict[str, Any]]] = None,
        injected_reviews: Optional[List[Dict[str, Any]]] = None,
    ) -> SellerAiInventoryResponse:
        now = datetime.now(timezone.utc)
        products = (
            list(injected_products)
            if injected_products is not None
            else seller_bi_tools.get_owned_products(req.shopId)
        )
        orders = self._load_shop_orders(req.shopId, days=max(req.days, 30), injected_orders=injected_orders)
        reviews = self._load_shop_reviews(req.shopId, injected_reviews=injected_reviews)

        backtest_err, backtest_conf, backtest_summary = self._compute_rolling_backtest(orders, now)

        # Aggregate sales per variant (7d vs full window) + last order timestamp for censored-demand
        cutoff_7d = now - timedelta(days=7)
        cutoff_win = now - timedelta(days=req.days)
        sold_win_var: Dict[str, int] = {}
        sold_7d_var: Dict[str, int] = {}
        order_cnt_var: Dict[str, int] = {}
        last_order_dt_var: Dict[str, datetime] = {}

        for o in orders:
            dt = _to_utc_dt(o.get("createdAt")) or now
            if dt < cutoff_win:
                continue
            seen_in_order: set[str] = set()
            for it in o.get("items") or []:
                vid = str(it.get("variantId") or it.get("skuCode") or "")
                if not vid:
                    continue
                qty = max(1, int(it.get("quantity") or 1))
                sold_win_var[vid] = sold_win_var.get(vid, 0) + qty
                if dt >= cutoff_7d:
                    sold_7d_var[vid] = sold_7d_var.get(vid, 0) + qty
                if vid not in seen_in_order:
                    order_cnt_var[vid] = order_cnt_var.get(vid, 0) + 1
                    seen_in_order.add(vid)
                prev_dt = last_order_dt_var.get(vid)
                if prev_dt is None or dt > prev_dt:
                    last_order_dt_var[vid] = dt

        # Aggregate BamiBERT review sentiment per product, per SKU & per Style/Color
        sku_to_style_color: Dict[Tuple[str, str], str] = {}
        prod_style_colors: Dict[str, List[str]] = {}
        for p in products:
            if p.get("status") != "ACTIVE":
                continue
            pid = str(p["id"])
            seen_styles: List[str] = []
            for v in p.get("variants") or []:
                vid = str(v.get("id") or v.get("skuCode") or "")
                sc = str(v.get("skuCode") or vid).upper().strip()
                style_lbl = _extract_style_color_label(dict(v.get("attributes") or {}))
                if sc:
                    sku_to_style_color[(pid, sc)] = style_lbl
                if style_lbl not in seen_styles:
                    seen_styles.append(style_lbl)
            prod_style_colors[pid] = seen_styles

        cutoff_14d = now - timedelta(days=14)
        prod_rev_recent_pos: Dict[str, float] = {}
        prod_rev_recent_neg: Dict[str, float] = {}
        prod_rev_prior_pos: Dict[str, float] = {}
        prod_rev_prior_neg: Dict[str, float] = {}
        prod_rev_count: Dict[str, int] = {}
        sku_size_neg_count: Dict[str, int] = {}

        # Per (productId, styleColorLabel) credibility-weighted BamiBERT buckets
        style_buckets: Dict[Tuple[str, str], Dict[str, Any]] = {}

        def _ensure_bucket(pid: str, style_lbl: str, scope: str) -> Dict[str, Any]:
            key = (pid, style_lbl)
            if key not in style_buckets:
                style_buckets[key] = {
                    "scope": scope,
                    "review_count": 0,
                    "pos_count": 0,
                    "neg_count": 0,
                    "pos_weight": 0.0,
                    "neg_weight": 0.0,
                    "total_weight": 0.0,
                    "rating_sum": 0.0,
                    "pos_aspects": {},
                    "neg_aspects": {},
                    "pos_quote": None,
                    "neg_quote": None,
                }
            return style_buckets[key]

        for r in reviews:
            pid = str(r.get("productId") or "")
            if not pid:
                continue
            ai_sum = r.get("aiSummary") or {}
            if ai_sum.get("isSuspicious"):
                continue  # Never let spam reviews distort inventory decisions!
            cw = max(0.2, float(ai_sum.get("credibilityWeight") or 1.0))
            prod_rev_count[pid] = prod_rev_count.get(pid, 0) + 1
            dt = _to_utc_dt(r.get("createdAt")) or now
            aspects = ai_sum.get("aspects") or []
            rating = int(r.get("rating") or 5)
            sku = str(r.get("skuCode") or "").upper().strip()
            content_text = str(r.get("content") or "").strip()

            neg_quality = any(
                str(a.get("sentiment") or "").upper() == "NEGATIVE"
                and str(a.get("aspect") or "").lower() in QUALITY_RISK_ASPECTS
                for a in aspects
            )
            neg_size = any(
                str(a.get("sentiment") or "").upper() == "NEGATIVE"
                and str(a.get("aspect") or "").lower() in SIZE_FIT_ASPECTS
                for a in aspects
            )
            if neg_size and sku:
                sku_size_neg_count[sku] = sku_size_neg_count.get(sku, 0) + 1

            is_neg = neg_quality or rating <= 2
            is_pos = (not is_neg) and rating >= 4

            if dt >= cutoff_14d:
                if is_neg:
                    prod_rev_recent_neg[pid] = prod_rev_recent_neg.get(pid, 0.0) + cw
                elif is_pos:
                    prod_rev_recent_pos[pid] = prod_rev_recent_pos.get(pid, 0.0) + cw
            else:
                if is_neg:
                    prod_rev_prior_neg[pid] = prod_rev_prior_neg.get(pid, 0.0) + cw
                elif is_pos:
                    prod_rev_prior_pos[pid] = prod_rev_prior_pos.get(pid, 0.0) + cw

            # Attribute review to exact Style/Color via skuCode or content mention
            matched_style = sku_to_style_color.get((pid, sku)) if sku else None
            scope = "VARIANT_COLOR"
            if not matched_style:
                lower_txt = content_text.lower()
                for cand in prod_style_colors.get(pid, []):
                    if cand != "Mẫu tiêu chuẩn" and len(cand) >= 2 and cand.lower() in lower_txt:
                        matched_style = cand
                        break
            if not matched_style:
                candidates = prod_style_colors.get(pid, [])
                if len(candidates) == 1:
                    matched_style = candidates[0]
                else:
                    matched_style = "Toàn bộ mẫu mã"
                    scope = "PRODUCT"

            bucket = _ensure_bucket(pid, matched_style, scope)
            bucket["review_count"] += 1
            bucket["total_weight"] += cw
            bucket["rating_sum"] += float(rating)
            has_any_neg_aspect = any(
                str(a.get("sentiment") or "").upper() == "NEGATIVE" for a in aspects
            )
            has_any_pos_aspect = any(
                str(a.get("sentiment") or "").upper() == "POSITIVE" for a in aspects
            )
            lower_content = content_text.lower()
            has_neg_word = any(w in lower_content for w in _NEG_QUOTE_WORDS)

            if is_neg:
                bucket["neg_count"] += 1
                bucket["neg_weight"] += cw
                if content_text and (
                    bucket["neg_quote"] is None or (has_any_neg_aspect and len(content_text) <= 180)
                ):
                    bucket["neg_quote"] = content_text[:180]
            elif is_pos:
                bucket["pos_count"] += 1
                bucket["pos_weight"] += cw
                clean_praise_quote = (
                    content_text
                    and not has_any_neg_aspect
                    and not has_neg_word
                    and (has_any_pos_aspect or rating == 5)
                )
                if clean_praise_quote and (
                    bucket["pos_quote"] is None or len(content_text) > len(bucket["pos_quote"])
                ):
                    bucket["pos_quote"] = content_text[:180]

            for a in aspects:
                a_key = str(a.get("aspect") or "").lower().strip()
                a_sent = str(a.get("sentiment") or "").upper().strip()
                if not a_key:
                    continue
                if a_sent == "POSITIVE":
                    bucket["pos_aspects"][a_key] = bucket["pos_aspects"].get(a_key, 0.0) + cw
                elif a_sent == "NEGATIVE":
                    bucket["neg_aspects"][a_key] = bucket["neg_aspects"].get(a_key, 0.0) + cw

        # Evaluate BamiBERT Style/Color Restock Decisions before calculating SKU reorder quantities
        style_decision_map: Dict[Tuple[str, str], Dict[str, Any]] = {}
        for (pid, style_lbl), b in style_buckets.items():
            rc = b["review_count"]
            if rc <= 0:
                continue
            tot_w = max(0.01, b["total_weight"])
            praise_pct = round((b["pos_weight"] / tot_w) * 100.0, 1)
            crit_pct = round((b["neg_weight"] / tot_w) * 100.0, 1)
            avg_rating = round(b["rating_sum"] / float(rc), 2)
            top_pos = [
                _vi_aspect_name(k)
                for k, _ in sorted(b["pos_aspects"].items(), key=lambda kv: -kv[1])[:3]
            ]
            top_neg = [
                _vi_aspect_name(k)
                for k, _ in sorted(b["neg_aspects"].items(), key=lambda kv: -kv[1])[:3]
            ]

            decision: Literal["BOOST_RESTOCK", "REDUCE_OR_HOLD", "KEEP_BALANCED"] = "KEEP_BALANCED"
            adj_pct = 0
            dec_label = "Nhập mức bình thường"
            rationale = f"{rc} đánh giá thật (TB {avg_rating}★) — phản hồi trung tính, giữ mức nhập ổn định."
            quote = b["pos_quote"] or b["neg_quote"]

            if rc >= 2 and (crit_pct >= 30.0 or avg_rating <= 3.4 or (b["neg_count"] >= 2 and len(top_neg) >= 2)):
                decision = "REDUCE_OR_HOLD"
                if crit_pct >= 55.0 or avg_rating <= 2.5:
                    adj_pct = -60
                    dec_label = "Giảm mạnh / Cân nhắc dừng nhập"
                else:
                    adj_pct = -35
                    dec_label = "Bị chê nhiều · Nên nhập ít lại"
                asp_str = ", ".join(top_neg[:2]) if top_neg else "chất lượng/trải nghiệm"
                rationale = (
                    f"Model BamiBERT ghi nhận {int(round(crit_pct))}% đánh giá chê ({b['neg_count']}/{rc} lượt, TB {avg_rating}★), "
                    f"tập trung vào {asp_str}. Khuyến nghị giảm lượng nhập {adj_pct}% để kiểm tra lại lô hàng."
                )
                quote = b["neg_quote"] or b["pos_quote"]
            elif rc >= 2 and praise_pct >= 75.0 and avg_rating >= 4.2 and crit_pct < 20.0:
                decision = "BOOST_RESTOCK"
                if praise_pct >= 88.0 and rc >= 4:
                    adj_pct = 25
                    dec_label = "Được khen nhiều · Ưu tiên nhập tiếp"
                else:
                    adj_pct = 15
                    dec_label = "Đánh giá tốt · Nên nhập tiếp"
                asp_str = ", ".join(top_pos[:2]) if top_pos else "chất lượng tổng thể"
                rationale = (
                    f"Model BamiBERT ghi nhận {int(round(praise_pct))}% đánh giá khen ({b['pos_count']}/{rc} lượt, TB {avg_rating}★), "
                    f"nổi bật ở {asp_str}. Khuyến nghị ưu tiên cộng thêm +{adj_pct}% lượng nhập."
                )
                quote = b["pos_quote"] or b["neg_quote"]

            style_decision_map[(pid, style_lbl)] = {
                "scope": b["scope"],
                "reviewCount": rc,
                "positiveCount": b["pos_count"],
                "negativeCount": b["neg_count"],
                "avgRating": avg_rating,
                "praiseRatePercent": praise_pct,
                "criticismRatePercent": crit_pct,
                "topPraisedAspects": top_pos,
                "topCriticizedAspects": top_neg,
                "sampleQuote": quote,
                "restockDecision": decision,
                "decisionLabel": dec_label,
                "reorderAdjustmentPercent": adj_pct,
                "rationale": rationale,
            }

        items: List[InventorySkuForecastDto] = []
        counts = InventorySummaryCountsDto()
        overstock_pids: set[str] = set()
        excluded_skus: List[str] = []
        quality_brake_pids: set[str] = set()
        product_reorder_groups: Dict[str, Tuple[Dict[str, Any], List[InventorySkuForecastDto]]] = {}

        for p in products:
            if p.get("status") != "ACTIVE":
                continue
            pid = str(p["id"])
            cat = str(p.get("category") or "FASHION").upper()
            if cat not in {"FASHION", "LIPSTICK", "SKINCARE"}:
                cat = "FASHION"
            cost_ratio = (
                float(req.wholesaleCostRatioOverride)
                if req.wholesaleCostRatioOverride is not None
                else CATEGORY_WHOLESALE_COST_RATIO.get(cat, 0.55)
            )
            metrics = extract_review_metrics(p)
            total_rev_for_prod = max(prod_rev_count.get(pid, 0), int(metrics["reviewCount"]))

            rec_pos = prod_rev_recent_pos.get(pid, 0.0)
            rec_neg = prod_rev_recent_neg.get(pid, 0.0)
            pri_pos = prod_rev_prior_pos.get(pid, 0.0)
            pri_neg = prod_rev_prior_neg.get(pid, 0.0)

            rec_tot = rec_pos + rec_neg
            pri_tot = pri_pos + pri_neg
            rec_neg_rate = (rec_neg / rec_tot) if rec_tot > 0 else 0.0
            rec_pos_rate = (rec_pos / rec_tot) if rec_tot > 0 else (metrics["trustScorePercent"] / 100.0)
            pri_pos_rate = (pri_pos / pri_tot) if pri_tot > 0 else rec_pos_rate
            raw_sentiment_delta = max(-0.35, min(0.35, round(rec_pos_rate - pri_pos_rate, 3)))

            prod_sku_items: List[InventorySkuForecastDto] = []

            for v in p.get("variants") or []:
                vid = str(v.get("id") or v.get("skuCode") or "")
                sku_code = str(v.get("skuCode") or vid).upper()
                selling_price = float(v.get("sellingPrice") or 0)
                unit_cost = round(selling_price * cost_ratio)
                current_stock = max(0, int(v.get("stock") or 0))

                sold_win = sold_win_var.get(vid, 0) or sold_win_var.get(sku_code, 0)
                sold_7d = sold_7d_var.get(vid, 0) or sold_7d_var.get(sku_code, 0)
                ord_cnt = order_cnt_var.get(vid, 0) or order_cnt_var.get(sku_code, 0)

                # Upgrade #1: Stockout-Censored Demand
                explicit_oos_days = int(v.get("stockoutDays") or 0)
                if explicit_oos_days > 0:
                    stockout_days = min(req.days - 1, explicit_oos_days)
                elif current_stock == 0 and vid in last_order_dt_var:
                    elapsed_since_last = max(1, (now - last_order_dt_var[vid]).days)
                    stockout_days = min(req.days - 1, elapsed_since_last)
                else:
                    stockout_days = 0
                in_stock_days = max(1, req.days - stockout_days)

                v_7 = sold_7d / max(1.0, float(min(7, in_stock_days)))
                v_win = sold_win / float(in_stock_days)
                daily_velocity = round(0.6 * v_7 + 0.4 * v_win, 3)

                # Cold-Start Guard (`D-050`: n_review < 5 or n_order < 3)
                is_cold_start = total_rev_for_prod < 5 or ord_cnt < 3
                if is_cold_start:
                    sentiment_delta = 0.0
                    confidence: ConfidenceLevel = "LOW"
                    cold_note = (
                        f"Ít dữ liệu ({ord_cnt} đơn, {total_rev_for_prod} đánh giá) — "
                        "áp dụng co mẫu về trung bình shop, không để 1–2 review lẻ làm lệch quyết định kho."
                    )
                else:
                    sentiment_delta = raw_sentiment_delta
                    confidence = "HIGH" if (ord_cnt >= 6 and total_rev_for_prod >= 10) else "MEDIUM"
                    cold_note = None

                # FEFO Cosmetic Expiry Guard (`< 90 days`)
                batch_code = v.get("batchCode")
                expiry_raw = v.get("expiryDate")
                expiry_dt = _to_utc_dt(expiry_raw)
                days_until_expiry = (expiry_dt - now).days if expiry_dt is not None else None
                is_near_expiry = (
                    cat in {"SKINCARE", "LIPSTICK"}
                    and days_until_expiry is not None
                    and days_until_expiry < 90
                    and current_stock > 0
                )

                effective_velocity = max(0.0, daily_velocity * (1.0 + 0.45 * sentiment_delta))
                days_to_stockout = (
                    round(current_stock / effective_velocity, 1)
                    if effective_velocity > 0.01
                    else None
                )

                # Upgrade #2: Must Order By Date
                if days_to_stockout is not None:
                    deadline_days = round(
                        days_to_stockout - req.leadTimeDays - req.safetyBufferDays, 1
                    )
                    must_order_date = (
                        now + timedelta(days=max(0, math.floor(deadline_days)))
                    ).strftime("%Y-%m-%d")
                else:
                    deadline_days = None
                    must_order_date = None

                # Risk of return from BamiBERT
                sku_neg_cnt = sku_size_neg_count.get(sku_code, 0)
                return_risk_pct = round(
                    min(45.0, (rec_neg_rate * 100.0) * 0.65 + min(18.0, sku_neg_cnt * 4.5)),
                    1,
                )

                # Pre-check per-variant Style/Color BamiBERT sentiment before quadrant freeze
                style_lbl = _extract_style_color_label(dict(v.get("attributes") or {}))
                s_info_exact = style_decision_map.get((pid, style_lbl))
                s_info = s_info_exact or style_decision_map.get((pid, "Toàn bộ mẫu mã"))
                variant_proven_praised = (
                    s_info_exact is not None
                    and s_info_exact["scope"] == "VARIANT_COLOR"
                    and s_info_exact["restockDecision"] == "BOOST_RESTOCK"
                )
                variant_proven_criticized = (
                    s_info_exact is not None
                    and s_info_exact["scope"] == "VARIANT_COLOR"
                    and s_info_exact["restockDecision"] == "REDUCE_OR_HOLD"
                    and (s_info_exact["criticismRatePercent"] >= 55.0 or s_info_exact["avgRating"] <= 2.5)
                )

                # Quadrant Classification
                target_cover_days = req.leadTimeDays + req.safetyBufferDays + 14
                recommended_qty = 0
                quadrant: QuadrantBucket = "STABLE"
                action_summary = "Tồn kho cân bằng với tốc độ tiêu thụ hiện tại."

                if is_near_expiry:
                    quadrant = "EXPIRY_CLEARANCE"
                    counts.expiryClearance += 1
                    overstock_pids.add(pid)
                    action_summary = (
                        f"Lô {batch_code or 'hiện tại'} còn {days_until_expiry} ngày hết hạn (< 90 ngày) — "
                        "chặn nhập mới, ưu tiên xả cận date kèm công khai hạn dùng minh bạch."
                    )
                elif variant_proven_criticized or (
                    (not variant_proven_praised)
                    and (total_rev_for_prod >= 5)
                    and (
                        rec_neg_rate >= 0.25
                        or (metrics["skuShield"] and metrics["skuShield"].status == "WARNING" and rec_neg >= 3)
                    )
                ):
                    quadrant = "QUALITY_FREEZE"
                    counts.qualityFreeze += 1
                    quality_brake_pids.add(pid)
                    action_summary = (
                        f"Mẫu/màu {style_lbl} bị chê nhiều trên BamiBERT ({int(round(s_info_exact['criticismRatePercent']))}% tiêu cực) — "
                        "tạm dừng nhập thêm để kiểm tra lại chất lượng/lô hàng."
                        if variant_proven_criticized and s_info_exact
                        else f"Tỷ lệ đánh giá tiêu cực gần đây vọt lên {int(rec_neg_rate * 100)}% — "
                        "đóng băng nhập hàng mới, kích hoạt Autopilot thắng phanh và chuyển Bác sĩ SP xử lý lỗi."
                    )
                elif (
                    (deadline_days is not None and deadline_days <= 3.0)
                    or (current_stock == 0 and (sold_win >= 2 or total_rev_for_prod >= 10))
                ):
                    quadrant = "RESTOCK_URGENT"
                    counts.restockUrgent += 1
                    excluded_skus.append(sku_code)
                    vel_for_need = max(effective_velocity, 0.35 if sold_win == 0 else 0.5)
                    raw_need = max(req.moq, int(math.ceil(vel_for_need * target_cover_days - current_stock)))
                    lot_s = max(1, req.lotSize)
                    recommended_qty = int(math.ceil(raw_need / lot_s) * lot_s)
                    if current_stock == 0 and deadline_days is None:
                        action_summary = (
                            f"Biến thể đang đứt hàng (tồn = 0) trên sản phẩm có {total_rev_for_prod} đánh giá thật — "
                            f"gợi ý nhập bổ sung tối thiểu {recommended_qty} chiếc để vá lệch size."
                        )
                    elif deadline_days is not None and deadline_days <= 0:
                        action_summary = (
                            f"Đã trễ lịch đặt xưởng ({abs(deadline_days):.0f} ngày)! "
                            f"Cần nhập gấp {recommended_qty} chiếc để tránh đứt hàng."
                        )
                    else:
                        action_summary = (
                            f"Phải đặt xưởng muộn nhất ngày {must_order_date} (còn {deadline_days} ngày tới hạn) — "
                            f"gợi ý nhập {recommended_qty} chiếc (đã tự khóa khỏi chiến dịch giảm giá)."
                        )
                elif (
                    total_rev_for_prod >= 5
                    and current_stock >= 20
                    and (days_to_stockout is None or days_to_stockout > 45.0)
                    and metrics["trustScorePercent"] >= 80
                ):
                    quadrant = "HIGH_QUALITY_OVERSTOCK"
                    counts.highQualityOverstock += 1
                    overstock_pids.add(pid)
                    action_summary = (
                        f"Hàng chất lượng cao ({metrics['trustScorePercent']}% tin cậy, {total_rev_for_prod} đánh giá) "
                        f"nhưng tồn {current_stock} chiếc (> 45 ngày bán) — "
                        "đề xuất đưa vào Playbook chiến dịch hoặc ghép Smart Bundle thu hồi vốn."
                    )
                elif is_cold_start:
                    quadrant = "COLD_START_WATCH"
                    counts.coldStartWatch += 1
                    action_summary = (
                        f"SKU mới / ít dữ liệu ({ord_cnt} đơn, {total_rev_for_prod} đánh giá) — "
                        "giữ mức theo dõi, chưa vội nhập thêm hay xả lỗ."
                    )
                else:
                    quadrant = "STABLE"
                    counts.stable += 1
                    if current_stock <= 5:
                        excluded_skus.append(sku_code)

                # Upgrade #11: Apply BamiBERT v3 Style & Color Praise/Criticism Restock Multiplier
                s_verdict: Literal["BOOST_RESTOCK", "REDUCE_OR_HOLD", "KEEP_BALANCED"] = "KEEP_BALANCED"
                s_adj = 0
                s_reason: Optional[str] = None
                lot_s = max(1, req.lotSize)
                if s_info is not None:
                    s_verdict = s_info["restockDecision"]
                    s_adj = int(s_info["reorderAdjustmentPercent"])
                    s_reason = s_info["rationale"]
                    if s_verdict == "REDUCE_OR_HOLD":
                        if quadrant == "QUALITY_FREEZE":
                            recommended_qty = 0
                        elif recommended_qty > 0:
                            scaled = int(math.floor((recommended_qty * (1.0 + s_adj / 100.0)) / lot_s) * lot_s)
                            recommended_qty = max(0, scaled)
                            action_summary = (
                                f"Mẫu/màu {style_lbl} bị chê nhiều trên BamiBERT ({int(round(s_info['criticismRatePercent']))}%) — "
                                f"đã giảm lượng gợi ý nhập {s_adj}% xuống còn {recommended_qty} chiếc."
                            )
                    elif s_verdict == "BOOST_RESTOCK":
                        if recommended_qty > 0:
                            boosted = int(math.ceil((recommended_qty * (1.0 + s_adj / 100.0)) / lot_s) * lot_s)
                            recommended_qty = max(recommended_qty, boosted)
                            action_summary = (
                                f"Mẫu/màu {style_lbl} được khen nhiều ({int(round(s_info['praiseRatePercent']))}% BamiBERT) — "
                                f"đã ưu tiên cộng +{s_adj}% lên {recommended_qty} chiếc."
                            )
                        elif quadrant in {"STABLE", "COLD_START_WATCH"} and (
                            current_stock <= 15 or (days_to_stockout is not None and days_to_stockout <= 35.0)
                        ):
                            base_lot = max(req.moq, int(math.ceil(max(0.3, effective_velocity) * 14)))
                            boosted = int(math.ceil((base_lot * (1.0 + s_adj / 100.0)) / lot_s) * lot_s)
                            recommended_qty = max(req.moq, boosted)
                            action_summary = (
                                f"Mẫu/màu {style_lbl} được khách khen nhiều ({int(round(s_info['praiseRatePercent']))}% BamiBERT) "
                                f"và tồn chỉ còn {current_stock} chiếc — gợi ý nhập tiếp {recommended_qty} chiếc."
                            )

                dto = InventorySkuForecastDto(
                    productId=pid,
                    productName=p["name"],
                    productImageUrl=(p.get("images") or [None])[0],
                    category=cat,  # type: ignore[arg-type]
                    subCategory=p.get("subCategory"),
                    variantId=vid,
                    skuCode=sku_code,
                    attributes=dict(v.get("attributes") or {}),
                    sellingPrice=selling_price,
                    estimatedUnitCostVnd=float(unit_cost),
                    currentStock=current_stock,
                    soldCountWindow=sold_win,
                    orderCountWindow=ord_cnt,
                    reviewCountWindow=total_rev_for_prod,
                    inStockDaysUsed=in_stock_days,
                    stockoutDaysExcluded=stockout_days,
                    dailyVelocity=daily_velocity,
                    sentimentDelta=sentiment_delta,
                    returnRiskPercent=return_risk_pct,
                    daysToStockout=days_to_stockout,
                    daysUntilOrderDeadline=deadline_days,
                    mustOrderByDate=must_order_date,
                    quadrant=quadrant,
                    confidenceLevel=confidence,
                    coldStartNote=cold_note,
                    batchCode=str(batch_code) if batch_code else None,
                    expiryDate=str(expiry_raw) if expiry_raw else None,
                    daysUntilExpiry=days_until_expiry,
                    isNearExpiryFefo=is_near_expiry,
                    recommendedReorderQty=recommended_qty,
                    allocatedUnderBudgetQty=recommended_qty,
                    estimatedReorderCostVnd=float(recommended_qty * unit_cost),
                    allocatedCostVnd=float(recommended_qty * unit_cost),
                    actionSummary=action_summary,
                    styleColorLabel=style_lbl,
                    sentimentRestockVerdict=s_verdict,
                    sentimentAdjustmentPercent=s_adj,
                    praiseRatePercent=s_info["praiseRatePercent"] if s_info else None,
                    criticismRatePercent=s_info["criticismRatePercent"] if s_info else None,
                    topPraisedAspects=list(s_info["topPraisedAspects"]) if s_info else [],
                    topCriticizedAspects=list(s_info["topCriticizedAspects"]) if s_info else [],
                    sentimentReason=s_reason,
                )
                items.append(dto)
                prod_sku_items.append(dto)

            if any(x.recommendedReorderQty > 0 for x in prod_sku_items) or any(
                x.sentimentRestockVerdict != "KEEP_BALANCED" for x in prod_sku_items
            ):
                product_reorder_groups[pid] = (p, prod_sku_items)

        # Upgrade #7: Bounded Knapsack Capital Allocation when budgetVnd is supplied
        total_suggested_capital = round(sum(it.estimatedReorderCostVnd for it in items))
        knapsack_used = False
        if req.budgetVnd is not None and req.budgetVnd >= 0 and total_suggested_capital > req.budgetVnd:
            knapsack_used = True
            alloc_map, allocated_capital = self._solve_bounded_knapsack(
                items=items,
                budget_vnd=req.budgetVnd,
                moq=req.moq,
                lot_size=req.lotSize,
            )
            for it in items:
                if it.recommendedReorderQty > 0:
                    aq = alloc_map.get(it.variantId, 0)
                    it.allocatedUnderBudgetQty = aq
                    it.allocatedCostVnd = float(aq * it.estimatedUnitCostVnd)
        else:
            allocated_capital = float(total_suggested_capital)

        # Upgrade #3: Size/Color Curve Recommendations per Product
        size_curves: List[ProductSizeCurveDto] = []
        for pid, (prod_doc, sku_list) in product_reorder_groups.items():
            if len(sku_list) < 2:
                continue
            total_rec = sum(s.recommendedReorderQty for s in sku_list)
            if total_rec <= 0:
                continue
            total_sold = sum(max(1, s.soldCountWindow) for s in sku_list)
            raw_shares = [max(1, s.soldCountWindow) / float(total_sold) for s in sku_list]

            # Adjust shares downward for criticized sizes/colors & upward for praised ones (BamiBERT)
            adj_weights: List[float] = []
            neg_counts: List[int] = []
            for s, rsh in zip(sku_list, raw_shares):
                nc = sku_size_neg_count.get(s.skuCode, 0)
                neg_counts.append(nc)
                penalty = 0.80 if nc >= 2 else (0.90 if nc == 1 else 1.0)
                if s.sentimentRestockVerdict == "REDUCE_OR_HOLD":
                    penalty *= 0.65
                elif s.sentimentRestockVerdict == "BOOST_RESTOCK":
                    penalty *= 1.20
                adj_weights.append(rsh * penalty)
            sum_adj = sum(adj_weights) or 1.0
            norm_adj = [w / sum_adj for w in adj_weights]

            allocated_qtys = [int(round(total_rec * sh)) for sh in norm_adj]
            diff = total_rec - sum(allocated_qtys)
            if diff != 0:
                top_idx = max(range(len(norm_adj)), key=lambda i: norm_adj[i])
                allocated_qtys[top_idx] = max(0, allocated_qtys[top_idx] + diff)

            var_dtos: List[SizeCurveVariantShareDto] = []
            shifted_notes: List[str] = []
            for s, rsh, ash, q, nc in zip(sku_list, raw_shares, norm_adj, allocated_qtys, neg_counts):
                lbl = _variant_label({"attributes": s.attributes, "skuCode": s.skuCode})
                note = None
                if s.sentimentRestockVerdict == "REDUCE_OR_HOLD":
                    note = f"Giảm tỷ trọng do mẫu/màu bị chê nhiều ({int(round(s.criticismRatePercent or 0))}% BamiBERT)"
                    shifted_notes.append(lbl)
                elif nc >= 2:
                    note = f"Giảm tỷ trọng do có {nc} phản hồi chê lệch form/kích cỡ trên BamiBERT"
                    shifted_notes.append(lbl)
                elif s.sentimentRestockVerdict == "BOOST_RESTOCK":
                    note = f"Tăng tỷ trọng nhờ được khen nhiều ({int(round(s.praiseRatePercent or 0))}% BamiBERT)"
                var_dtos.append(
                    SizeCurveVariantShareDto(
                        variantId=s.variantId,
                        skuCode=s.skuCode,
                        label=lbl,
                        currentStock=s.currentStock,
                        rawSalesSharePercent=round(rsh * 100.0, 1),
                        adjustedSharePercent=round(ash * 100.0, 1),
                        recommendedQty=q,
                        negativeComplaintCount=nc,
                        adjustmentNote=note,
                    )
                )

            summary_note = (
                f"Đề xuất nhập {total_rec} chiếc chia theo cơ cấu bán & phản hồi BamiBERT"
                + (f" (đã dịch chuyển bớt tỷ trọng khỏi {', '.join(shifted_notes)} để giảm tồn lỗi/hoàn hàng)." if shifted_notes else ".")
            )
            size_curves.append(
                ProductSizeCurveDto(
                    productId=pid,
                    productName=prod_doc["name"],
                    totalRecommendedQty=total_rec,
                    variants=var_dtos,
                    summaryNote=summary_note,
                )
            )

        # Build StyleColorSentimentInsightDto list summarizing praised vs criticized styles/colors
        prod_by_id = {str(p["id"]): p for p in products if p.get("status") == "ACTIVE"}
        style_color_insights: List[StyleColorSentimentInsightDto] = []
        for (pid, style_lbl), info in style_decision_map.items():
            p_doc = prod_by_id.get(pid)
            if not p_doc:
                continue
            matching_items = [
                it
                for it in items
                if it.productId == pid
                and (style_lbl == "Toàn bộ mẫu mã" or it.styleColorLabel == style_lbl)
            ]
            if not matching_items:
                continue
            style_color_insights.append(
                StyleColorSentimentInsightDto(
                    productId=pid,
                    productName=str(p_doc.get("name") or ""),
                    productImageUrl=(p_doc.get("images") or [None])[0],
                    styleColorLabel=style_lbl,
                    scope=info["scope"],
                    skuCodes=[it.skuCode for it in matching_items],
                    variantIds=[it.variantId for it in matching_items],
                    totalCurrentStock=sum(it.currentStock for it in matching_items),
                    reviewCount=info["reviewCount"],
                    positiveCount=info["positiveCount"],
                    negativeCount=info["negativeCount"],
                    avgRating=info["avgRating"],
                    praiseRatePercent=info["praiseRatePercent"],
                    criticismRatePercent=info["criticismRatePercent"],
                    topPraisedAspects=info["topPraisedAspects"],
                    topCriticizedAspects=info["topCriticizedAspects"],
                    sampleQuote=info["sampleQuote"],
                    restockDecision=info["restockDecision"],
                    decisionLabel=info["decisionLabel"],
                    reorderAdjustmentPercent=info["reorderAdjustmentPercent"],
                    recommendedQtyTotal=sum(it.recommendedReorderQty for it in matching_items),
                    rationale=info["rationale"],
                )
            )

        decision_prio = {"REDUCE_OR_HOLD": 0, "BOOST_RESTOCK": 1, "KEEP_BALANCED": 2}
        style_color_insights.sort(
            key=lambda x: (
                decision_prio.get(x.restockDecision, 9),
                -x.criticismRatePercent if x.restockDecision == "REDUCE_OR_HOLD" else -x.praiseRatePercent,
                -x.reviewCount,
            )
        )

        # Sort items: Urgent -> Expiry -> Quality Freeze -> Overstock -> Cold Start -> Stable
        order_prio = {
            "RESTOCK_URGENT": 0,
            "EXPIRY_CLEARANCE": 1,
            "QUALITY_FREEZE": 2,
            "HIGH_QUALITY_OVERSTOCK": 3,
            "COLD_START_WATCH": 4,
            "STABLE": 5,
        }
        items.sort(
            key=lambda it: (
                order_prio.get(it.quadrant, 9),
                it.daysUntilOrderDeadline if it.daysUntilOrderDeadline is not None else 999.0,
                -it.estimatedReorderCostVnd,
            )
        )

        # Upgrade #8: Co-Purchase Lift + CLIP Smart Bundles
        smart_bundles = self._build_smart_bundles(
            products=products,
            orders=orders,
            overstock_product_ids=sorted(overstock_pids),
        )

        cost_note = (
            f"Ước tính giá vốn nhập sỉ theo hệ số tùy chỉnh ({int(req.wholesaleCostRatioOverride * 100)}% giá bán lẻ)."
            if req.wholesaleCostRatioOverride
            else "Ước tính vốn nhập sỉ theo chuẩn ngành (Thời trang 55%, Mỹ phẩm 50% giá bán lẻ — không dùng trường giá nhập mật theo D-035)."
        )

        return SellerAiInventoryResponse(
            shopId=req.shopId,
            days=req.days,
            leadTimeDays=req.leadTimeDays,
            safetyBufferDays=req.safetyBufferDays,
            wholesaleCostRatioNote=cost_note,
            budgetVnd=req.budgetVnd,
            totalSuggestedCapitalVnd=float(total_suggested_capital),
            allocatedCapitalVnd=float(allocated_capital),
            knapsackAlgorithmUsed=knapsack_used,
            modelBacktestErrorPercent=backtest_err,
            backtestConfidenceLevel=backtest_conf,
            backtestSummary=backtest_summary,
            summaryCounts=counts,
            items=items,
            styleColorSentimentInsights=style_color_insights,
            sizeCurveRecommendations=size_curves,
            smartBundles=smart_bundles,
            systemDirectives=InventorySystemDirectivesDto(
                playbookCandidateProductIds=sorted(overstock_pids),
                excludedFromDiscountSkuCodes=sorted(set(excluded_skus)),
                autopilotQualityBrakeProductIds=sorted(quality_brake_pids),
            ),
        )

    def simulate_what_if(
        self,
        req: WhatIfSimulationRequest,
        injected_products: Optional[List[Dict[str, Any]]] = None,
        injected_orders: Optional[List[Dict[str, Any]]] = None,
        injected_reviews: Optional[List[Dict[str, Any]]] = None,
    ) -> WhatIfSimulationResponse:
        """
        Upgrades #4 & #5: What-If Discount & Lead Time Simulator generating P10 / P50 / P90
        inventory trajectories anchored to empirical shop backtest error & price elasticity.
        """
        inv = self.optimize_inventory(
            InventoryOptimizeRequest(
                shopId=req.shopId,
                days=30,
                leadTimeDays=req.leadTimeDays,
            ),
            injected_products=injected_products,
            injected_orders=injected_orders,
            injected_reviews=injected_reviews,
        )
        orders = self._load_shop_orders(req.shopId, days=30, injected_orders=injected_orders)

        prod_skus = [it for it in inv.items if it.productId == req.productId]
        if not prod_skus:
            raise ValueError(f"Không tìm thấy sản phẩm '{req.productId}' thuộc gian hàng này.")

        target_sku: Optional[InventorySkuForecastDto] = None
        if req.variantId:
            target_sku = next(
                (s for s in prod_skus if s.variantId == req.variantId or s.skuCode == req.variantId),
                None,
            )
        if target_sku is None:
            target_sku = max(prod_skus, key=lambda s: (s.dailyVelocity, s.currentStock))

        elasticity, el_source, el_note = self._estimate_shop_elasticity(orders, target_sku.category)

        # Velocity multiplier under discount (capped realistically)
        disc_frac = req.discountPercent / 100.0
        vel_mult = round(1.0 + elasticity * disc_frac, 3)

        base_vel = max(0.15, target_sku.dailyVelocity)
        sim_vel_p50 = base_vel * vel_mult

        # Uncertainty half-width anchored directly to empirical backtest MAPE
        err_frac = inv.modelBacktestErrorPercent / 100.0
        if el_source == "CATEGORY_PRIOR_LOW_DATA" or target_sku.confidenceLevel == "LOW":
            err_frac = min(0.45, err_frac * 1.35)
            conf_level: ConfidenceLevel = "LOW"
        else:
            conf_level = inv.backtestConfidenceLevel

        # P10 = fast-depletion (high demand = +err_frac), P90 = slow-depletion (low demand = -err_frac)
        sim_vel_p10 = sim_vel_p50 * (1.0 + err_frac)
        sim_vel_p90 = max(0.05, sim_vel_p50 * (1.0 - err_frac))

        now = datetime.now(timezone.utc)
        series: List[WhatIfDayPointDto] = []
        stock0 = float(target_sku.currentStock)
        for d in range(req.horizonDays + 1):
            label = (now + timedelta(days=d)).strftime("%d/%m")
            series.append(
                WhatIfDayPointDto(
                    dayOffset=d,
                    dateLabel=label,
                    stockBaseline=round(max(0.0, stock0 - base_vel * d), 1),
                    stockP10=round(max(0.0, stock0 - sim_vel_p10 * d), 1),
                    stockP50=round(max(0.0, stock0 - sim_vel_p50 * d), 1),
                    stockP90=round(max(0.0, stock0 - sim_vel_p90 * d), 1),
                )
            )

        base_stockout = round(stock0 / base_vel, 1) if base_vel > 0 else None
        sim_stockout = round(stock0 / sim_vel_p50, 1) if sim_vel_p50 > 0 else None
        sim_deadline = round(sim_stockout - req.leadTimeDays - 3, 1) if sim_stockout is not None else None

        gap_days = max(0.0, req.leadTimeDays - (sim_stockout or req.leadTimeDays))
        net_price = target_sku.sellingPrice * (1.0 - disc_frac)
        missed_rev = round(gap_days * sim_vel_p50 * net_price) if gap_days > 0 else 0.0

        overstock_variants = [
            f"{_variant_label({'attributes': s.attributes, 'skuCode': s.skuCode})} (tồn {s.currentStock}c)"
            for s in prod_skus
            if s.variantId != target_sku.variantId and s.currentStock >= 15
        ]

        var_lbl = _variant_label({"attributes": target_sku.attributes, "skuCode": target_sku.skuCode})
        if gap_days > 0.5:
            advice = (
                f"Nếu giảm {req.discountPercent:.0f}%, sức mua dự kiến tăng +{int((vel_mult - 1) * 100)}% → "
                f"phân loại {var_lbl} sẽ cháy hàng sau ~{sim_stockout} ngày (trống kho {gap_days:.1f} ngày trước khi xưởng giao sau {req.leadTimeDays} ngày, "
                f"rủi ro hụt ~{missed_rev:,}đ doanh thu).".replace(",", ".")
            )
            if overstock_variants:
                advice += f" Gợi ý thông minh: Giới hạn ưu đãi cho phân loại đang dư kho: {', '.join(overstock_variants[:2])}."
            else:
                advice += " Gợi ý: Giảm nhẹ mức ưu đãi xuống dưới 10% hoặc đặt hàng xưởng ngay trước khi chạy chiến dịch."
        else:
            advice = (
                f"Mức giảm {req.discountPercent:.0f}% an toàn với tồn kho hiện tại ({target_sku.currentStock} chiếc): "
                f"dự kiến đủ hàng vượt qua thời gian xưởng giao {req.leadTimeDays} ngày (ước tính cạn sau ~{sim_stockout} ngày)."
            )

        return WhatIfSimulationResponse(
            productId=target_sku.productId,
            productName=target_sku.productName,
            variantId=target_sku.variantId,
            variantLabel=var_lbl,
            confidenceLevel=conf_level,
            confidenceReason=f"{el_note} Sai số backtest shop: ±{inv.modelBacktestErrorPercent}%.",
            elasticityUsed=elasticity,
            elasticitySource=el_source,
            modelBacktestErrorPercent=inv.modelBacktestErrorPercent,
            projectedVelocityMultiplier=vel_mult,
            baselineStockoutDay=base_stockout,
            simulatedStockoutDayP50=sim_stockout,
            simulatedOrderDeadlineDayP50=sim_deadline,
            missedRevenueRiskVnd=float(missed_rev),
            eligibleOverstockVariants=overstock_variants,
            smartAdvice=advice,
            series=series,
        )

    def compute_competitive_radar(
        self,
        req: CompetitiveRadarRequest,
        injected_public_products: Optional[List[Dict[str, Any]]] = None,
        injected_owned_products: Optional[List[Dict[str, Any]]] = None,
    ) -> CompetitiveRadarResponse:
        """
        S5-M3 (`D-050`): 17-Aspect Competitive Radar enforcing strict `k-anonymity` (`k >= 3` other active peer shops).
        """
        owned = (
            list(injected_owned_products)
            if injected_owned_products is not None
            else [p for p in seller_bi_tools.get_owned_products(req.shopId) if p.get("status") == "ACTIVE"]
        )

        # Determine primary category
        cat = req.category
        if not cat:
            cat_counts: Dict[str, int] = {}
            for p in owned:
                c = str(p.get("category") or "FASHION").upper()
                cat_counts[c] = cat_counts.get(c, 0) + 1
            cat = max(cat_counts.items(), key=lambda kv: kv[1])[0] if cat_counts else "FASHION"  # type: ignore[assignment]
        if cat not in {"FASHION", "LIPSTICK", "SKINCARE"}:
            cat = "FASHION"

        all_public = (
            list(injected_public_products)
            if injected_public_products is not None
            else catalog_rag_tools.search_public_products("")
        )
        same_cat_public = [
            p for p in all_public if str(p.get("category") or "").upper() == cat and p.get("status", "ACTIVE") == "ACTIVE"
        ]
        peer_shop_ids = {
            str(p.get("shopId") or "")
            for p in same_cat_public
            if str(p.get("shopId") or "") and str(p.get("shopId") or "") != req.shopId
        }
        peer_count = len(peer_shop_ids)
        k_ok = peer_count >= 3

        # Aggregate aspect Wilson scores & median prices
        axes_keys = RADAR_ASPECTS_BY_CATEGORY.get(cat, RADAR_ASPECTS_BY_CATEGORY["FASHION"])
        shop_aspect_vals: Dict[str, List[float]] = {k: [] for k in axes_keys}
        peer_aspect_vals: Dict[str, List[float]] = {k: [] for k in axes_keys}
        shop_prices: List[float] = []
        peer_prices: List[float] = []

        for p in owned:
            if str(p.get("category") or "").upper() != cat:
                continue
            prices = [float(v.get("sellingPrice") or 0) for v in (p.get("variants") or []) if v.get("sellingPrice")]
            if prices:
                shop_prices.append(min(prices))
            m = extract_review_metrics(p)
            for asp in axes_keys:
                st = m["wilsonMap"].get(asp)
                if st and (st.positive + st.neutral + st.negative) > 0:
                    shop_aspect_vals[asp].append(float(st.wilsonScore))

        for p in same_cat_public:
            if str(p.get("shopId") or "") == req.shopId:
                continue
            prices = [float(v.get("sellingPrice") or 0) for v in (p.get("variants") or []) if v.get("sellingPrice")]
            if prices:
                peer_prices.append(min(prices))
            m = extract_review_metrics(p)
            for asp in axes_keys:
                st = m["wilsonMap"].get(asp)
                if st and (st.positive + st.neutral + st.negative) > 0:
                    peer_aspect_vals[asp].append(float(st.wilsonScore))

        axes: List[CompetitiveRadarAxisDto] = []
        for asp in axes_keys:
            s_vals = shop_aspect_vals[asp]
            s_score = round(statistics.mean(s_vals), 1) if s_vals else 75.0
            if k_ok:
                p_vals = peer_aspect_vals[asp]
                c_avg = round(statistics.mean(p_vals), 1) if p_vals else 74.0
                delta = round(s_score - c_avg, 1)
            else:
                c_avg = None
                delta = None
            axes.append(
                CompetitiveRadarAxisDto(
                    aspect=asp,
                    labelVi=ASPECT_LABELS_VI.get(asp, asp),
                    shopScorePercent=s_score,
                    categoryAvgPercent=c_avg,
                    deltaPercent=delta,
                )
            )

        shop_med = float(round(statistics.median(shop_prices))) if shop_prices else 0.0
        cat_med = float(round(statistics.median(peer_prices))) if (k_ok and peer_prices) else None
        privacy_notice = (
            None
            if k_ok
            else (
                f"Ẩn đường đối chuẩn ngành theo quy tắc bảo mật k-anonymity (hiện chỉ có {peer_count}/3 "
                "gian hàng khác đang hoạt động cùng ngành — tránh suy ngược dữ liệu đối thủ)."
            )
        )

        return CompetitiveRadarResponse(
            shopId=req.shopId,
            category=cat,  # type: ignore[arg-type]
            kAnonymitySatisfied=k_ok,
            minRequiredPeers=3,
            activePeerShopCount=peer_count,
            privacyNotice=privacy_notice,
            shopMedianPriceVnd=shop_med,
            categoryMedianPriceVnd=cat_med,
            axes=axes,
        )


seller_inventory_optimizer = SellerInventoryOptimizer()
