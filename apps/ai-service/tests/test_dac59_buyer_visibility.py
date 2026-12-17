from types import SimpleNamespace

import pytest

from src.harness.llm_client import gemini_client
from src.harness.memory import session_memory
from src.harness.orchestrator import HarnessOrchestrator
from src.harness.schemas import ContextScope, HarnessChatRequest
from src.harness.tools_rag import FALLBACK_PRODUCTS, FALLBACK_SHOPS, catalog_rag_tools
from src.visual_search.service import visual_search_service


# Reuse one seed ID so an accidental fallback can leak a suspended Atlas product.
SHOP_A = FALLBACK_SHOPS[0]["id"]
SHOP_B = FALLBACK_SHOPS[1]["id"]
TARGET = FALLBACK_PRODUCTS[0]["id"]
SIBLING = "product-sibling"
SELLER_HIDDEN = "product-seller-hidden"
OTHER_SHOP = "product-other-shop"
TARGET_NAME = FALLBACK_PRODUCTS[0]["name"]


class FakeCollection:
    def __init__(self, rows):
        self.rows = rows

    def find(self, query, projection=None):
        for row in self.rows.values():
            for field, condition in query.items():
                if isinstance(condition, dict):
                    if "$in" in condition and row.get(field) not in condition["$in"]:
                        break
                    if "$exists" in condition and (field in row) != condition["$exists"]:
                        break
                    if "$ne" in condition and row.get(field) == condition["$ne"]:
                        break
                elif row.get(field) != condition:
                    break
            else:
                if projection is None:
                    yield dict(row)
                else:
                    yield {key: row[key] for key in {"_id", *projection} if key in row}


@pytest.fixture
def catalog(monkeypatch):
    shops = {
        shop["_id"]: shop for shop in (
            {"_id": SHOP_A, "status": "ACTIVE", "name": "Shop A"},
            {"_id": SHOP_B, "status": "ACTIVE", "name": "Shop B"},
        )
    }
    products = {}
    for product_id, shop_id, name, status in (
        (TARGET, SHOP_A, TARGET_NAME, "ACTIVE"),
        (SIBLING, SHOP_A, "Áo Thun Cotton Mẫu B", "ACTIVE"),
        (SELLER_HIDDEN, SHOP_A, "Áo Thun Cotton Seller đã ẩn", "INACTIVE"),
        (OTHER_SHOP, SHOP_B, "Áo Thun Cotton Shop B", "ACTIVE"),
    ):
        products[product_id] = {
            "_id": product_id,
            "shopId": shop_id,
            "shopName": shops[shop_id]["name"],
            "name": name,
            "status": status,
            "category": "FASHION",
            "visualEmbedding": [1.0, 0.0],
            "variants": [],
        }
    monkeypatch.setattr(
        catalog_rag_tools, "_get_db",
        lambda: {"shops": FakeCollection(shops), "products": FakeCollection(products)},
    )
    monkeypatch.setattr(gemini_client, "is_web_search_available", lambda: False)
    monkeypatch.setattr(
        HarnessOrchestrator, "_compose_with_llm",
        staticmethod(lambda **kwargs: (kwargs["fallback_reply"], "template-fallback")),
    )
    monkeypatch.setattr(
        visual_search_service, "crop_and_embed_bytes",
        lambda _: SimpleNamespace(embedding=[1.0, 0.0], modelVersion="mock-clip", detection=None),
    )
    session_memory.clear()
    yield shops, products
    session_memory.clear()


def _assert_visible_products(products, expected):
    tools = catalog_rag_tools
    assert {p["id"] for p in tools.search_public_products("áo thun cotton")} == expected
    assert {p["id"] for p in tools.search_by_planner_hints("", ["FASHION"], ["cotton"])} == expected
    assert {p["id"] for _, p in tools.search_by_visual_embedding([1.0, 0.0])} == expected
    assert {pid for pid in products if tools.get_product_by_id(pid)} == expected
    assert tools.get_public_product_ids(set(products), SHOP_A) == expected - {OTHER_SHOP}


