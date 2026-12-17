"""
Comprehensive pytest suite for Sprint 5 DAC-45:
- Sentiment-Adjusted Inventory Optimizer (all 10 upgrades + D-050 mathematical guardrails)
- What-If Simulator (Empirical Elasticity vs Category Prior + P10/P50/P90)
- k-Anonymity Competitive Radar (k < 3 hidden vs k >= 3 exposed)
- 4-Pillar Multimodal Listing Doctor (Pillow blur detection, Legal Claim Scanner,
  Hard-Spec Mutation Guardrail, Verified 3-FAQ, Modular 1-Click Fixes, Impact Sorting)
- Prioritized Review Queue P_i (Photo Evidence Bonus & Spam Quarantine)
- Neutral Buyer AI Concierge knowledge bridge (D-051)
- FastAPI router smoke integration tests
"""

from datetime import datetime, timedelta, timezone
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from src.harness.orchestrator import HarnessOrchestrator
from src.harness.prompt_builder import build_system_prompt
from src.harness.schemas import ContextScope, UserRole
from src.main import app
from src.seller_ai.inventory_optimizer import SellerInventoryOptimizer
from src.seller_ai.listing_doctor import (
    SellerListingDoctor,
    analyze_image_bytes_quality,
    check_hard_spec_mutation,
    scan_legal_claims,
)
from src.seller_ai.schemas_s5 import (
    CompetitiveRadarRequest,
    InventoryOptimizeRequest,
    ListingDoctorRequest,
    ReviewPriorityRequest,
    WhatIfSimulationRequest,
)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _make_png_bytes(blurry: bool) -> bytes:
    img = Image.new("RGB", (320, 320), (245, 245, 245))
    draw = ImageDraw.Draw(img)
    if blurry:
        # Low-contrast flat gray image -> very low edge variance
        draw.rectangle([40, 40, 280, 280], fill=(242, 242, 242))
    else:
        # Crisp high-contrast product pattern filling ~60% of frame
        for x in range(60, 260, 12):
            for y in range(50, 270, 12):
                color = (25, 35, 65) if ((x + y) // 12) % 2 == 0 else (235, 190, 90)
                draw.rectangle([x, y, x + 10, y + 10], fill=color)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _sample_fashion_products():
    return [
        {
            "id": "prod-polo",
            "shopId": "shop-cool",
            "shopName": "Coolmate Demo",
            "category": "FASHION",
            "subCategory": "Áo Polo",
            "name": "Áo Polo Thể Thao",
            "description": "Áo polo thoáng mát, chống nước 100%, không bao giờ xù lông.",
            "status": "ACTIVE",
            "images": ["https://example.com/polo.jpg"],
            "reviewCount": 14,
            "trustWeightedRating": 4.7,
            "trustScorePercent": 91,
            "aspectStats": {
                "size_fit": {"positive": 8, "neutral": 1, "negative": 4, "wilsonScore": 65.0},
                "material": {"positive": 12, "neutral": 0, "negative": 0, "wilsonScore": 92.0},
            },
            "variants": [
                {
                    "id": "var-polo-s",
                    "skuCode": "POLO-S",
                    "attributes": {"size": "S", "color": "Đen"},
                    "sellingPrice": 250000,
                    "stock": 4,
                },
                {
                    "id": "var-polo-m",
                    "skuCode": "POLO-M",
                    "attributes": {"size": "M", "color": "Đen"},
                    "sellingPrice": 250000,
                    "stock": 0,  # Stockout-censored test target
                },
                {
                    "id": "var-polo-l",
                    "skuCode": "POLO-L",
                    "attributes": {"size": "L", "color": "Đen"},
                    "sellingPrice": 250000,
                    "stock": 6,
                },
            ],
        },
        {
            "id": "prod-short",
            "shopId": "shop-cool",
            "shopName": "Coolmate Demo",
            "category": "FASHION",
            "subCategory": "Quần Short",
            "name": "Quần Short Thể Thao Co Giãn Nam",
            "description": "Quần short chạy bộ nhẹ mát, có bảng size rõ ràng theo cân nặng.",
            "status": "ACTIVE",
            "images": [
                "https://example.com/short1.jpg",
                "https://example.com/short2.jpg",
                "https://example.com/short3.jpg",
                "https://example.com/short4.jpg",
            ],
            "reviewCount": 16,
            "trustWeightedRating": 4.9,
            "trustScorePercent": 95,
            "aspectStats": {
                "material": {"positive": 15, "neutral": 0, "negative": 0, "wilsonScore": 95.0},
            },
            "variants": [
                {
                    "id": "var-short-l",
                    "skuCode": "SHORT-L",
                    "attributes": {"size": "L", "color": "Xám"},
                    "sellingPrice": 180000,
                    "stock": 95,  # High-quality overstock
                },
            ],
        },
        {
            "id": "prod-bad-hoodie",
            "shopId": "shop-cool",
            "shopName": "Coolmate Demo",
            "category": "FASHION",
            "subCategory": "Áo Hoodie",
            "name": "Áo Hoodie Nỉ Lỗi Form",
            "description": "Áo hoodie dày dặn.",
            "status": "ACTIVE",
            "images": ["https://example.com/hoodie.jpg"],
            "reviewCount": 10,
            "trustWeightedRating": 2.9,
            "trustScorePercent": 58,
            "aspectStats": {
                "quality": {"positive": 2, "neutral": 1, "negative": 7, "wilsonScore": 28.0},
                "color": {"positive": 1, "neutral": 0, "negative": 4, "wilsonScore": 25.0},
            },
            "variants": [
                {
                    "id": "var-hoodie-m",
                    "skuCode": "HOODIE-M",
                    "attributes": {"size": "M", "color": "Be"},
                    "sellingPrice": 350000,
                    "stock": 8,
                },
            ],
        },
        {
            "id": "prod-cold-cap",
            "shopId": "shop-cool",
            "shopName": "Coolmate Demo",
            "category": "FASHION",
            "subCategory": "Phụ Kiện Mũ",
            "name": "Mũ Lưỡi Trai Mới Lên Kệ",
            "description": "Mũ cotton thoáng khí.",
            "status": "ACTIVE",
            "images": ["https://example.com/cap.jpg"],
            "reviewCount": 1,  # Cold-start: < 5 reviews & < 3 orders
            "trustWeightedRating": 2.0,
            "trustScorePercent": 40,
            "variants": [
                {
                    "id": "var-cap-one",
                    "skuCode": "CAP-ONE",
                    "attributes": {"size": "Freesize", "color": "Đen"},
                    "sellingPrice": 120000,
                    "stock": 15,
                },
            ],
        },
    ]


def _sample_orders_and_reviews():
    now = _now()
    orders = []
    # POLO-M sold 18 units across days 24..10 ago, then hit stock=0 (10 stockout days)
    for d in [24, 21, 18, 15, 13, 10]:
        orders.append(
            {
                "_id": f"ord-m-{d}",
                "shopId": "shop-cool",
                "orderStatus": "COMPLETED",
                "createdAt": now - timedelta(days=d),
                "voucherDiscount": 30000 if d in {21, 18, 13} else 0,
                "grandTotal": 430000,
                "items": [
                    {"productId": "prod-polo", "variantId": "var-polo-m", "skuCode": "POLO-M", "quantity": 3, "unitPrice": 250000},
                    {"productId": "prod-short", "variantId": "var-short-l", "skuCode": "SHORT-L", "quantity": 1, "unitPrice": 180000},
                ],
            }
        )
    # POLO-S & POLO-L recent sales (total 5+ discounted orders across shop for empirical elasticity)
    for d in [6, 4, 2, 1]:
        orders.append(
            {
                "_id": f"ord-sl-{d}",
                "shopId": "shop-cool",
                "orderStatus": "COMPLETED",
                "createdAt": now - timedelta(days=d),
                "voucherDiscount": 25000 if d in {6, 4, 1} else 0,
                "grandTotal": 500000,
                "items": [
                    {"productId": "prod-polo", "variantId": "var-polo-s", "skuCode": "POLO-S", "quantity": 2, "unitPrice": 250000},
                    {"productId": "prod-polo", "variantId": "var-polo-l", "skuCode": "POLO-L", "quantity": 2, "unitPrice": 250000},
                ],
            }
        )
    # Hoodie recent sales (so it has velocity, yet must be QUALITY_FREEZE)
    for d in [12, 8, 5, 2]:
        orders.append(
            {
                "_id": f"ord-h-{d}",
                "shopId": "shop-cool",
                "orderStatus": "COMPLETED",
                "createdAt": now - timedelta(days=d),
                "voucherDiscount": 0,
                "grandTotal": 350000,
                "items": [
                    {"productId": "prod-bad-hoodie", "variantId": "var-hoodie-m", "skuCode": "HOODIE-M", "quantity": 1, "unitPrice": 350000},
                ],
            }
        )
    # Cold-start cap: only 1 order
    orders.append(
        {
            "_id": "ord-cap-1",
            "shopId": "shop-cool",
            "orderStatus": "COMPLETED",
            "createdAt": now - timedelta(days=3),
            "voucherDiscount": 0,
            "grandTotal": 120000,
            "items": [
                {"productId": "prod-cold-cap", "variantId": "var-cap-one", "skuCode": "CAP-ONE", "quantity": 1, "unitPrice": 120000},
            ],
        }
    )

    reviews = [
        # 4 negative size_fit complaints specifically on POLO-M
        *[
            {
                "_id": f"rev-polo-m-{i}",
                "shopId": "shop-cool",
                "productId": "prod-polo",
                "skuCode": "POLO-M",
                "buyerDisplayName": f"Khách M {i}",
                "rating": 3,
                "content": "Size M hơi chật vai so với bảng size chuẩn.",
                "createdAt": now - timedelta(days=i + 1),
                "aiSummary": {
                    "credibilityWeight": 0.95,
                    "isSuspicious": False,
                    "aspects": [{"aspect": "size_fit", "sentiment": "NEGATIVE"}],
                },
            }
            for i in range(4)
        ],
        # Positive polo reviews (14 positive vs 4 negative size_fit on M => healthy product, M gets curve penalty)
        *[
            {
                "_id": f"rev-polo-pos-{i}",
                "shopId": "shop-cool",
                "productId": "prod-polo",
                "skuCode": "POLO-L" if i % 2 == 0 else "POLO-S",
                "buyerDisplayName": f"Khách L {i}",
                "rating": 5,
                "content": "Vải mát, mặc rất thoải mái.",
                "createdAt": now - timedelta(days=(i % 10) + 1),
                "aiSummary": {
                    "credibilityWeight": 0.96,
                    "isSuspicious": False,
                    "aspects": [{"aspect": "material", "sentiment": "POSITIVE"}],
                },
            }
            for i in range(14)
        ],
        # Hoodie negative reviews (1 with photo evidence + visual mismatch, 1 without photo, plus more recent negs)
        {
            "_id": "rev-hoodie-photo",
            "shopId": "shop-cool",
            "productId": "prod-bad-hoodie",
            "skuCode": "HOODIE-M",
            "buyerDisplayName": "Minh Anh",
            "rating": 1,
            "content": "Màu be ngoài đời lệch màu khác hẳn ảnh mẫu, đường may bung chỉ!",
            "images": ["https://example.com/buyer-proof-1.jpg"],
            "createdAt": now - timedelta(days=1),
            "aiSummary": {
                "credibilityWeight": 0.98,
                "isSuspicious": False,
                "aspects": [
                    {"aspect": "color", "sentiment": "NEGATIVE"},
                    {"aspect": "quality", "sentiment": "NEGATIVE"},
                ],
            },
        },
        {
            "_id": "rev-hoodie-textonly",
            "shopId": "shop-cool",
            "productId": "prod-bad-hoodie",
            "skuCode": "HOODIE-M",
            "buyerDisplayName": "Hoàng Nam",
            "rating": 1,
            "content": "Đường may lỏng lẻo, chất vải mỏng.",
            "images": [],
            "createdAt": now - timedelta(days=1),
            "aiSummary": {
                "credibilityWeight": 0.98,
                "isSuspicious": False,
                "aspects": [{"aspect": "quality", "sentiment": "NEGATIVE"}],
            },
        },
        *[
            {
                "_id": f"rev-hoodie-neg-{i}",
                "shopId": "shop-cool",
                "productId": "prod-bad-hoodie",
                "skuCode": "HOODIE-M",
                "buyerDisplayName": f"Khách H {i}",
                "rating": 2,
                "content": "Áo bị xù lông sau 1 lần giặt.",
                "createdAt": now - timedelta(days=i + 2),
                "aiSummary": {
                    "credibilityWeight": 0.9,
                    "isSuspicious": False,
                    "aspects": [{"aspect": "quality", "sentiment": "NEGATIVE"}],
                },
            }
            for i in range(4)
        ],
        # Suspicious spam bomb review -> MUST be quarantined
        {
            "_id": "rev-spam-bomb",
            "shopId": "shop-cool",
            "productId": "prod-short",
            "skuCode": "SHORT-L",
            "buyerDisplayName": "Clone999",
            "rating": 1,
            "content": "Shop lừa đảo rác rưởi đừng mua click link abc.xyz",
            "createdAt": now - timedelta(hours=3),
            "aiSummary": {
                "credibilityWeight": 0.12,
                "isSuspicious": True,
                "aspects": [{"aspect": "authenticity", "sentiment": "NEGATIVE"}],
            },
        },
        # Cold-start cap: 1 lonely negative review
        {
            "_id": "rev-cap-1",
            "shopId": "shop-cool",
            "productId": "prod-cold-cap",
            "skuCode": "CAP-ONE",
            "buyerDisplayName": "Khách Mới",
            "rating": 2,
            "content": "Giao hơi chậm.",
            "createdAt": now - timedelta(days=2),
            "aiSummary": {
                "credibilityWeight": 0.9,
                "isSuspicious": False,
                "aspects": [{"aspect": "delivery", "sentiment": "NEGATIVE"}],
            },
        },
    ]
    return orders, reviews


# --- Test Suite 1: Inventory Optimizer (Upgrades 1-8 + D-050 Guardrails) ---


def test_inventory_optimizer_core_upgrades_and_knapsack():
    opt = SellerInventoryOptimizer()
    products = _sample_fashion_products()
    orders, reviews = _sample_orders_and_reviews()

    # Run with tight budget so Bounded 0/1 Knapsack activates
    req = InventoryOptimizeRequest(
        shopId="shop-cool",
        days=30,
        budgetVnd=2_500_000,
        leadTimeDays=7,
        safetyBufferDays=3,
        moq=5,
        lotSize=5,
    )
    res = opt.optimize_inventory(
        req,
        injected_products=products,
        injected_orders=orders,
        injected_reviews=reviews,
    )

    by_sku = {it.skuCode: it for it in res.items}

    # 1. Stockout-Censored Demand: POLO-M has stock=0 and last order 10 days ago
    polo_m = by_sku["POLO-M"]
    assert polo_m.stockoutDaysExcluded >= 9
    assert polo_m.inStockDaysUsed <= 21
    assert polo_m.dailyVelocity > 0.35

    # 2. Order Deadline (`mustOrderByDate`) & RESTOCK_URGENT
    assert polo_m.quadrant == "RESTOCK_URGENT"
    assert polo_m.daysUntilOrderDeadline is not None
    assert polo_m.daysUntilOrderDeadline <= 0
    assert polo_m.mustOrderByDate is not None
    assert "POLO-M" in res.systemDirectives.excludedFromDiscountSkuCodes

    # 3. Quality Freeze & Autopilot Brake
    hoodie = by_sku["HOODIE-M"]
    assert hoodie.quadrant == "QUALITY_FREEZE"
    assert hoodie.recommendedReorderQty == 0
    assert "prod-bad-hoodie" in res.systemDirectives.autopilotQualityBrakeProductIds

    # 4. High-Quality Overstock -> Playbook Candidate
    short = by_sku["SHORT-L"]
    assert short.quadrant == "HIGH_QUALITY_OVERSTOCK"
    assert "prod-short" in res.systemDirectives.playbookCandidateProductIds

    # 5. Cold-Start Guard (`n_review < 5` or `n_order < 3`)
    cap = by_sku["CAP-ONE"]
    assert cap.confidenceLevel == "LOW"
    assert cap.sentimentDelta == 0.0
    assert cap.quadrant != "QUALITY_FREEZE"
    assert cap.coldStartNote is not None

    # 6. Size Curve Allocation reduces POLO-M share due to BamiBERT size_fit complaints
    polo_curve = next((c for c in res.sizeCurveRecommendations if c.productId == "prod-polo"), None)
    assert polo_curve is not None
    m_share = next(v for v in polo_curve.variants if v.skuCode == "POLO-M")
    assert m_share.negativeComplaintCount == 4
    assert m_share.adjustedSharePercent < m_share.rawSalesSharePercent
    assert m_share.adjustmentNote is not None

    # 7. Rolling Backtest MAPE populated
    assert 5.0 <= res.modelBacktestErrorPercent <= 45.0
    assert res.backtestSummary

    # 8. Exact Bounded Knapsack respects budgetVnd, MOQ=5, and lotSize=5
    assert res.knapsackAlgorithmUsed is True
    assert res.allocatedCapitalVnd <= 2_500_000
    assert res.allocatedCapitalVnd > 0
    for it in res.items:
        if it.allocatedUnderBudgetQty > 0:
            assert it.allocatedUnderBudgetQty >= 5
            assert it.allocatedUnderBudgetQty % 5 == 0

    # 9. Smart Bundle prioritizes real Co-Purchase Lift (POLO + SHORT bought together 6 times!)
    assert len(res.smartBundles) >= 1
    top_bundle = res.smartBundles[0]
    assert top_bundle.bundleSource == "CO_PURCHASE_LIFT"
    assert top_bundle.coPurchaseCount >= 2
    assert top_bundle.liftScore is not None and top_bundle.liftScore >= 1.0


def test_inventory_fefo_near_expiry_skincare():
    opt = SellerInventoryOptimizer()
    now = _now()
    skincare_products = [
        {
            "id": "prod-b5",
            "shopId": "shop-lrp",
            "shopName": "La Roche-Posay",
            "category": "SKINCARE",
            "subCategory": "Kem dưỡng",
            "name": "Kem Dưỡng Phục Hồi B5",
            "description": "Kem dưỡng dịu nhẹ.",
            "status": "ACTIVE",
            "reviewCount": 12,
            "trustWeightedRating": 4.8,
            "trustScorePercent": 93,
            "variants": [
                {
                    "id": "var-b5-40",
                    "skuCode": "LRP-B5-40ML",
                    "attributes": {"volume": "40ml"},
                    "sellingPrice": 360000,
                    "stock": 42,
                    "batchCode": "LOT-2026-A",
                    "expiryDate": (now + timedelta(days=45)).isoformat(),
                }
            ],
        }
    ]
    res = opt.optimize_inventory(
        InventoryOptimizeRequest(shopId="shop-lrp", days=30),
        injected_products=skincare_products,
        injected_orders=[],
        injected_reviews=[],
    )
    item = res.items[0]
    assert item.isNearExpiryFefo is True
    assert item.quadrant == "EXPIRY_CLEARANCE"
    assert item.recommendedReorderQty == 0
    assert "prod-b5" in res.systemDirectives.playbookCandidateProductIds


def test_what_if_empirical_vs_prior_elasticity():
    opt = SellerInventoryOptimizer()
    products = _sample_fashion_products()
    orders, reviews = _sample_orders_and_reviews()

    # Shop WITH voucher history -> SHOP_HISTORY_BAYESIAN
    sim_empirical = opt.simulate_what_if(
        WhatIfSimulationRequest(
            shopId="shop-cool",
            productId="prod-polo",
            discountPercent=15.0,
            leadTimeDays=7,
            horizonDays=14,
        ),
        injected_products=products,
        injected_orders=orders,
        injected_reviews=reviews,
    )
    assert sim_empirical.elasticitySource == "SHOP_HISTORY_BAYESIAN"
    assert len(sim_empirical.series) == 15
    assert sim_empirical.series[-1].stockP10 <= sim_empirical.series[-1].stockP50 <= sim_empirical.series[-1].stockP90

    # Shop WITHOUT voucher history -> CATEGORY_PRIOR_LOW_DATA
    orders_no_voucher = [{**o, "voucherDiscount": 0} for o in orders]
    sim_prior = opt.simulate_what_if(
        WhatIfSimulationRequest(
            shopId="shop-cool",
            productId="prod-polo",
            discountPercent=15.0,
            leadTimeDays=7,
            horizonDays=14,
        ),
        injected_products=products,
        injected_orders=orders_no_voucher,
        injected_reviews=reviews,
    )
    assert sim_prior.elasticitySource == "CATEGORY_PRIOR_LOW_DATA"
    assert sim_prior.confidenceLevel == "LOW"


def test_smart_bundle_clip_fallback_without_copurchase():
    opt = SellerInventoryOptimizer()
    products = _sample_fashion_products()
    res = opt.optimize_inventory(
        InventoryOptimizeRequest(shopId="shop-cool", days=30),
        injected_products=products,
        injected_orders=[],
        injected_reviews=[],
    )
    assert len(res.smartBundles) >= 1
    assert res.smartBundles[0].bundleSource == "CLIP_VISUAL_COMPLEMENT"


# --- Test Suite 2: k-Anonymity Competitive Radar ---


def test_competitive_radar_k_anonymity_enforced():
    opt = SellerInventoryOptimizer()
    owned = _sample_fashion_products()[:1]

    # Only 2 peer shops -> MUST hide categoryAvgPercent & categoryMedianPriceVnd
    two_peers = owned + [
        {
            "id": f"peer-{i}",
            "shopId": f"peer-shop-{i}",
            "category": "FASHION",
            "status": "ACTIVE",
            "variants": [{"sellingPrice": 220000 + i * 10000}],
            "aspectStats": {"material": {"positive": 8, "neutral": 0, "negative": 1, "wilsonScore": 80.0}},
        }
        for i in range(2)
    ]
    res_hidden = opt.compute_competitive_radar(
        CompetitiveRadarRequest(shopId="shop-cool", category="FASHION"),
        injected_public_products=two_peers,
        injected_owned_products=owned,
    )
    assert res_hidden.kAnonymitySatisfied is False
    assert res_hidden.activePeerShopCount == 2
    assert res_hidden.categoryMedianPriceVnd is None
    assert res_hidden.privacyNotice is not None
    assert all(ax.categoryAvgPercent is None and ax.deltaPercent is None for ax in res_hidden.axes)

    # Add 3rd peer shop -> k=3 satisfied -> benchmark exposed!
    three_peers = two_peers + [
        {
            "id": "peer-3",
            "shopId": "peer-shop-3",
            "category": "FASHION",
            "status": "ACTIVE",
            "variants": [{"sellingPrice": 260000}],
            "aspectStats": {"material": {"positive": 9, "neutral": 0, "negative": 1, "wilsonScore": 84.0}},
        }
    ]
    res_ok = opt.compute_competitive_radar(
        CompetitiveRadarRequest(shopId="shop-cool", category="FASHION"),
        injected_public_products=three_peers,
        injected_owned_products=owned,
    )
    assert res_ok.kAnonymitySatisfied is True
    assert res_ok.activePeerShopCount == 3
    assert res_ok.categoryMedianPriceVnd == 230000.0
    assert res_ok.privacyNotice is None
    assert all(ax.categoryAvgPercent is not None and ax.deltaPercent is not None for ax in res_ok.axes)


# --- Test Suite 3: 4-Pillar Listing Doctor, Guardrails & Review Priority P_i ---


def test_legal_claim_scanner_and_hard_spec_guardrail():
    risky_copy = "Kem trị dứt điểm mụn chỉ sau 3 ngày, 100% không kích ứng, chống nước 100%."
    alerts, cleaned = scan_legal_claims(risky_copy)
    assert len(alerts) >= 3
    assert any(a.severity == "HIGH" for a in alerts)
    assert "trị dứt điểm" not in cleaned.lower()
    assert "100% không kích ứng" not in cleaned.lower()

    # Hard spec mutation guardrail: adding 240gsm or SPF 50+ or 100ml triggers Red Flag
    touches, warn = check_hard_spec_mutation(
        "Áo thun cotton thoáng mát.",
        "Áo thun cotton 240gsm thoáng mát, chống nắng SPF 50+.",
    )
    assert touches is True
    assert warn is not None and "240gsm" in warn.lower()

    # Unchanged specs stay safe
    touches_safe, warn_safe = check_hard_spec_mutation(
        "Serum B5 dung tích 30ml dưỡng ẩm dịu nhẹ.",
        "Serum B5 dung tích 30ml dưỡng ẩm dịu nhẹ. Khuyến nghị test thử vùng nhỏ trước khi dùng.",
    )
    assert touches_safe is False
    assert warn_safe is None


def test_pillow_blur_and_subject_coverage_detection():
    blurry_res = analyze_image_bytes_quality(_make_png_bytes(blurry=True))
    sharp_res = analyze_image_bytes_quality(_make_png_bytes(blurry=False))
    assert blurry_res["isBlurryImage"] is True
    assert sharp_res["isBlurryImage"] is False
    assert sharp_res["sharpnessScore"] > blurry_res["sharpnessScore"] + 25.0
    assert sharp_res["subjectCoveragePercent"] >= 35.0


def test_listing_doctor_4_pillars_impact_sort_faqs_and_review_priority():
    doc = SellerListingDoctor()
    products = _sample_fashion_products()
    orders, reviews = _sample_orders_and_reviews()

    res = doc.run_listing_doctor(
        ListingDoctorRequest(shopId="shop-cool", enableVisionAudit=False, enableWebSearch=False),
        injected_products=products,
        injected_orders=orders,
        injected_reviews=reviews,
        injected_image_bytes_by_pid={
            "prod-bad-hoodie": _make_png_bytes(blurry=True),
            "prod-short": _make_png_bytes(blurry=False),
        },
    )

    assert len(res.diagnoses) == 4
    # Impact-based sorting: high-demand weak listings (`prod-polo` / `prod-bad-hoodie`) rank above `prod-cold-cap`
    top_ids = [d.productId for d in res.diagnoses[:2]]
    assert "prod-cold-cap" not in top_ids

    by_pid = {d.productId: d for d in res.diagnoses}
    polo = by_pid["prod-polo"]
    hoodie = by_pid["prod-bad-hoodie"]

    # Legal claim alerts caught on prod-polo ("chống nước 100%", "không bao giờ xù lông")
    assert len(polo.legalClaimAlerts) >= 2
    assert any(f.fixKey == "LEGAL_CLAIM_CLEANUP" for f in polo.modularFixes)
    assert len(polo.verifiedFaqs) == 3
    assert len(polo.titleSuggestions) == 3
    assert polo.healthScoreAfter >= polo.healthScoreBefore
    assert any(v.skuCode == "POLO-M" and v.negativeCount == 4 for v in polo.variantDiagnostics)

    # Blurry image + visual <-> review mismatch caught on prod-bad-hoodie
    assert hoodie.visualAudit.isBlurryImage is True
    assert hoodie.visualAudit.hasVisualReviewMismatch is True
    assert hoodie.visualAudit.photoEvidenceReviewCount == 1

    # Review Priority P_i: photo-evidenced 1-star review ranks strictly higher than identical text-only 1-star review
    assert res.spamQuarantineCount == 1
    assert all(r.reviewId != "rev-spam-bomb" for r in res.prioritizedReviews)
    photo_rev = next(r for r in res.prioritizedReviews if r.reviewId == "rev-hoodie-photo")
    text_rev = next(r for r in res.prioritizedReviews if r.reviewId == "rev-hoodie-textonly")
    assert photo_rev.hasPhotoEvidence is True
    assert photo_rev.priorityBreakdown.photoEvidenceBonus == 10.0
    assert text_rev.priorityBreakdown.photoEvidenceBonus == 0.0
    assert photo_rev.priorityScore > text_rev.priorityScore


# --- Test Suite 4: Neutral Buyer AI Concierge Bridge (D-051) ---


def test_buyer_ai_concierge_neutrality_and_verified_faq_context():
    prompt = build_system_prompt(
        scope=ContextScope.SHOP_SCOPED,
        role=UserRole.BUYER,
        shop_id="shop-cool",
        shop_name="Coolmate Demo",
    )
    assert "D-051" in prompt
    assert "verifiedCareOrSizeGuide" in prompt
    assert "KHÔNG thiên vị đẩy hàng tồn kho" in prompt

    orch = HarnessOrchestrator()
    product_with_verified = {
        **_sample_fashion_products()[0],
        "verifiedCareOrSizeGuide": "Size M form hơi ôm vai, phân vân giữa 2 size nên tăng 1 size.",
        "verifiedFaqs": [
            {
                "question": "Form có bị chật vai không?",
                "answer": "Nếu thích thoải mái vùng vai nên chọn lớn hơn 1 size.",
            }
        ],
    }
    ctx = orch._build_grounding_facts(
        intent="CATALOG_SEARCH",
        scope="SHOP_SCOPED",
        shop_info={"id": "shop-cool", "name": "Coolmate Demo", "policyAndPromotions": "Đổi size 7 ngày"},
        products=[product_with_verified],
    )
    p0 = ctx["products"][0]
    assert "Size M form hơi ôm vai" in p0["verifiedCareOrSizeGuide"]
    assert len(p0["verifiedFaqs"]) == 1


# --- Test Suite 5: FastAPI Router Integration ---


def test_sprint5_fastapi_endpoints_smoke():
    client = TestClient(app)
    shop_id = "aaaa1111-1111-4111-8111-111111111111"

    r1 = client.post(
        "/api/v1/ai/seller/inventory-optimize",
        json={"shopId": shop_id, "days": 30, "budgetVnd": 3000000},
    )
    assert r1.status_code == 200
    assert r1.json()["shopId"] == shop_id

    r2 = client.post(
        "/api/v1/ai/seller/inventory-what-if",
        json={
            "shopId": shop_id,
            "productId": "11111111-1111-4111-8111-111111111101",
            "discountPercent": 10,
            "leadTimeDays": 7,
        },
    )
    assert r2.status_code == 200
    assert len(r2.json()["series"]) >= 7

    r3 = client.post(
        "/api/v1/ai/seller/benchmark",
        json={"shopId": shop_id, "category": "FASHION"},
    )
    assert r3.status_code == 200
    assert "kAnonymitySatisfied" in r3.json()

    r4 = client.post(
        "/api/v1/ai/seller/listing-doctor",
        json={"shopId": shop_id, "enableVisionAudit": False, "enableWebSearch": False},
    )
    assert r4.status_code == 200
    assert len(r4.json()["diagnoses"]) >= 1

    r5 = client.post(
        "/api/v1/ai/seller/reviews-priority",
        json={"shopId": shop_id, "limit": 20},
    )
    assert r5.status_code == 200
    assert r5.json()["shopId"] == shop_id
