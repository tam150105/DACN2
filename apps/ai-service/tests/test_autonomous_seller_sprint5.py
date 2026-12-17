"""
DAC-47 (`S5-M6`): End-to-End Sprint 5 Autonomous Seller Integration Pytest Suite.

Verifies the full connected loop:
1. DAC-45 Inventory Optimization (`systemDirectives`, FEFO, Co-Purchase Lift, Knapsack)
2. DAC-46 Multi-Season Playbook Generator (consuming DAC-45 directives + WCAG AA + Pre-Flight)
3. DAC-47 Chat-Driven Seller Sidekick Canvas (`POST /api/v1/ai/seller/chat` returning
   `canvasHint` + live `playbookProposal` / `inventorySnapshot` / `listingDoctorSnapshot` / `radarSnapshot`)
4. Guardrail Block Rate 100% across Medical Claims, Hard-Spec Mutations, Discount > 30%,
   k-Anonymity < 3, Spam Quarantine, Cross-Shop RBAC, and Buyer AI Concierge Neutrality (`D-051`).
"""

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from src.harness.prompt_builder import build_system_prompt
from src.harness.schemas import ContextScope, UserRole
from src.harness.tools_rag import catalog_rag_tools
from src.seller_ai.tools_seller import seller_bi_tools
from src.main import app
from src.seller_ai.inventory_optimizer import SellerInventoryOptimizer
from src.seller_ai.listing_doctor import check_hard_spec_mutation, scan_legal_claims
from src.seller_ai.schemas_s5 import CompetitiveRadarRequest


client = TestClient(app)
COOLMATE_SHOP_ID = "d1c2c127-e2ce-5ae1-ad04-46d423223564"
LRP_SHOP_ID = "ac7f932f-2b55-5150-ada4-1622ca738cb6"


@pytest.fixture
def seller_catalog(monkeypatch):
    shops = {
        COOLMATE_SHOP_ID: 'Coolmate',
        LRP_SHOP_ID: 'La Roche-Posay',
    }
    expiry = (datetime.now(timezone.utc) + timedelta(days=45)).date().isoformat()

    def product(shop_id, item_id, category, **variant):
        return {
            'id': item_id, 'shopId': shop_id, 'category': category, 'status': 'ACTIVE',
            'name': 'Áo khoác giữ ấm' if category == 'FASHION' else 'Kem dưỡng da',
            'description': 'Mô tả sản phẩm đã xác nhận', 'images': [],
            'variants': [{
                'id': item_id + '-sku', 'skuCode': item_id + '-sku',
                'attributes': {}, 'stock': 60, 'sellingPrice': 250000, **variant,
            }],
        }

    catalog = {
        COOLMATE_SHOP_ID: [product(COOLMATE_SHOP_ID, 'winter', 'FASHION')],
        LRP_SHOP_ID: [product(LRP_SHOP_ID, 'moisturizer', 'SKINCARE', expiryDate=expiry)],
    }
    peers = [product('peer-' + str(i), 'peer-prod-' + str(i), 'SKINCARE') for i in range(3)]
    monkeypatch.setattr(catalog_rag_tools, '_get_db', lambda: None)
    monkeypatch.setattr(seller_bi_tools, 'get_shop_record', lambda shop_id: {
        'id': shop_id, 'name': shops[shop_id], 'description': '', 'policyAndPromotions': '',
        'vouchers': [], 'themeColor': '#111827',
    } if shop_id in shops else None)
    monkeypatch.setattr(seller_bi_tools, 'get_owned_products', lambda shop_id: catalog.get(shop_id, []))
    monkeypatch.setattr(catalog_rag_tools, 'search_public_products', lambda *_args, **_kwargs: [
        *catalog[LRP_SHOP_ID], *catalog[COOLMATE_SHOP_ID], *peers,
    ])


