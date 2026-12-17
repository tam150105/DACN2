from typing import List, Literal, Optional
from pydantic import BaseModel, Field

CropMode = Literal["YOLO_BBOX", "FULL_IMAGE_FALLBACK"]


class VisualDetectionDto(BaseModel):
    cropMode: CropMode
    detectedLabel: Optional[str] = None
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    bbox: List[float] = Field(
        ...,
        min_length=4,
        max_length=4,
        description="Normalized [x1, y1, x2, y2] coordinates in [0.0, 1.0].",
    )


class AiVisualCropEmbedResponse(BaseModel):
    modelVersion: str = "yolov8n+clip-vit-base-patch32"
    embedding: List[float] = Field(..., min_length=512, max_length=512)
    detection: VisualDetectionDto
    latencyMs: float = Field(..., ge=0.0)


class VisualBatchEmbedItemRequest(BaseModel):
    productId: str = Field(..., min_length=1)
    imageUrl: str = Field(..., min_length=8)


class VisualBatchEmbedRequest(BaseModel):
    items: List[VisualBatchEmbedItemRequest] = Field(..., min_length=1, max_length=100)


class VisualBatchEmbedItemResult(BaseModel):
    productId: str
    ok: bool
    embedding: Optional[List[float]] = None
    detection: Optional[VisualDetectionDto] = None
    error: Optional[str] = None
    latencyMs: float = 0.0


class VisualBatchEmbedResponse(BaseModel):
    modelVersion: str = "yolov8n+clip-vit-base-patch32"
    processed: int
    failed: int
    results: List[VisualBatchEmbedItemResult]
    totalLatencyMs: float
