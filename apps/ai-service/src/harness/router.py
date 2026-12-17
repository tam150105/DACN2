import asyncio
import json
import re
from typing import AsyncGenerator, List, Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from .compare_service import (
    CompareSummaryRequest,
    CompareSummaryResponse,
    generate_compare_summary,
)
from .orchestrator import orchestrator
from .schemas import (
    ContextScope,
    HarnessChatRequest,
    HarnessChatResponse,
    VirtualTryOnResultDto,
)
from .tryon_service import virtual_tryon_service

router = APIRouter(prefix="/api/v1/ai/harness", tags=["AI Harness 7 Layers (D-027..D-029)"])


def _chunk_reply_for_streaming(reply: str) -> List[str]:
    """
    Splits a verified reply into smooth visual streaming chunks while keeping inline
    `[[CARD:n]]` markers and Markdown comparison table rows atomic so cards and tables
    pop in cleanly without flicker.
    """
    if not reply:
        return []
    chunks: List[str] = []
    lines = reply.splitlines(keepends=True)
    for line in lines:
        stripped = line.strip()
        if (
            stripped.startswith("|")
            or re.match(r"^\[\[CARD\s*:\s*\d+\]\]$", stripped, re.IGNORECASE)
            or len(line) <= 22
        ):
            chunks.append(line)
            continue
        words = re.findall(r"\S+\s*", line)
        buf = ""
        for w in words:
            if len(buf) + len(w) > 22 and buf:
                chunks.append(buf)
                buf = w
            else:
                buf += w
        if buf:
            chunks.append(buf)
    return chunks


def _sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post(
    "/chat",
    response_model=HarnessChatResponse,
    summary="Chatbot AI có bộ khung kiểm soát an toàn 7 lớp",
)
def harness_chat(payload: HarnessChatRequest) -> HarnessChatResponse:
    return orchestrator.handle_chat(payload)


@router.post(
    "/chat/stream",
    summary="Streaming SSE Chatbot AI: hiển thị tiến trình tra cứu thời gian thực & gõ chữ mượt",
)
async def harness_chat_stream(payload: HarnessChatRequest) -> StreamingResponse:
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    def _on_progress(step: str, label: str) -> None:
        loop.call_soon_threadsafe(
            queue.put_nowait, ("status", {"step": step, "label": label})
        )

    async def _worker() -> None:
        try:
            res = await asyncio.to_thread(
                orchestrator.handle_chat, payload, _on_progress
            )
            await queue.put(("result", res))
        except HTTPException as exc:
            await queue.put(("error", {"status": exc.status_code, "detail": str(exc.detail)}))
        except Exception as exc:
            await queue.put(("error", {"status": 500, "detail": str(exc)}))

    async def event_generator() -> AsyncGenerator[str, None]:
        worker_task = asyncio.create_task(_worker())
        try:
            while True:
                kind, item = await queue.get()
                if kind == "status":
                    yield _sse_event("status", item)
                elif kind == "error":
                    yield _sse_event("error", item)
                    break
                elif kind == "result":
                    res: HarnessChatResponse = item
                    meta_payload = res.model_dump()
                    full_reply = str(meta_payload.pop("reply", ""))
                    yield _sse_event("meta", meta_payload)
                    for piece in _chunk_reply_for_streaming(full_reply):
                        yield _sse_event("delta", {"text": piece})
                        await asyncio.sleep(0.014)
                    yield _sse_event("done", {"traceId": res.traceId})
                    break
        finally:
            if not worker_task.done():
                worker_task.cancel()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post(
    "/visual-chat",
    response_model=HarnessChatResponse,
    summary="Trợ lý Mua sắm Đa phương thức: gửi ảnh sản phẩm tìm mẫu tương tự & tư vấn ngay trong chat",
)
async def harness_visual_chat(
    image: UploadFile = File(...),
    message: str = Form(default="Tìm giúp mình sản phẩm giống ảnh này"),
    contextScope: ContextScope = Form(default=ContextScope.PLATFORM_WIDE),
    shopId: Optional[str] = Form(default=None),
    productId: Optional[str] = Form(default=None),
    sessionId: Optional[str] = Form(default=None),
) -> HarnessChatResponse:
    raw_bytes = await image.read()
    try:
        return orchestrator.handle_visual_chat(
            image_bytes=raw_bytes,
            message=message,
            context_scope=contextScope,
            shop_id=shopId,
            product_id=productId,
            session_id=sessionId,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post(
    "/compare-summary",
    response_model=CompareSummaryResponse,
    summary="DAC-23 (D-043): Chốt kèo so sánh 2–3 sản phẩm cùng ngành grounded theo dữ liệu thật",
)
def harness_compare_summary(payload: CompareSummaryRequest) -> CompareSummaryResponse:
    return generate_compare_summary(payload)


@router.post(
    "/try-on",
    response_model=VirtualTryOnResultDto,
    summary="Phòng Thử Đồ AI (FASHION): Gen ảnh mặc thử 1 món, phối bộ 2–3 món, thử lên ảnh cá nhân (RAM-only) hoặc so sánh song song A vs B",
)
async def harness_virtual_try_on(
    productIds: str = Form(..., description='JSON array các productId (1–3 SP FASHION), vd: ["id1","id2"]'),
    mode: str = Form(default="OUTFIT"),
    gender: str = Form(default="UNISEX"),
    heightCm: int = Form(default=170),
    weightKg: int = Form(default=60),
    scene: str = Form(default="STUDIO"),
    customNote: Optional[str] = Form(default=None),
    personImage: Optional[UploadFile] = File(default=None),
) -> VirtualTryOnResultDto:
    try:
        parsed_ids = json.loads(productIds)
        if not isinstance(parsed_ids, list):
            raise ValueError("productIds phải là mảng JSON hợp lệ.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"productIds không hợp lệ: {exc}") from exc

    person_bytes: Optional[bytes] = None
    if personImage is not None:
        person_bytes = await personImage.read()
        if not person_bytes:
            person_bytes = None

    try:
        return await asyncio.to_thread(
            virtual_tryon_service.generate_tryon,
            product_ids=[str(x) for x in parsed_ids],
            mode=mode,
            gender=gender,
            height_cm=heightCm,
            weight_kg=weightKg,
            scene=scene,
            person_image_bytes=person_bytes,
            custom_note=customNote,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
