from fastapi.testclient import TestClient

from src.main import app

client = TestClient(app)


def test_health_check():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_absa_model_inventory():
    resp = client.get("/api/v1/ai/absa/models")
    assert resp.status_code == 200
    data = resp.json()
    assert data["modelVersion"] in {"bamibert-skincare50k-v2", "bamibert-absa-v1"}
    assert set(data["supportedCategories"]) == {"FASHION", "LIPSTICK", "SKINCARE"}
    assert data["checkpointAvailable"] is True
    assert len(data["trainedAspects"]) >= 13


def test_absa_analyze_fashion():
    resp = client.post(
        "/api/v1/ai/absa/analyze",
        json={
            "text": "Chất vải mềm mát nhưng giao hàng hơi chậm",
            "category": "FASHION",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["modelVersion"] in {"bamibert-skincare50k-v2", "bamibert-absa-v1"}
    assert data["category"] == "FASHION"
    assert data["inferenceTimeMs"] < 2000.0
    aspects = {item["aspect"]: item for item in data["aspects"]}
    assert "fabric" in aspects
    assert aspects["fabric"]["sentiment"] == "POSITIVE"
    assert "shipping" in aspects
    assert aspects["shipping"]["sentiment"] == "NEGATIVE"
    # Lipstick-only aspect must not leak into FASHION response
    assert "lipstick_texture" not in aspects


def test_absa_analyze_lipstick():
    resp = client.post(
        "/api/v1/ai/absa/analyze",
        json={
            "text": "Màu son đẹp, chất son mịn môi nhưng hơi nhanh trôi",
            "category": "LIPSTICK",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["category"] == "LIPSTICK"
    assert data["inferenceTimeMs"] < 2000.0
    assert len(data["aspects"]) >= 1


def test_absa_analyze_skincare():
    resp = client.post(
        "/api/v1/ai/absa/analyze",
        json={
            "text": "Serum thấm nhanh, cấp ẩm tốt, không kích ứng và đóng gói kỹ",
            "category": "SKINCARE",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["category"] == "SKINCARE"
    assert data["inferenceTimeMs"] < 2000.0
    aspects = {item["aspect"]: item for item in data["aspects"]}
    assert aspects["skincare_texture"]["sentiment"] == "POSITIVE"
    assert aspects["skincare_effectiveness"]["sentiment"] == "POSITIVE"
    assert aspects["skin_reaction"]["sentiment"] == "POSITIVE"
