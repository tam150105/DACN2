"""
Comprehensive pytest suite for Sprint 5 DAC-46:
- Multi-Product Multi-Season Playbook Generator (`POST /api/v1/ai/seller/playbook-generate`)
- Unit Economics & Break-Even Lift Simulator (`OPTION_A_MARGIN` vs `OPTION_B_VELOCITY` + `Margin Floor Guard`)
- Data-Driven AOV Ladder + Exact `AOV_BOOSTER` pairing
- Seasonality Fit Scorer (`NOEL`, `TET`, `HALLOWEEN`, `SUMMER`, `BLACK_FRIDAY`, `CUSTOM`) + FEFO transparent badge
- 4-Layer Pre-Flight Conflict & Stacking Guard (`VOUCHER_STACKING_RISK`, `QUALITY_BRAKE_BLOCKED`, `STOCKOUT_SHIELDED`, `LEGAL_AND_SPEC_GUARD`)
- Adaptive Brand x Season Palette (`WCAG AA >= 4.5:1`) + 5-Tier `3A + 5B` `SeasonalCampaignShowcaseDto`
- Toggleable 4 Steps + 7-Day `baselineSnapshot`
"""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from src.main import app
from src.seller_ai.playbook_generator import (
    SellerPlaybookGenerator,
    _contrast_ratio,
)
from src.seller_ai.schemas_s5 import GeneratePlaybookRequest


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _sample_shop_and_catalog():
    now = _now()
    shop = {
        "id": "shop-cool-demo",
        "name": "Coolmate Official",
        "themeColor": "#111827",
        "vouchers": [
            {
                "code": "OLD20PCT",
                "discountType": "PERCENT",
                "discountValue": 20,
                "minOrderValue": 200000,
                "isActive": True,
            }
        ],
    }
    products = [
        {
            "id": "p-winter-jacket",
            "shopId": "shop-cool-demo",
            "shopName": "Coolmate Official",
            "category": "FASHION",
            "subCategory": "Áo Khoác",
            "name": "Áo Khoác Gió Thu Đông Giữ Nhiệt Nam",
            "description": "Áo khoác gió giữ nhiệt mùa đông thoáng nhẹ.",
            "status": "ACTIVE",
            "images": ["https://example.com/jacket.jpg"],
            "reviewCount": 18,
            "trustWeightedRating": 4.9,
            "trustScorePercent": 96,
            "variants": [
                {"id": "v-jk-s", "skuCode": "JK-S", "attributes": {"size": "S"}, "sellingPrice": 399000, "stock": 2},
                {"id": "v-jk-m", "skuCode": "JK-M", "attributes": {"size": "M"}, "sellingPrice": 399000, "stock": 42},
                {"id": "v-jk-l", "skuCode": "JK-L", "attributes": {"size": "L"}, "sellingPrice": 399000, "stock": 38},
            ],
        },
        {
            "id": "p-summer-short",
            "shopId": "shop-cool-demo",
            "shopName": "Coolmate Official",
            "category": "FASHION",
            "subCategory": "Quần Short",
            "name": "Quần Short Đi Biển Thoáng Mát Mùa Hè",
            "description": "Quần short đi biển nhanh khô cực mát mùa hè.",
            "status": "ACTIVE",
            "images": ["https://example.com/short.jpg"],
            "reviewCount": 14,
            "trustWeightedRating": 4.8,
            "trustScorePercent": 93,
            "variants": [
                {"id": "v-sh-m", "skuCode": "SH-M", "attributes": {"size": "M"}, "sellingPrice": 179000, "stock": 55},
            ],
        },
        {
            "id": "p-gym-tee",
            "shopId": "shop-cool-demo",
            "shopName": "Coolmate Official",
            "category": "FASHION",
            "subCategory": "Áo Thun",
            "name": "Áo Thun Thể Thao Cotton Compact Nam",
            "description": "Áo thun cotton thoáng mát mặc tập gym hằng ngày.",
            "status": "ACTIVE",
            "images": ["https://example.com/tee.jpg"],
            "reviewCount": 20,
            "trustWeightedRating": 4.85,
            "trustScorePercent": 95,
            "variants": [
                {"id": "v-tee-l", "skuCode": "TEE-L", "attributes": {"size": "L"}, "sellingPrice": 199000, "stock": 60},
            ],
        },
        {
            "id": "p-socks",
            "shopId": "shop-cool-demo",
            "shopName": "Coolmate Official",
            "category": "FASHION",
            "subCategory": "Phụ Kiện Tất",
            "name": "Combo 3 Đôi Tất Thể Thao Cổ Trung",
            "description": "Tất cotton co giãn thoáng khí chống trượt.",
            "status": "ACTIVE",
            "images": ["https://example.com/socks.jpg"],
            "reviewCount": 16,
            "trustWeightedRating": 4.9,
            "trustScorePercent": 97,
            "variants": [
                {"id": "v-sock-1", "skuCode": "SOCK-FREE", "attributes": {"size": "Freesize"}, "sellingPrice": 89000, "stock": 85},
            ],
        },
        {
            "id": "p-bad-hoodie",
            "shopId": "shop-cool-demo",
            "shopName": "Coolmate Official",
            "category": "FASHION",
            "subCategory": "Áo Hoodie",
            "name": "Áo Hoodie Bị Lỗi Đường May",
            "description": "Áo hoodie dày dặn.",
            "status": "ACTIVE",
            "images": ["https://example.com/bad.jpg"],
            "reviewCount": 10,
            "trustWeightedRating": 2.6,
            "trustScorePercent": 52,
            "variants": [
                {"id": "v-bad-m", "skuCode": "BAD-M", "attributes": {"size": "M"}, "sellingPrice": 320000, "stock": 40},
            ],
        },
    ]

    orders = [
        {
            "_id": f"ord-{i}",
            "shopId": "shop-cool-demo",
            "orderStatus": "COMPLETED",
            "createdAt": now - timedelta(days=i + 1),
            "goodsSubtotal": 270000 if i % 2 == 0 else 250000,
            "grandTotal": 270000 if i % 2 == 0 else 250000,
            "voucherDiscount": 25000 if i < 6 else 0,
            "items": [
                {"productId": "p-gym-tee", "variantId": "v-tee-l", "skuCode": "TEE-L", "quantity": 1, "unitPrice": 199000},
                {"productId": "p-socks", "variantId": "v-sock-1", "skuCode": "SOCK-FREE", "quantity": 1, "unitPrice": 89000},
            ],
        }
        for i in range(10)
    ]

    reviews = [
        *[
            {
                "_id": f"rev-bad-{i}",
                "shopId": "shop-cool-demo",
                "productId": "p-bad-hoodie",
                "skuCode": "BAD-M",
                "rating": 1,
                "content": "Đường may rách bung chỉ ngay khi mở hộp.",
                "createdAt": now - timedelta(days=i + 1),
                "aiSummary": {
                    "credibilityWeight": 0.96,
                    "isSuspicious": False,
                    "aspects": [{"aspect": "quality", "sentiment": "NEGATIVE"}],
                },
            }
            for i in range(6)
        ],
        *[
            {
                "_id": f"rev-ok-{i}",
                "shopId": "shop-cool-demo",
                "productId": "p-winter-jacket",
                "skuCode": "JK-M",
                "rating": 5,
                "content": "Áo khoác gió giữ nhiệt rất đẹp và nhẹ.",
                "createdAt": now - timedelta(days=i + 1),
                "aiSummary": {
                    "credibilityWeight": 0.95,
                    "isSuspicious": False,
                    "aspects": [{"aspect": "material", "sentiment": "POSITIVE"}],
                },
            }
            for i in range(8)
        ],
    ]
    return shop, products, orders, reviews