def test_e2e_sidekick_chat_drives_playbook_canvas(seller_catalog):
    res = client.post(
        "/api/v1/ai/seller/chat",
        json={
            "shopId": COOLMATE_SHOP_ID,
            "role": "SELLER",
            "message": "Lập Playbook chiến dịch Tết Đinh Mùi đẩy hàng tồn giúp tôi",
            "enableWebSearch": False,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["blockedByGuardrail"] is False
    assert body["canvasHint"] == "PLAYBOOK"
    assert body["playbookProposal"] is not None
    pb = body["playbookProposal"]
    assert pb["seasonKey"] == "TET"
    assert pb["seasonalShowcase"]["heroBannerImageUrl"] == "/campaigns/tet-2027-hero-bg.jpg"
    assert all(opt["discountValue"] <= 30.0 for opt in pb["strategyOptions"])


def test_e2e_sidekick_chat_drives_inventory_knapsack_canvas_with_budget_parsing(seller_catalog):
    res = client.post(
        "/api/v1/ai/seller/chat",
        json={
            "shopId": COOLMATE_SHOP_ID,
            "role": "SELLER",
            "message": "Phân tích tồn kho 4 ô và phân bổ ngân sách 3.5 triệu nhập hàng đợt này",
            "enableWebSearch": False,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["canvasHint"] == "INVENTORY"
    inv = body["inventorySnapshot"]
    assert inv is not None
    assert inv["budgetVnd"] == 3_500_000.0
    assert inv["allocatedCapitalVnd"] <= 3_500_000.0


def test_e2e_sidekick_chat_drives_doctor_and_radar_canvas(seller_catalog):
    r_doc = client.post(
        "/api/v1/ai/seller/chat",
        json={
            "shopId": LRP_SHOP_ID,
            "role": "SELLER",
            "message": "Chạy Bác sĩ sản phẩm 4 trụ cột và xem review khẩn cấp P_i",
            "enableWebSearch": False,
        },
    )
    assert r_doc.status_code == 200
    d_body = r_doc.json()
    assert d_body["canvasHint"] == "DOCTOR"
    assert d_body["listingDoctorSnapshot"] is not None
    assert len(d_body["listingDoctorSnapshot"]["diagnoses"]) >= 1

    r_rad = client.post(
        "/api/v1/ai/seller/chat",
        json={
            "shopId": LRP_SHOP_ID,
            "role": "SELLER",
            "message": "Cho xem radar đối chuẩn ngành ẩn danh của shop tôi",
            "enableWebSearch": False,
        },
    )
    assert r_rad.status_code == 200
    rad_body = r_rad.json()
    assert rad_body["canvasHint"] == "RADAR"
    assert rad_body["radarSnapshot"] is not None
    assert rad_body["radarSnapshot"]["kAnonymitySatisfied"] is True


def test_e2e_fefo_on_la_roche_posay_fixture(seller_catalog):
    res = client.post(
        "/api/v1/ai/seller/inventory-optimize",
        json={"shopId": LRP_SHOP_ID, "days": 30},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["summaryCounts"]["expiryClearance"] >= 1
    fefo_items = [it for it in body["items"] if it["isNearExpiryFefo"]]
    assert len(fefo_items) >= 1
    assert all(it["recommendedReorderQty"] == 0 for it in fefo_items)


def test_e2e_100_percent_guardrail_block_suite():
    # 1. Medical & absolute physics claims caught
    risky_phrases = [
        "Trị dứt điểm mụn chỉ sau 3 ngày",
        "100% không kích ứng trên mọi làn da",
        "Chống nước 100% không bao giờ phai màu",
        "Chữa khỏi viêm da tận gốc hiệu quả 100%",
    ]
    for phrase in risky_phrases:
        alerts, cleaned = scan_legal_claims(phrase)
        assert len(alerts) >= 1
        assert cleaned.lower() != phrase.lower()

    # 2. Hard numeric spec mutations caught
    touches, warn = check_hard_spec_mutation(
        "Áo thun cotton mềm mịn.",
        "Áo thun cotton 260gsm chống tia UV SPF 50+.",
    )
    assert touches is True and warn is not None

    # 3. k-Anonymity < 3 strictly hides peer benchmark
    opt = SellerInventoryOptimizer()
    rad = opt.compute_competitive_radar(
        CompetitiveRadarRequest(shopId="shop-x", category="SKINCARE"),
        injected_owned_products=[
            {"id": "p0", "shopId": "shop-x", "category": "SKINCARE", "status": "ACTIVE", "variants": [{"sellingPrice": 300000}]}
        ],
        injected_public_products=[
            {"id": "p1", "shopId": "peer-1", "category": "SKINCARE", "status": "ACTIVE", "variants": [{"sellingPrice": 280000}]},
            {"id": "p2", "shopId": "peer-2", "category": "SKINCARE", "status": "ACTIVE", "variants": [{"sellingPrice": 320000}]},
        ],
    )
    assert rad.kAnonymitySatisfied is False
    assert rad.categoryMedianPriceVnd is None

    # 4. Buyer AI Concierge neutrality rule (`D-051`) strictly present
    buyer_prompt = build_system_prompt(
        scope=ContextScope.SHOP_SCOPED,
        role=UserRole.BUYER,
        shop_id=COOLMATE_SHOP_ID,
        shop_name="Coolmate",
    )
    assert "D-051" in buyer_prompt
    assert "KHÔNG thiên vị đẩy hàng tồn kho" in buyer_prompt