def test_locked_shop_disappears_from_buyer_ai(catalog):
    shops, products = catalog
    _assert_visible_products(products, {TARGET, SIBLING, OTHER_SHOP})
    shops[SHOP_A]["adminRestricted"] = True
    _assert_visible_products(products, {OTHER_SHOP})

    harness = HarnessOrchestrator()
    response = harness.handle_chat(HarnessChatRequest(
        contextScope=ContextScope.SHOP_SCOPED, shopId=SHOP_A, message="Shop có mẫu áo thun nào?",
    ))
    assert "Gian hàng này hiện không khả dụng" in response.reply
    assert not response.recommendedProducts and not response.citations
    image_response = harness.handle_visual_chat(
        image_bytes=b"test", message="Tìm áo giống ảnh", context_scope=ContextScope.PLATFORM_WIDE,
    )
    assert {card.id for card in image_response.recommendedProducts} == {OTHER_SHOP}


def test_admin_removed_product_stays_out_of_followup_comparison(catalog, monkeypatch):
    _, products = catalog
    harness = HarnessOrchestrator()
    request = {
        "contextScope": ContextScope.PLATFORM_WIDE,
        "sessionId": "dac59-compare",
    }
    first = harness.handle_chat(HarnessChatRequest(message="Tìm áo thun cotton", **request))
    assert {card.id for card in first.recommendedProducts} == {TARGET, SIBLING, OTHER_SHOP}
    assert TARGET_NAME in first.reply

    products[TARGET]["adminRestricted"] = True
    _assert_visible_products(products, {SIBLING, OTHER_SHOP})
    direct = harness.handle_chat(HarnessChatRequest(
        message="Sản phẩm này có tốt không?", productId=TARGET, **request,
    ))
    assert "Sản phẩm này hiện không khả dụng" in direct.reply
    assert not direct.recommendedProducts and not direct.citations

    histories = []

    def compose(**kwargs):
        histories.append(kwargs["history"])
        return kwargs["fallback_reply"], "template-fallback"

    monkeypatch.setattr(harness, "_compose_with_llm", compose)
    comparison = harness.handle_chat(HarnessChatRequest(message="So sánh 2 mẫu đầu", **request))
    assert {card.id for card in comparison.recommendedProducts} == {SIBLING, OTHER_SHOP}
    assert TARGET_NAME not in comparison.reply
    assert all(TARGET not in citation for citation in comparison.citations)
    assert histories == [[]]


def test_reopening_respects_seller_hidden_and_each_admin_restriction(catalog):
    shops, products = catalog
    shops[SHOP_A]["adminRestricted"] = True
    products[TARGET]["adminRestricted"] = True
    products[SELLER_HIDDEN]["adminRestricted"] = True
    _assert_visible_products(products, {OTHER_SHOP})

    shops[SHOP_A]["adminRestricted"] = False
    _assert_visible_products(products, {SIBLING, OTHER_SHOP})
    products[TARGET]["adminRestricted"] = False
    products[SELLER_HIDDEN]["adminRestricted"] = False
    _assert_visible_products(products, {TARGET, SIBLING, OTHER_SHOP})
    assert products[SELLER_HIDDEN]["status"] == "INACTIVE"


def test_configured_catalog_outage_does_not_show_demo_products(monkeypatch):
    monkeypatch.setenv("HARNESS_OFFLINE", "false")
    monkeypatch.setenv("ENABLE_DB", "true")
    monkeypatch.setenv("MONGODB_URI", "mongodb://example.invalid/dacn2")
    monkeypatch.setattr(catalog_rag_tools, "_get_db", lambda: None)

    assert catalog_rag_tools.get_product_by_id(TARGET) is None
    assert catalog_rag_tools.get_shop_info(SHOP_A) is None
    assert catalog_rag_tools.search_public_products("") == []