def test_playbook_black_friday_unit_economics_preflight_and_3a_5b():
    gen = SellerPlaybookGenerator()
    shop, products, orders, reviews = _sample_shop_and_catalog()

    res = gen.generate_playbook(
        GeneratePlaybookRequest(
            shopId="shop-cool-demo",
            seasonKey="BLACK_FRIDAY",
            enableWebSearch=False,
        ),
        injected_shop=shop,
        injected_products=products,
        injected_orders=orders,
        injected_reviews=reviews,
    )

    assert res.type == "SEASONAL_PLAYBOOK"
    assert res.seasonKey == "BLACK_FRIDAY"
    assert len(res.strategyOptions) == 2

    # Hard D-052 cap: discount <= 30% & unit economics populated
    for opt in res.strategyOptions:
        assert opt.discountValue <= 30.0
        assert opt.breakEvenLiftPercent > 0
        assert opt.projectedNetProfitP10Vnd <= opt.projectedNetProfitP50Vnd <= opt.projectedNetProfitP90Vnd

    assert sum(1 for o in res.strategyOptions if o.isRecommended) == 1

    # Quality Freeze product MUST be blocked out of campaign targets
    target_ids = {t.productId for t in res.targetProducts}
    assert "p-bad-hoodie" not in target_ids

    # Low-stock SKU (`JK-S`, stock=2) MUST be carved out into excludedLowStockSkus while JK-M/L stay eligible
    jacket_t = next(t for t in res.targetProducts if t.productId == "p-winter-jacket")
    assert "JK-S" in jacket_t.excludedLowStockSkus
    assert "JK-M" in jacket_t.eligibleSkus

    # Pre-Flight Conflict Guard catches Voucher Stacking (`OLD20PCT` + campaign voucher > 30%), Quality Brake, & Stockout Shield
    check_map = {c.code: c for c in res.preFlightChecks}
    assert check_map["QUALITY_BRAKE_BLOCKED"].severity == "BLOCKED"
    assert check_map["STOCKOUT_SHIELDED"].severity == "WARNING"
    assert check_map["VOUCHER_STACKING_RISK"].severity == "WARNING"
    assert len(res.preFlightConflicts) >= 2

    # 3A + 5B Showcase checks
    sc = res.seasonalShowcase
    assert len(sc.voucherTickets) >= 2
    assert len(sc.marqueeItems) >= 4
    assert sc.aovPairingHint
    assert len(sc.mainProductIds) >= 2
    assert len(sc.boosterProductIds) >= 1

    # WCAG AA >= 4.5:1 contrast check on accent color vs textOnAccent
    ratio = _contrast_ratio(sc.brandHarmonyPalette.accentColor, sc.brandHarmonyPalette.textOnAccent)
    assert ratio >= 4.5

    # Toggleable 4 steps + frozen 7-day baseline snapshot
    assert len(res.steps) == 4
    assert all(s.enabled for s in res.steps)
    assert res.baselineSnapshot.shopMedianAovVnd > 0


