import io
from fastapi.testclient import TestClient
from PIL import Image

from src.main import app

client = TestClient(app)


def test_concierge_returns_recommended_product_cards_and_followups():
    resp = client.post(
        "/api/v1/ai/harness/chat",
        json={
            "message": "Tìm sản phẩm dưới 350k",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": "concierge-v2-test-1",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["blockedByGuardrail"] is False
    assert isinstance(data["recommendedProducts"], list)
    assert len(data["recommendedProducts"]) >= 1
    card = data["recommendedProducts"][0]
    assert card["id"] and card["name"] and card["minPrice"] <= 350000
    assert isinstance(data["followUpPrompts"], list)
    assert len(data["followUpPrompts"]) >= 1


def test_concierge_in_chat_compare_returns_highlights_and_same_category_cards():
    resp = client.post(
        "/api/v1/ai/harness/chat",
        json={
            "message": "So sánh 2 mẫu sản phẩm hàng đầu giúp mình",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": "concierge-v2-test-2",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["blockedByGuardrail"] is False
    assert len(data["compareHighlights"]) >= 1
    assert len(data["recommendedProducts"]) >= 2
    cats = {c["category"] for c in data["recommendedProducts"]}
    assert len(cats) == 1


def test_concierge_visual_chat_accepts_uploaded_image_and_returns_detection():
    img = Image.new("RGB", (224, 224), color=(180, 60, 80))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    resp = client.post(
        "/api/v1/ai/harness/visual-chat",
        files={"image": ("query.png", buf.getvalue(), "image/png")},
        data={
            "message": "Tìm giúp mình sản phẩm giống ảnh này",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": "concierge-v2-visual-1",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["blockedByGuardrail"] is False
    assert data["visualDetection"] is not None
    assert len(data["visualDetection"]["bbox"]) == 4
    assert isinstance(data["followUpPrompts"], list)


def test_concierge_multiturn_compare_uses_previous_turn_products():
    """Turn 1 recommends FASHION items; Turn 2 follow-up 'So sánh 2 mẫu hàng đầu này giúp mình' must compare those exact 2 items."""
    sid = "concierge-v2-multiturn-cmp"
    r1 = client.post(
        "/api/v1/ai/harness/chat",
        json={
            "message": "Tìm đồ thời trang dưới 600k",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": sid,
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    cards1 = d1["recommendedProducts"]
    assert len(cards1) >= 2
    expected_ids = [cards1[0]["id"], cards1[1]["id"]]

    r2 = client.post(
        "/api/v1/ai/harness/chat",
        json={
            "message": "So sánh 2 mẫu hàng đầu này giúp mình",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": sid,
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["blockedByGuardrail"] is False
    assert len(d2["compareHighlights"]) >= 1
    actual_ids = [c["id"] for c in d2["recommendedProducts"]]
    assert actual_ids == expected_ids


def test_concierge_query_understanding_gift_and_variant_options():
    """Everyday query 'tặng quà bạn gái dưới 200k' returns beauty items with selectable variants (no underwear/gift bags)."""
    resp = client.post(
        "/api/v1/ai/harness/chat",
        json={
            "message": "Tặng quà bạn gái dưới 200k",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": "concierge-v2-gift-test",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["blockedByGuardrail"] is False
    cards = data["recommendedProducts"]
    assert len(cards) >= 1
    assert all(c["minPrice"] <= 200000 for c in cards)
    assert all("quần lót" not in c["name"].lower() and "túi giấy" not in c["name"].lower() for c in cards)
    assert isinstance(cards[0].get("variants"), list)
    assert len(cards[0]["variants"]) >= 1


def test_concierge_vague_prompt_triggers_clarification_with_chips():
    resp = client.post(
        "/api/v1/ai/harness/chat",
        json={
            "message": "tư vấn giúp mình",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": "concierge-v2-clarify-test",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["llmUsed"] == "clarification-engine"
    assert len(data["followUpPrompts"]) >= 2


def test_concierge_sse_streaming_endpoint_emits_status_meta_delta_done():
    with client.stream(
        "POST",
        "/api/v1/ai/harness/chat/stream",
        json={
            "message": "tư vấn giúp mình",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": "concierge-v2-sse-test",
        },
    ) as resp:
        assert resp.status_code == 200
        assert "text/event-stream" in resp.headers.get("content-type", "")
        raw = "".join(resp.iter_text())
    assert "event: status" in raw
    assert "event: meta" in raw
    assert "event: delta" in raw
    assert "event: done" in raw


def test_concierge_travel_occasion_with_budget_and_body_measurements():
    """Real-world travel + budget + height/weight query must return grounded warm outfit cards <= 800k."""
    resp = client.post(
        "/api/v1/ai/harness/chat",
        json={
            "message": "Cuối tuần mình đi Đà Lạt 2 ngày, ngân sách 800k, mình cao 1m65 nặng 55kg",
            "contextScope": "PLATFORM_WIDE",
            "sessionId": "concierge-v2-dalat-test",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["blockedByGuardrail"] is False
    assert data["llmUsed"] != "empty-rag-shortcircuit"
    cards = data["recommendedProducts"]
    assert len(cards) >= 2
    assert all(c["minPrice"] <= 800000 for c in cards)
    forbidden = ("túi giấy", "quần lót", "sịp", "bé gái", "bé trai")
    assert all(not any(b in c["name"].lower() for b in forbidden) for c in cards)


def test_body_measurements_price_ruoi_and_numeric_grounding_edge_cases():
    from src.harness.guardrails import verify_numeric_grounding
    from src.harness.query_understanding import extract_body_measurements
    from src.harness.tools_rag import extract_price_bounds

    profile = extract_body_measurements("mình cao 1m65 nặng 55kg")
    assert profile is not None
    assert profile["heightCm"] == 165
    assert profile["weightKg"] == 55
    assert profile["isAdult"] is True
    assert "M" in profile["referenceSizeAdvice"]

    assert extract_price_bounds("ngân sách 1 triệu rưỡi") == (None, 1_500_000)
    assert extract_price_bounds("tầm 1tr2") == (None, 1_200_000)

    facts = {
        "intent": "WEB_ADVISORY_HYBRID",
        "products": [
            {"name": "Áo Sweater", "variants": [{"sellingPrice": 316800}]},
            {"name": "Quần Jeans", "variants": [{"sellingPrice": 332640}]},
        ],
    }
    # Must NOT confuse '2 đêm' with '2đ', and MUST accept exact sum 649.440đ + user's 1.500.000đ budget
    assert (
        verify_numeric_grounding(
            "Chuyến đi 2 đêm chọn Áo Sweater 316.800đ + Quần Jeans 332.640đ (tổng 649.440đ, vừa ngân sách 1.500.000đ).",
            facts,
            "Đi Đà Lạt 2 đêm ngân sách 1 triệu rưỡi",
        )
        is True
    )
    # Still blocks hallucinated price
    assert (
        verify_numeric_grounding(
            "Áo đang xả kho chỉ còn 99.000đ.",
            facts,
            "Đi Đà Lạt 2 đêm ngân sách 1 triệu rưỡi",
        )
        is False
    )


def test_countdown_outfit_query_returns_in_stock_clothing_not_hair_clips():
    """Regression: 'pháo hoa' + 'phối cho tôi bộ áo quần đi xem countdown' must NOT match hair clips or out-of-stock SKUs."""
    from src.harness.query_understanding import analyze_shopping_query

    msg = (
        "31/12 tôi có về Đồng Hới,Quảng Trị xem countdown bắn pháo hoa và xem "
        "Jack/J97 trình diễn ca nhạc. phối cho tôi bộ áo quần đi xem countdown"
    )
    hints = analyze_shopping_query(msg)
    assert hints.is_outfit_mix is True
    assert hints.needs_web_search is True
    assert "FASHION" in hints.preferred_categories
    assert "kẹp tóc" in hints.avoid_keywords

    resp = client.post(
        "/api/v1/ai/harness/chat",
        json={
            "message": msg,
            "contextScope": "PLATFORM_WIDE",
            "sessionId": "concierge-v2-countdown-regression",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["blockedByGuardrail"] is False
    cards = data["recommendedProducts"]
    assert len(cards) >= 2
    hair_words = ("kẹp tóc", "càng cua", "trâm cài", "quấn tóc", "phụ kiện tóc")
    assert all(c["totalStock"] > 0 for c in cards)
    assert all(not any(w in c["name"].lower() for w in hair_words) for c in cards)
