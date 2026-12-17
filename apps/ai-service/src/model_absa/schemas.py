from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class ProductCategory(str, Enum):
    FASHION = "FASHION"
    LIPSTICK = "LIPSTICK"
    SKINCARE = "SKINCARE"


class SentimentLabel(str, Enum):
    POSITIVE = "POSITIVE"
    NEUTRAL = "NEUTRAL"
    NEGATIVE = "NEGATIVE"


class ABSAAnalyzeRequest(BaseModel):
    text: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="Nội dung đánh giá của khách hàng",
        examples=["Chất vải mềm mát nhưng giao hàng hơi chậm"],
    )
    category: ProductCategory = Field(
        ...,
        description="Ngành hàng của sản phẩm để lọc đúng bộ khía cạnh",
        examples=["FASHION"],
    )


class AspectSentimentItem(BaseModel):
    aspect: str = Field(..., examples=["fabric"])
    sentiment: SentimentLabel = Field(..., examples=["POSITIVE"])
    confidence: float = Field(..., ge=0.0, le=1.0, examples=[0.9982])


class ABSAAnalyzeResponse(BaseModel):
    modelVersion: str = Field(..., examples=["bamibert-absa-v1"])
    category: ProductCategory
    inferenceTimeMs: float = Field(..., ge=0.0)
    backendMode: str = Field(..., examples=["bamibert-torch", "rule-fallback"])
    aspects: List[AspectSentimentItem]


class ModelInventoryResponse(BaseModel):
    modelVersion: str
    checkpointPath: str
    checkpointAvailable: bool
    torchAvailable: bool
    trainedAspects: List[str]
    skincareAugmentedAspects: List[str]
    supportedCategories: List[ProductCategory]
    maxLength: int
    validationScore: Optional[float] = None
