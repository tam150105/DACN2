import asyncio

from httpx import ASGITransport, AsyncClient

from src.main import app


def test_inventory_optimize_smooths_cold_skus_and_applies_sentiment_to_warm_skus():
    url = "/api/v1/ai/seller/inventory-sku-velocity"
    payload = {
        "shopId": "shop-a",
        "days": 14,
        "items": [
            {"productId": "prod", "variantId": "warm", "soldUnits": 28,
             "orderCount": 3, "reviewCount": 5, "positive": 5, "negative": 0},
            {"productId": "prod", "variantId": "cold", "soldUnits": 0,
             "orderCount": 2, "reviewCount": 9, "positive": 0, "negative": 9},
        ],
    }
    async def check():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            result = await client.post(url, json=payload)
            assert result.status_code == 200
            assert result.json() == {
                "shopId": "shop-a",
                "items": [
                    {"productId": "prod", "variantId": "warm", "dailyVelocity": 2.5},
                    {"productId": "prod", "variantId": "cold", "dailyVelocity": 0.65},
                ],
            }
            invalid = await client.post(url, json={**payload, "days": 15})
            assert invalid.status_code == 422

    asyncio.run(check())
