import time
from typing import Optional, Union

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from .schemas import (
    AiVisualCropEmbedResponse,
    VisualBatchEmbedItemResult,
    VisualBatchEmbedRequest,
    VisualBatchEmbedResponse,
)
from .service import MODEL_VERSION, visual_search_service

router = APIRouter(prefix="/api/v1/ai/visual", tags=["Visual Search (YOLOv8n + CLIP)"])

ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/avif",
    "application/octet-stream",
}


@router.post("/crop-embed", response_model=AiVisualCropEmbedResponse)
async def crop_and_embed(
    request: Request,
    image: Optional[Union[UploadFile, str]] = File(default=None),
    imageUrl: Optional[str] = Form(default=None),
) -> AiVisualCropEmbedResponse:
    """
    DAC-22 (`D-041`): 2-step Visual Search encoder.
    Accepts either multipart/form-data (`image` file or `imageUrl`) OR JSON (`{"imageUrl": "..."}`).
    """
    upload_file = image if (image is not None and hasattr(image, "read")) else None
    url_to_use = (imageUrl or "").strip() or None

    # Support application/json callers cleanly in addition to multipart/form-data
    content_type = (request.headers.get("content-type") or "").lower()
    if upload_file is None and not url_to_use and "application/json" in content_type:
        try:
            body = await request.json()
            if isinstance(body, dict):
                url_to_use = (body.get("imageUrl") or "").strip() or None
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"JSON không hợp lệ: {exc}") from exc

    if upload_file is not None:
        if (
            upload_file.content_type
            and upload_file.content_type.lower() not in ALLOWED_CONTENT_TYPES
        ):
            raise HTTPException(
                status_code=400,
                detail=f"Định dạng ảnh không được hỗ trợ: {upload_file.content_type}. Chỉ chấp nhận JPG, PNG, WebP.",
            )
        raw_bytes = await upload_file.read()
        try:
            return visual_search_service.crop_and_embed_bytes(raw_bytes)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    if url_to_use:
        try:
            return visual_search_service.crop_and_embed_url(url_to_use)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    raise HTTPException(
        status_code=400,
        detail="Cần cung cấp file ảnh (`image`) hoặc đường dẫn ảnh (`imageUrl`).",
    )


@router.post("/embed-batch", response_model=VisualBatchEmbedResponse)
def embed_batch(payload: VisualBatchEmbedRequest) -> VisualBatchEmbedResponse:
    """
    DAC-22: Batch URL embedding endpoint for catalog backfill and admin sync.
    """
    t0 = time.perf_counter()
    results = []
    processed = 0
    failed = 0

    for item in payload.items:
        try:
            res = visual_search_service.crop_and_embed_url(item.imageUrl)
            results.append(
                VisualBatchEmbedItemResult(
                    productId=item.productId,
                    ok=True,
                    embedding=res.embedding,
                    detection=res.detection,
                    latencyMs=res.latencyMs,
                )
            )
            processed += 1
        except Exception as exc:
            results.append(
                VisualBatchEmbedItemResult(
                    productId=item.productId,
                    ok=False,
                    error=str(exc),
                )
            )
            failed += 1

    return VisualBatchEmbedResponse(
        modelVersion=MODEL_VERSION,
        processed=processed,
        failed=failed,
        results=results,
        totalLatencyMs=round((time.perf_counter() - t0) * 1000, 2),
    )
