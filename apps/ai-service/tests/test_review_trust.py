import math
from fastapi.testclient import TestClient

from src.main import app

client = TestClient(app)


def test_honest_detailed_review_high_credibility_and_768d_embedding():
    """Scenario 1: Khách mua thật viết chi tiết -> c_i >= 0.85, không bị gắn cờ, vector 768d chuẩn hóa L2."""
    resp = client.post(
        "/api/v1/ai/reviews/evaluate",
        json={
            "text": "Áo vải cotton mềm mát, form rộng mặc size M rất vừa, giao hàng nhanh.",
            "rating": 5,
            "category": "FASHION",
            "existingEmbeddings": [],
            "minutesFromDeliveryToReview": 1440,
            "recentReviewCountLast15m": 1,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["isSuspicious"] is False
    assert data["credibilityWeight"] >= 0.85
    assert data["trustSignals"]["spamProb"] <= 0.15
    assert len(data["aspects"]) >= 1
    assert len(data["clsEmbedding"]) == 768
    norm = math.sqrt(sum(v * v for v in data["clsEmbedding"]))
    assert abs(norm - 1.0) < 0.02
    assert data["suspicionReasons"] == []


def test_honest_short_review_not_falsely_flagged():
    """Scenario 2: Khách thật viết ngắn ('Hàng ổn nha') -> KHÔNG bị phạt oan thành Nghi vấn."""
    resp = client.post(
        "/api/v1/ai/reviews/evaluate",
        json={
            "text": "Hàng ổn nha",
            "rating": 5,
            "category": "FASHION",
            "existingEmbeddings": [],
            "minutesFromDeliveryToReview": 720,
            "recentReviewCountLast15m": 0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["isSuspicious"] is False
    assert data["credibilityWeight"] >= 0.65


def test_semantic_duplicate_seeding_caught_via_768d_cls_embedding():
    """Scenario 3: Seeding trùng ý ngữ nghĩa (truyền clsEmbedding của câu gần nghĩa) -> bắt trùng ý & gắn cờ."""
    r1 = client.post(
        "/api/v1/ai/reviews/evaluate",
        json={
            "text": "Áo vải cotton mát rượi, giao siêu nhanh, mặc cực kỳ vừa form.",
            "rating": 5,
            "category": "FASHION",
        },
    )
    assert r1.status_code == 200
    emb1 = r1.json()["clsEmbedding"]

    # Near-paraphrase seeding + fast review
    r2 = client.post(
        "/api/v1/ai/reviews/evaluate",
        json={
            "text": "Áo vải cotton mát rượi, giao siêu nhanh, mặc cực kỳ vừa form luôn ạ.",
            "rating": 5,
            "category": "FASHION",
            "existingEmbeddings": [emb1],
            "minutesFromDeliveryToReview": 1.0,
            "recentReviewCountLast15m": 6,
        },
    )
    assert r2.status_code == 200
    data2 = r2.json()
    assert data2["trustSignals"]["maxSimilarity"] >= 0.85
    assert data2["trustSignals"]["isBurstReview"] is True
    assert data2["isSuspicious"] is True
    assert data2["credibilityWeight"] <= 0.45
    assert any("trùng lặp" in reason.lower() for reason in data2["suspicionReasons"])


def test_coin_farming_and_contact_spam_strongly_penalized():
    """Scenario 4: Cày xu rác / lặp ký tự / chèn SĐT-Zalo -> spamProb cao, c_i tụt sâu, isSuspicious = True."""
    resp = client.post(
        "/api/v1/ai/reviews/evaluate",
        json={
            "text": "okkkkkkkkkk hinh anh chi mang tinh chat nhan xu, ib zalo 0905123456 tuyen ctv",
            "rating": 5,
            "category": "SKINCARE",
            "minutesFromDeliveryToReview": 0.5,
            "recentReviewCountLast15m": 2,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["isSuspicious"] is True
    assert data["trustSignals"]["spamProb"] >= 0.85
    assert data["credibilityWeight"] <= 0.15
    assert len(data["suspicionReasons"]) >= 2


def test_rating_sentiment_mismatch_with_burst_flagged():
    """Scenario 5: Chấm 5 sao nhưng lời văn chê gay gắt + bão đơn 15 phút -> phát hiện mâu thuẫn & gắn cờ."""
    resp = client.post(
        "/api/v1/ai/reviews/evaluate",
        json={
            "text": "Son khô môi kinh khủng, màu bợt xấu tệ, giao hàng chậm quá thất vọng.",
            "rating": 5,
            "category": "LIPSTICK",
            "minutesFromDeliveryToReview": 1.0,
            "recentReviewCountLast15m": 7,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["trustSignals"]["sentimentRatingMismatch"] is True
    assert data["isSuspicious"] is True
    assert any("mâu thuẫn" in reason.lower() for reason in data["suspicionReasons"])


def test_review_summarize_returns_structured_buyer_digest(monkeypatch):
    """Scenario 6: API /summarize trả về cấu trúc chi tiết (overview, pros, cons, selectionAdvice, verdict)."""
    monkeypatch.setenv("HARNESS_LLM_MODE", "mock")
    resp = client.post(
        "/api/v1/ai/reviews/summarize",
        json={
            "productId": "prod-test-1",
            "productName": "Áo thun cotton nam form regular",
            "category": "FASHION",
            "totalReviews": 6,
            "verifiedReviewCount": 6,
            "suspiciousReviewCount": 0,
            "trustWeightedRating": 4.3,
            "trustScorePercent": 96,
            "wilsonAspectScores": {
                "fabric": {"wilsonScore": 82, "positive": 5, "neutral": 0, "negative": 0},
                "size_fit": {"wilsonScore": 35, "positive": 1, "neutral": 0, "negative": 3},
            },
            "reviews": [
                {
                    "id": "r1",
                    "rating": 5,
                    "content": "Vải cotton dày dặn, mặc rất mát và đứng form, giặt không xù lông.",
                    "skuCode": "Đen, L",
                    "credibilityWeight": 0.96,
                    "isVerifiedPurchase": True,
                    "helpfulCount": 3,
                    "aspects": [{"aspect": "fabric", "sentiment": "POSITIVE"}],
                },
                {
                    "id": "r2",
                    "rating": 3,
                    "content": "Áo đẹp nhưng form hơi ôm ở vai, ai thích rộng nên tăng 1 size nhé.",
                    "skuCode": "Đen, M",
                    "credibilityWeight": 0.94,
                    "isVerifiedPurchase": True,
                    "helpfulCount": 2,
                    "aspects": [{"aspect": "size_fit", "sentiment": "NEGATIVE"}],
                },
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["version"] == 3
    assert data["sourceReviewCount"] == 6
    assert len(data["overview"]) >= 20
    assert len(data["pros"]) >= 1
    assert len(data["cons"]) >= 1
    assert data["selectionAdvice"]["label"]
    assert len(data["selectionAdvice"]["tips"]) >= 1
    assert len(data["verdict"]["buyIf"]) >= 1
    assert len(data["verdict"]["considerIf"]) >= 1
