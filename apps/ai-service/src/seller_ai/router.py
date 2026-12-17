import asyncio
import json
import re
from typing import AsyncGenerator, List, Optional

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse

from .inventory import router as inventory_router
from .inventory_optimizer import seller_inventory_optimizer
from .listing_doctor import seller_listing_doctor
from .playbook_generator import seller_playbook_generator
from .schemas import (
    SellerActiveTab,
    SellerDecorationSuggestRequest,
    SellerDecorationSuggestResponse,
    SellerMentionsResponse,
    SellerPulseResponse,
    SellerReplyDraftRequest,
    SellerReplyDraftResponse,
    SellerSidekickChatRequest,
    SellerSidekickChatResponse,
    SnapToListingResponse,
)
from .schemas_s5 import (
    ActionProposalDto,
    CompetitiveRadarRequest,
    CompetitiveRadarResponse,
    GeneratePlaybookRequest,
    InventoryOptimizeRequest,
    ListingDoctorRequest,
    PlaybookSeoResearchRequest,
    PlaybookSeoResearchResponse,
    ReviewPriorityRequest,
    ReviewPriorityResponse,
    SellerAiInventoryResponse,
    SellerListingDoctorResponse,
    WhatIfSimulationRequest,
    WhatIfSimulationResponse,
)
from .service import seller_sidekick_service
from .snap_listing import run_snap_to_seo_listing

router = APIRouter(
    prefix="/api/v1/ai/seller",
    tags=["Seller Sidekick VIP, Inventory Intelligence & Listing Doctor (DAC-35 / DAC-45)"],
)
router.include_router(inventory_router)

ALLOWED_IMAGE_MIMES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def _sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _chunk_seller_reply(reply: str) -> List[str]:
    if not reply:
        return []
    chunks: List[str] = []
    for line in reply.splitlines(keepends=True):
        stripped = line.strip()
        if (
            stripped.startswith("|")
            or re.match(r"^\[\[SELLER_WIDGET\s*:\s*\d+\]\]$", stripped, re.IGNORECASE)
            or len(line) <= 24
        ):
            chunks.append(line)
            continue
        words = re.findall(r"\S+\s*", line)
        buf = ""
        for w in words:
            if len(buf) + len(w) > 24 and buf:
                chunks.append(buf)
                buf = w
            else:
                buf += w
        if buf:
            chunks.append(buf)
    return chunks


@router.get(
    "/pulse",
    response_model=SellerPulseResponse,
    summary="DAC-35: Bản tin điều hành chủ động (Page-Aware Sidekick Pulse < 300ms)",
)
def get_seller_pulse(
    shopId: str = Query(..., min_length=1),
    activeTab: SellerActiveTab = Query(default=SellerActiveTab.OVERVIEW),
) -> SellerPulseResponse:
    return seller_sidekick_service.get_pulse(shop_id=shopId, active_tab=activeTab)


@router.get(
    "/mentions",
    response_model=SellerMentionsResponse,
    summary="DAC-35: Danh sách @mention Sản phẩm & Đánh giá chưa trả lời của shop",
)
def get_seller_mentions(
    shopId: str = Query(..., min_length=1),
) -> SellerMentionsResponse:
    return seller_sidekick_service.get_mentions(shop_id=shopId)


@router.post(
    "/reply-draft",
    response_model=SellerReplyDraftResponse,
    summary="DAC-35 (BR-AH-05): Soạn bản nháp CSKH từ BamiBERT v3 + Vertex AI",
)
def post_seller_reply_draft(
    payload: SellerReplyDraftRequest,
) -> SellerReplyDraftResponse:
    return seller_sidekick_service.generate_reply_draft(payload)


@router.post(
    "/decoration-suggest",
    response_model=SellerDecorationSuggestResponse,
    summary="DAC-35 (D-047): AI Gợi ý / Thiết kế bố cục Trang Trí Shop (kèm Google Search trend)",
)
def post_seller_decoration_suggest(
    payload: SellerDecorationSuggestRequest,
) -> SellerDecorationSuggestResponse:
    return seller_sidekick_service.suggest_decoration(payload)