def test_playbook_seasonality_fit_and_fefo_skincare_noel():
    gen = SellerPlaybookGenerator()
    now = _now()
    shop = {
        "id": "shop-lrp",
        "name": "La Roche-Posay Chính Hãng",
        "themeColor": "#0284C7",
        "vouchers": [],
    }
    products = [
        {
            "id": "p-b5-winter",
            "shopId": "shop-lrp",
            "shopName": "La Roche-Posay Chính Hãng",
            "category": "SKINCARE",
            "subCategory": "Kem dưỡng",
            "name": "Kem Dưỡng Ẩm Phục Hồi B5+ Mùa Đông",
            "description": "Dưỡng ẩm phục hồi da khô mùa lạnh.",
            "status": "ACTIVE",
            "reviewCount": 14,
            "trustWeightedRating": 4.9,
            "trustScorePercent": 96,
            "variants": [
                {
                    "id": "v-b5",
                    "skuCode": "LRP-B5-40",
                    "attributes": {"volume": "40ml"},
                    "sellingPrice": 350000,
                    "stock": 32,
                    "batchCode": "B5-DEC",
                    "expiryDate": (now + timedelta(days=50)).isoformat(),
                }
            ],
        },
        {
            "id": "p-sunscreen-summer",
            "shopId": "shop-lrp",
            "shopName": "La Roche-Posay Chính Hãng",
            "category": "SKINCARE",
            "subCategory": "Chống nắng",
            "name": "Kem Chống Nắng Kiềm Dầu Mùa Hè",
            "description": "Chống nắng thoáng nhẹ kiểm dầu cho mùa hè.",
            "status": "ACTIVE",
            "reviewCount": 12,
            "trustWeightedRating": 4.8,
            "trustScorePercent": 92,
            "variants": [
                {"id": "v-sun", "skuCode": "LRP-SUN-50", "attributes": {"volume": "50ml"}, "sellingPrice": 420000, "stock": 28}
            ],
        },
    ]

    res_noel = gen.generate_playbook(
        GeneratePlaybookRequest(shopId="shop-lrp", seasonKey="NOEL", enableWebSearch=False),
        injected_shop=shop,
        injected_products=products,
        injected_orders=[],
        injected_reviews=[],
    )
    assert res_noel.seasonalShowcase.brandHarmonyPalette.ornamentStyle == "CLINICAL_FROST"
    by_pid = {t.productId: t for t in res_noel.targetProducts}
    # Winter B5 cream scores strictly higher seasonality fit than Summer sunscreen in NOEL + carries FEFO expiry badge
    assert by_pid["p-b5-winter"].seasonFitScore > by_pid["p-sunscreen-summer"].seasonFitScore
    assert by_pid["p-b5-winter"].isNearExpiryFefo is True
    assert by_pid["p-b5-winter"].expiryBadge is not None
    # FEFO triggers OPTION_B_VELOCITY recommendation for urgent cash recovery
    assert res_noel.selectedOptionKey == "OPTION_B_VELOCITY"


