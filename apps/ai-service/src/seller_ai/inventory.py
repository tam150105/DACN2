from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field


class SkuDemand(BaseModel):
    productId: str = Field(min_length=1)
    variantId: str = Field(min_length=1)
    soldUnits: int = Field(ge=0)
    orderCount: int = Field(ge=0)
    reviewCount: int = Field(ge=0)
    positive: int = Field(ge=0)
    negative: int = Field(ge=0)


class InventoryOptimizeRequest(BaseModel):
    shopId: str = Field(min_length=1)
    days: Literal[14, 30]
    items: list[SkuDemand]


class SkuVelocity(BaseModel):
    productId: str
    variantId: str
    dailyVelocity: float


class InventoryOptimizeResponse(BaseModel):
    shopId: str
    items: list[SkuVelocity]


router = APIRouter()


@router.post("/inventory-sku-velocity", response_model=InventoryOptimizeResponse)
def optimize_inventory(payload: InventoryOptimizeRequest) -> InventoryOptimizeResponse:
    """Estimate demand from shop-scoped metrics supplied by the backend."""
    count = len(payload.items)
    shop_velocity = sum(item.soldUnits for item in payload.items) / (payload.days * count) if count else 0.0
    forecasts = []
    for item in payload.items:
        baseline = item.soldUnits / payload.days
        if item.reviewCount < 5 or item.orderCount < 3:
            velocity = 0.35 * baseline + 0.65 * shop_velocity
        else:
            polarity = (item.positive - item.negative) / max(1, item.positive + item.negative)
            velocity = baseline * (1 + 0.25 * polarity)
        forecasts.append(SkuVelocity(
            productId=item.productId,
            variantId=item.variantId,
            dailyVelocity=velocity,
        ))
    return InventoryOptimizeResponse(shopId=payload.shopId, items=forecasts)