@router.post(
    "/snap-to-listing",
    response_model=SnapToListingResponse,
    summary="DAC-35: Thả 1 ảnh sản phẩm -> 4 tầng AI (Vision + CLIP + Google Search SEO + BamiBERT) xuất tin đăng chuẩn SEO /100",
)
async def post_snap_to_seo_listing(
    image: Optional[UploadFile] = File(default=None),
    file: Optional[UploadFile] = File(default=None),
    shopId: Optional[str] = Form(default=None),
    sellerHint: str = Form(default=""),
    sellerNote: str = Form(default=""),
    shopName: str = Form(default="Official Store"),
    priceHintVnd: Optional[int] = Form(default=None),
    enableWebSearch: bool = Form(default=True),
) -> SnapToListingResponse:
    upload = image or file
    if upload is None:
        raise HTTPException(status_code=400, detail="Vui lòng đính kèm file ảnh sản phẩm.")
    mime = (upload.content_type or "image/jpeg").lower().strip()
    if mime not in ALLOWED_IMAGE_MIMES:
        raise HTTPException(
            status_code=400,
            detail=f"Định dạng ảnh '{mime}' không hỗ trợ. Chỉ chấp nhận JPG, PNG hoặc WebP.",
        )
    raw = await upload.read()
    if not raw:
        raise HTTPException(status_code=400, detail="File ảnh rỗng.")
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Kích thước ảnh vượt quá tối đa 5MB.")

    resolved_shop_name = shopName
    if shopId and (not shopName or shopName == "Official Store"):
        shop_rec = seller_sidekick_service
        from .tools_seller import seller_bi_tools

        rec = seller_bi_tools.get_shop_record(shopId)
        if rec and rec.get("name"):
            resolved_shop_name = rec["name"]

    hint_text = (sellerHint or sellerNote or "").strip()

    try:
        return await asyncio.to_thread(
            run_snap_to_seo_listing,
            image_bytes=raw,
            mime_type=mime,
            seller_hint=hint_text,
            shop_name=resolved_shop_name,
            price_hint_vnd=priceHintVnd,
            enable_web_search=enableWebSearch,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post(
    "/chat",
    response_model=SellerSidekickChatResponse,
    summary="DAC-35 (PB-07): Seller Sidekick Copilot (4 BI Tools + Benchmark ẩn danh + Google Search + Staging Widgets)",
)
def post_seller_sidekick_chat(
    payload: SellerSidekickChatRequest,
) -> SellerSidekickChatResponse:
    return seller_sidekick_service.handle_sidekick_chat(payload)


@router.post(
    "/chat/stream",
    summary="DAC-35: Streaming SSE cho Seller Sidekick Copilot",
)
async def post_seller_sidekick_chat_stream(
    payload: SellerSidekickChatRequest,
) -> StreamingResponse:
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    def _on_progress(step: str, label: str) -> None:
        loop.call_soon_threadsafe(
            queue.put_nowait, ("status", {"step": step, "label": label})
        )

    async def _worker() -> None:
        try:
            res = await asyncio.to_thread(
                seller_sidekick_service.handle_sidekick_chat, payload, _on_progress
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
                    res: SellerSidekickChatResponse = item
                    meta = res.model_dump()
                    full_reply = str(meta.pop("reply", ""))
                    yield _sse_event("meta", meta)
                    for piece in _chunk_seller_reply(full_reply):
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


# --- Sprint 5 (DAC-45): Inventory Optimization, What-If, Benchmark & Listing Doctor ---


@router.post(
    "/inventory-optimize",
    response_model=SellerAiInventoryResponse,
    summary="DAC-45 (S5-M2): Dự báo Tồn kho AI, Order Deadline, Size Curve, Backtest 30d & Knapsack",
)
def post_seller_inventory_optimize(
    payload: InventoryOptimizeRequest,
) -> SellerAiInventoryResponse:
    return seller_inventory_optimizer.optimize_inventory(payload)


@router.post(
    "/inventory-what-if",
    response_model=WhatIfSimulationResponse,
    summary="DAC-45 (S5-M2): Giả lập What-If độ co giãn cầu thực nghiệm & đường P10/P50/P90",
)
def post_seller_inventory_what_if(
    payload: WhatIfSimulationRequest,
) -> WhatIfSimulationResponse:
    return seller_inventory_optimizer.simulate_what_if(payload)


@router.post(
    "/benchmark",
    response_model=CompetitiveRadarResponse,
    summary="DAC-45 (S5-M3): Radar đối chuẩn 17 khía cạnh kèm khóa k-anonymity >= 3 gian hàng",
)
def post_seller_competitive_radar(
    payload: CompetitiveRadarRequest,
) -> CompetitiveRadarResponse:
    return seller_inventory_optimizer.compute_competitive_radar(payload)


@router.post(
    "/listing-doctor",
    response_model=SellerListingDoctorResponse,
    summary="DAC-45 (S5-M4): Bác sĩ Đa phương thức 4 Trụ Cột, Claim Guardrail, Verified 3-FAQ & Smart Bundle",
)
def post_seller_listing_doctor(
    payload: ListingDoctorRequest,
) -> SellerListingDoctorResponse:
    return seller_listing_doctor.run_listing_doctor(payload)


@router.post(
    "/reviews-priority",
    response_model=ReviewPriorityResponse,
    summary="DAC-45 (§4.3): Hàng đợi đánh giá khẩn cấp P_i (0-100) cộng điểm ảnh minh họa & cách ly spam",
)
def post_seller_reviews_priority(
    payload: ReviewPriorityRequest,
) -> ReviewPriorityResponse:
    return seller_listing_doctor.score_prioritized_reviews(payload)


@router.post(
    "/playbook-generate",
    response_model=ActionProposalDto,
    summary="DAC-46 (S5-M5 / D-052): Sinh Playbook 4 bước Đa SP Đa mùa, Kinh tế đơn vị A/B & Kệ Chiến Dịch 5 Tầng (3A + 5B)",
)
def post_seller_playbook_generate(
    payload: GeneratePlaybookRequest,
) -> ActionProposalDto:
    return seller_playbook_generator.generate_playbook(payload)


@router.post(
    "/playbook-seo-research",
    response_model=PlaybookSeoResearchResponse,
    summary="DAC-47: Tra cứu từ khóa SEO thực tế qua Google Search Grounding → Gemini viết lại Tiêu đề & Mô tả kèm Chốt Pháp lý/Thông số cứng",
)
def post_seller_playbook_seo_research(
    payload: PlaybookSeoResearchRequest,
) -> PlaybookSeoResearchResponse:
    return seller_playbook_generator.research_playbook_seo(payload)
