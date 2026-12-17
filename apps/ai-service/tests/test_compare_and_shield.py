from fastapi.testclient import TestClient

from src.main import app

client = TestClient(app)


def test_sku_shield_warning_when_sensitive_aspect_has_at_least_two_negatives():
    """D-044: >= 2 negative mentions on size_fit (FASHION) -> WARNING shield in plain Vietnamese."""
    resp = client.post(
        "/api/v1/ai/reviews/sku-shield",
        json={
            "category": "FASHION",
            "wilsonAspectScores": {
                "size_fit": {"positive": 1, "neutral": 0, "negative": 3, "wilsonScore": 12.0},
                "fabric": {"positive": 5, "neutral": 0, "negative": 0, "wilsonScore": 56.0},
            },
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    shield = data["skuShield"]
    assert shield is not None
    assert shield["status"] == "WARNING"
    assert shield["affectedAspect"] == "size_fit"
    assert shield["negativeCount"] == 3
    assert "size" in shield["title"].lower()
    # Ensure shopper-friendly copy (no ML/statistics jargon)
    combined = (shield["title"] + " " + shield["message"]).lower()
    assert "wilson" not in combined and "bayesian" not in combined
    assert data["skuShieldHint"] is not None


def test_sku_shield_safe_when_sensitive_aspects_praised_and_low_negatives():
    """D-044: Positive feedback on skincare_effectiveness & <2 negatives -> SAFE green shield."""
    resp = client.post(
        "/api/v1/ai/reviews/sku-shield",
        json={
            "category": "SKINCARE",
            "wilsonAspectScores": {
                "skincare_effectiveness": {
                    "positive": 9,
                    "neutral": 1,
                    "negative": 0,
                    "wilsonScore": 55.6,
                },
                "skin_reaction": {"positive": 3, "neutral": 0, "negative": 1, "wilsonScore": 30.0},
            },
        },
    )
    assert resp.status_code == 200
    shield = resp.json()["skuShield"]
    assert shield is not None
    assert shield["status"] == "SAFE"
    assert shield["affectedAspect"] == "skincare_effectiveness"
    assert shield["positiveCount"] == 9


def test_sku_shield_none_when_no_relevant_reviews():
    resp = client.post(
        "/api/v1/ai/reviews/sku-shield",
        json={"category": "LIPSTICK", "wilsonAspectScores": {}},
    )
    assert resp.status_code == 200
    assert resp.json()["skuShield"] is None
    assert resp.json()["skuShieldHint"] is None


def test_compare_summary_same_category_returns_grounded_verdict_and_highlights():
    """D-043: 2 SKINCARE products -> grounded Vietnamese verdict + highlights without jargon."""
    resp = client.post(
        "/api/v1/ai/harness/compare-summary",
        json={
            "category": "SKINCARE",
            "products": [
                {
                    "id": "p-1",
                    "name": "Kem Dưỡng Phục Hồi La Roche-Posay B5+",
                    "shopName": "La Roche-Posay Chính Hãng",
                    "category": "SKINCARE",
                    "minPrice": 325000,
                    "totalStock": 30,
                    "reviewCount": 25,
                    "trustWeightedRating": 4.08,
                    "rawAvgRating": 4.22,
                    "trustScorePercent": 85,
                    "wilsonAspectScores": {
                        "skincare_effectiveness": {
                            "positive": 9,
                            "neutral": 1,
                            "negative": 0,
                            "wilsonScore": 55.6,
                        }
                    },
                },
                {
                    "id": "p-2",
                    "name": "Gel Rửa Mặt La Roche-Posay Effaclar",
                    "shopName": "La Roche-Posay Chính Hãng",
                    "category": "SKINCARE",
                    "minPrice": 245000,
                    "totalStock": 40,
                    "reviewCount": 14,
                    "trustWeightedRating": 3.83,
                    "rawAvgRating": 3.95,
                    "trustScorePercent": 78,
                    "wilsonAspectScores": {
                        "skin_reaction": {
                            "positive": 1,
                            "neutral": 0,
                            "negative": 2,
                            "wilsonScore": 6.9,
                        }
                    },
                },
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["verdict"]) >= 20
    assert len(data["highlights"]) >= 2
    assert "wilson" not in data["verdict"].lower()
    assert "bayesian" not in data["verdict"].lower()


def test_compare_summary_rejects_cross_category_with_400():
    """D-043: Mixing FASHION and SKINCARE must be strictly rejected with HTTP 400."""
    resp = client.post(
        "/api/v1/ai/harness/compare-summary",
        json={
            "category": "FASHION",
            "products": [
                {
                    "id": "p-fashion",
                    "name": "Áo Thun Coolmate",
                    "category": "FASHION",
                    "minPrice": 149000,
                },
                {
                    "id": "p-skin",
                    "name": "Kem Dưỡng B5+",
                    "category": "SKINCARE",
                    "minPrice": 325000,
                },
            ],
        },
    )
    assert resp.status_code == 400
    assert "cùng ngành" in resp.json()["detail"].lower()