def test_playbook_custom_season_brand_harmony_and_fastapi_route():
    gen = SellerPlaybookGenerator()
    shop, products, orders, reviews = _sample_shop_and_catalog()
    shop["themeColor"] = "#7C3AED"
    shop["vouchers"] = []

    res_custom = gen.generate_playbook(
        GeneratePlaybookRequest(
            shopId="shop-cool-demo",
            seasonKey="CUSTOM",
            customSeasonLabel="Sinh Nhật Shop 12.12",
            customGoalNote="Ưu tiên đẩy áo thun cotton và combo tất",
            enableWebSearch=False,
        ),
        injected_shop=shop,
        injected_products=products,
        injected_orders=orders,
        injected_reviews=reviews,
    )
    assert res_custom.seasonalShowcase.brandHarmonyPalette.accentColor == "#7C3AED"
    assert "SINH NHẬT SHOP 12.12" in res_custom.seasonalShowcase.campaignTitle.upper()
    assert _contrast_ratio("#7C3AED", res_custom.seasonalShowcase.brandHarmonyPalette.textOnAccent) >= 4.5

    # FastAPI endpoint integration smoke test
    client = TestClient(app)
    r = client.post(
        "/api/v1/ai/seller/playbook-generate",
        json={
            "shopId": "aaaa1111-1111-4111-8111-111111111111",
            "seasonKey": "TET",
            "enableWebSearch": False,
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["seasonKey"] == "TET"
    assert len(body["seasonalShowcase"]["voucherTickets"]) >= 2



def test_playbook_seo_research_two_stage_google_search_and_override(monkeypatch):
    from src.harness.llm_client import LlmGenerationResult, gemini_client
    from src.seller_ai.schemas_s5 import PlaybookSeoResearchRequest

    gen = SellerPlaybookGenerator()
    shop, products, orders, reviews = _sample_shop_and_catalog()

    # 1. Verify allowQualityOverride lets seller explicitly include frozen product while keeping Pre-Flight BLOCKED
    all_pids = [p["id"] for p in products]
    res_override = gen.generate_playbook(
        GeneratePlaybookRequest(
            shopId="shop-cool-demo",
            seasonKey="TET",
            productIds=all_pids,
            allowQualityOverride=True,
            enableWebSearch=False,
        ),
        injected_shop=shop,
        injected_products=products,
        injected_orders=orders,
        injected_reviews=reviews,
    )
    override_ids = {t.productId for t in res_override.targetProducts}
    assert "p-bad-hoodie" in override_ids
    check_map = {c.code: c for c in res_override.preFlightChecks}
    assert check_map["QUALITY_BRAKE_BLOCKED"].severity == "BLOCKED"

    # 2. Verify 2-Stage Pipeline: Google Search Grounding -> Gemini Copywriter + Legal/Hard-Spec Guardrails
    monkeypatch.setattr(gemini_client, "is_web_search_available", lambda: True)
    monkeypatch.setattr(
        gemini_client,
        "search_seller_market_brief",
        lambda query, mode="seo_keywords": LlmGenerationResult(
            text=(
                "SEO_KEYWORDS: áo thun nam cotton 220gsm tết 2027, quà tết nam thiết thực, áo khoác giữ nhiệt du xuân\n"
                "- Người mua dịp Tết ưu tiên combo tiết kiệm và chất liệu cotton thoáng mát."
            ),
            web_sources=[{"title": "Shopee Trends VN 2027", "url": "https://shopee.vn/trends-tet-2027"}],
            search_queries=["tu khoa seo thoi trang nam tet 2027"],
        ),
    )
    monkeypatch.setattr(
        gemini_client,
        "generate_with_metadata",
        lambda **kwargs: LlmGenerationResult(
            text=(
                '{"items":['
                '{"productId":"p-gym-tee","seoTitle":"Áo Thun Nam Cotton Compact Tết 2027 Form Chuẩn Quà Tặng Thiết Thực","descriptionPatch":"Ưu đãi Tết 2027 trị dứt điểm mùi hôi với mã COOLTET10, chất liệu cotton thoáng mát.","keywordsUsed":["quà tết nam thiết thực"]},'
                '{"productId":"p-winter-jacket","seoTitle":"Áo Khoác Gió 2 Lớp 999gsm Giữ Nhiệt Du Xuân Tết 2027","descriptionPatch":"Áo khoác du xuân gọn nhẹ, áp dụng mã COOLTET10.","keywordsUsed":["áo khoác giữ nhiệt du xuân"]}'
                ']}'
            )
        ),
    )

    seo_res = gen.research_playbook_seo(
        PlaybookSeoResearchRequest(
            shopId="shop-cool-demo",
            seasonKey="TET",
            productIds=["p-gym-tee", "p-winter-jacket"],
            voucherCode="COOLTET10",
            enableWebSearch=True,
        ),
        injected_products=products,
    )
    assert seo_res.usedGoogleSearch is True
    assert seo_res.usedGeminiCopywriter is True
    assert len(seo_res.trendingKeywords) >= 3
    assert len(seo_res.webSources) == 1
    assert len(seo_res.drafts) == 2

    tee_draft = next(d for d in seo_res.drafts if d.productId == "p-gym-tee")
    # Illegal medical claim ("trị dứt điểm") MUST be sanitized!
    assert "trị dứt điểm" not in tee_draft.proposedDescriptionPatch.lower()
    assert tee_draft.legalClaimsSanitized >= 1

    jacket_draft = next(d for d in seo_res.drafts if d.productId == "p-winter-jacket")
    # Hallucinated hard spec ("999gsm") MUST raise Hard Spec Red Flag!
    assert jacket_draft.touchesHardSpecs is True
    assert jacket_draft.hardSpecWarning is not None

    # 3. Verify FastAPI route `/api/v1/ai/seller/playbook-seo-research`
    client = TestClient(app)
    r = client.post(
        "/api/v1/ai/seller/playbook-seo-research",
        json={
            "shopId": "d1c2c127-e2ce-5ae1-ad04-46d423223564",
            "seasonKey": "TET",
            "productIds": [],
            "voucherCode": "COOLTET10",
            "enableWebSearch": False,
        },
    )
    assert r.status_code == 200
    assert "drafts" in r.json()
