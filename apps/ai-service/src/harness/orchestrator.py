import hashlib
import logging
import os
import re
import time
import unicodedata
import uuid
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

from ..model_absa.schemas import ProductCategory
from ..model_absa.service import absa_service
from ..review_trust.sku_shield import ASPECT_LABELS_VI
from ..visual_search.service import visual_search_service
from .cache import prompt_cache
from .concierge_helpers import (
    build_follow_up_prompts,
    build_in_chat_compare,
    build_recommended_product_card,
    build_review_trust_qa_reply,
    extract_inline_chips,
    extract_review_metrics,
    strip_card_tokens,
)
from .guardrails import (
    check_input_guardrails,
    check_output_guardrails,
    sanitize_untrusted_text,
    verify_numeric_grounding,
)
from .llm_client import DEFAULT_GEMINI_MODEL, gemini_client
from .memory import session_memory
from .prompt_builder import build_system_prompt
from .query_understanding import (
    analyze_shopping_query,
    detect_ambiguous_compare_pairs,
)
from .rbac_context import build_rbac_context
from .schemas import (
    ContextScope,
    HarnessChatRequest,
    HarnessChatResponse,
    RecommendedProductCardDto,
    UserRole,
    VirtualTryOnResultDto,
    WebSourceDto,
)
from .tools_rag import catalog_rag_tools, extract_price_bounds
from .tryon_service import extract_tryon_hints_from_text, virtual_tryon_service

logger = logging.getLogger("dacn2.harness.orchestrator")

ALL_HARNESS_LAYERS = [
    "SYSTEM_PROMPT",
    "RAG",
    "TOOL_CALL",
    "RBAC_FILTER",
    "GUARDRAILS",
    "PROMPT_CACHE",
    "ORCHESTRATOR",
]

MAX_TOOL_CALLS_PER_TURN = 3

ALLOWED_TOOLS_BY_ROLE: Dict[UserRole, Set[str]] = {
    UserRole.BUYER: {"search_public_products", "analyze_absa"},
    UserRole.SELLER: {"search_public_products", "analyze_absa"},
    UserRole.ADMIN: {"search_public_products", "analyze_absa"},
}

FLAT_1000_REGEX = re.compile(r"(?<![\d.,])1[.,]?000(?![.,]?\d)")
PROMO_WORD_REGEX = re.compile(
    r"(?<!\w)(?:sale|giảm giá|khuyến mãi|voucher|tặng|đổi trả|chính sách|quy định|hoàn tiền)(?!\w)",
    re.IGNORECASE,
)
GREETING_ONLY_REGEX = re.compile(
    r"^\s*(?:hello|hi|hey|xin chào|chào|chào shop|chào bạn|alo|cảm ơn|cám ơn|thanks|thank you|ok cảm ơn)[!.,?\s]*$",
    re.IGNORECASE,
)
ABSA_PREFIX_STRIP_REGEX = re.compile(
    r"^\s*(?:hãy\s+|giúp\s+tôi\s+|nhờ\s+bạn\s+)?(?:phân\s+tích\s+(?:đánh\s+giá|review)|soạn\s+(?:nháp\s+)?(?:phản\s+hồi|câu\s+trả\s+lời)(?:\s+cho)?(?:\s+đánh\s+giá|\s+review)?|trả\s+lời\s+(?:đánh\s+giá|review))(?:\s+này|\s+sau)?\s*[:\-]?\s*",
    re.IGNORECASE,
)

ABSA_INTENT_KEYWORDS = ["phân tích đánh giá", "phân tích review", "review này"]
SELLER_DRAFT_KEYWORDS = ["soạn phản hồi", "soạn nháp phản hồi", "soạn câu trả lời", "trả lời đánh giá", "trả lời review"]
RANKING_INTENT_KEYWORDS = ["đánh giá cao", "review tốt", "được khen", "tốt nhất", "nhiều sao", "đáng tin cậy nhất"]
COMPARE_INTENT_KEYWORDS = ["so sánh", "nên chọn mẫu nào", "nên mua cái nào", "so với", "đối đầu"]
TRYON_INTENT_KEYWORDS = [
    "mặc thử",
    "thử đồ",
    "thử bộ",
    "thử lên dáng",
    "thử lên người",
    "lên dáng thử",
    "lên người mình",
    "gen ảnh mặc",
    "tạo ảnh mặc",
    "dựng ảnh mặc",
    "phối thử",
    "xem mặc lên",
    "try on",
    "try-on",
    "virtual try",
]
SKU_CODE_HINT_REGEX = re.compile(r"\b([A-Z]{2}\d{2,4})\b", re.IGNORECASE)
REVIEW_TRUST_QA_KEYWORDS = [
    "khen chê",
    "đánh giá ảo",
    "seeding",
    "độ tin cậy",
    "phàn nàn",
    "có tốt không",
    "chọn size",
    "kích ứng",
    "khách mua",
]

SKINCARE_HINTS = ["serum", "kem dưỡng", "cấp ẩm", "thấm", "kích ứng", "mụn", "da ", "làn da", "b5", "toner", "sữa rửa mặt"]
LIPSTICK_HINTS = ["son", "môi", "lên màu", "lâu trôi", "bám màu", "đỏ đất", "velvet"]
WEB_ADVISORY_KEYWORDS = [
    "phối đồ",
    "phối với",
    "phối sao",
    "cách phối",
    "phối quần",
    "phối áo",
    "phối màu",
    "tủ đồ",
    "outfit",
    "xu hướng",
    "hot trend",
    "phong cách",
    "routine",
    "chu trình",
    "quy trình",
    "chăm sóc da",
    "cách dùng",
    "thứ tự dùng",
    "da dầu",
    "da mụn",
    "da nhạy cảm",
    "da khô",
    "phân biệt",
    "mặc gì",
    "màu nào hợp",
    "dáng người",
    "tra google",
    "trên web",
    "lựa chọn thay thế",
    "lên đồ",
    "countdown",
    "pháo hoa",
    "ca nhạc",
    "concert",
    "giao thừa",
    "31/12",
]


def bayesian_review_score(avg_rating: float, count: int, prior_avg: float = 4.0, m: int = 10) -> float:
    """Bayesian weighted rating so 2x5-star does not outrank 200x4.7-star."""
    return (count / (count + m)) * avg_rating + (m / (count + m)) * prior_avg


def infer_absa_category_and_clean_text(
    message: str,
    shop_info: Optional[Dict[str, Any]] = None,
) -> Tuple[ProductCategory, str]:
    """Strips command prefix and infers FASHION / LIPSTICK / SKINCARE for 17-head BamiBERT."""
    cleaned = ABSA_PREFIX_STRIP_REGEX.sub("", message).strip().strip('"“”\'')
    if not cleaned:
        cleaned = message.strip()
    low = cleaned.lower()

    if any(k in low for k in LIPSTICK_HINTS):
        return ProductCategory.LIPSTICK, cleaned
    if any(k in low for k in SKINCARE_HINTS):
        return ProductCategory.SKINCARE, cleaned
    if shop_info and "mỹ phẩm" in shop_info.get("name", "").lower():
        return ProductCategory.SKINCARE, cleaned
    return ProductCategory.FASHION, cleaned


class ToolCallGuard:
    """Enforces per-turn tool call limits and role-based tool allowlists."""

    def __init__(self, role: UserRole, max_calls: int = MAX_TOOL_CALLS_PER_TURN) -> None:
        self.role = role
        self.max_calls = max_calls
        self.calls_made = 0

    def invoke(self, tool_name: str, fn, *args, **kwargs):
        allowed = ALLOWED_TOOLS_BY_ROLE.get(self.role, set())
        if tool_name not in allowed:
            raise PermissionError(f"Tool '{tool_name}' không được phép cho vai trò {self.role.value}.")
        if self.calls_made >= self.max_calls:
            raise RuntimeError(f"Vượt quá giới hạn {self.max_calls} lần gọi tool trong một lượt.")
        self.calls_made += 1
        return fn(*args, **kwargs)


class HarnessOrchestrator:
    """
    Layer 7 (ORCHESTRATOR): Coordinates all 7 AI Harness layers (`BR-AH-01`..`BR-AH-06`)
    with `traceId` observability, per-turn tool limits, numeric output grounding,
    Seller human-in-the-loop review draft (`isDraft=True`), and `sessionId` memory.
    """

    @staticmethod
    def _unavailable_response(trace_id: str, started_at: float, reply: str) -> HarnessChatResponse:
        return HarnessChatResponse(
            traceId=trace_id,
            reply=reply,
            blockedByGuardrail=False,
            activeLayers=ALL_HARNESS_LAYERS,
            citations=[],
            latencyMs=round((time.perf_counter() - started_at) * 1000, 2),
            llmUsed="empty-rag-shortcircuit",
        )

    def handle_chat(
        self,
        req: HarnessChatRequest,
        on_progress: Optional[Callable[[str, str], None]] = None,
    ) -> HarnessChatResponse:
        def _emit(step: str, label: str) -> None:
            if on_progress is not None:
                try:
                    on_progress(step, label)
                except Exception:
                    pass

        trace_id = uuid.uuid4().hex[:12]
        t_start = time.perf_counter()
        _emit("guardrail", "Đang kiểm tra ngữ cảnh & bảo vệ an toàn...")

        # 1. Layer 4: RBAC & Scope validation
        rbac = build_rbac_context(role=req.role, scope=req.contextScope, shop_id=req.shopId)
        tool_guard = ToolCallGuard(role=rbac.role)

        shop_info = None
        forbidden_shop_names: List[str] = []
        if rbac.scope == ContextScope.SHOP_SCOPED and rbac.shop_id:
            shop_info = catalog_rag_tools.get_shop_info(rbac.shop_id)
            forbidden_shop_names = catalog_rag_tools.get_other_shop_names(rbac.shop_id)

        # 2. Layer 5a: Input Guardrails
        if rbac.role == UserRole.SELLER and rbac.scope == ContextScope.SHOP_SCOPED:
            from ..seller_ai.service import SellerSidekickService

            in_decision = SellerSidekickService._check_seller_input_guardrails(
                message=req.message,
                own_shop_name=shop_info["name"] if shop_info else "",
                other_shop_names=forbidden_shop_names,
            )
        else:
            in_decision = check_input_guardrails(
                message=req.message,
                scope=rbac.scope,
                forbidden_shop_names=forbidden_shop_names,
            )
        if in_decision.blocked:
            elapsed_ms = round((time.perf_counter() - t_start) * 1000, 2)
            logger.info(
                "traceId=%s scope=%s blocked=True reason=%s toolCalls=%d latencyMs=%.2f",
                trace_id,
                rbac.scope.value,
                in_decision.reason.value if in_decision.reason else None,
                tool_guard.calls_made,
                elapsed_ms,
            )
            return HarnessChatResponse(
                traceId=trace_id,
                reply=in_decision.safe_reply or "Yêu cầu bị từ chối bởi bộ lọc an toàn.",
                blockedByGuardrail=True,
                guardrailReason=in_decision.reason,
                activeLayers=ALL_HARNESS_LAYERS,
                citations=[],
                cacheHit=False,
                latencyMs=elapsed_ms,
                llmUsed="guardrail-block",
            )

        # 3. Layer 6 & Layer 1: Prompt Caching (keyed by scope + shopId + role + policy hash)
        if rbac.role == UserRole.BUYER and rbac.scope == ContextScope.SHOP_SCOPED and not shop_info:
            return self._unavailable_response(trace_id, t_start, "Gian hàng này hiện không khả dụng.")
        raw_policy = shop_info["policyAndPromotions"] if shop_info else ""
        policy_hash = hashlib.sha256(raw_policy.encode("utf-8")).hexdigest()[:8]
        cache_key = f"prompt:{rbac.scope.value}:{rbac.shop_id or 'ALL'}:{rbac.role.value}:{policy_hash}"
        system_prompt = prompt_cache.get(cache_key)
        cache_hit = system_prompt is not None
        if not cache_hit:
            system_prompt = build_system_prompt(
                scope=rbac.scope,
                role=rbac.role,
                shop_id=rbac.shop_id,
                shop_name=shop_info["name"] if shop_info else None,
                policy_and_promotions=sanitize_untrusted_text(raw_policy) if raw_policy else None,
            )
            prompt_cache.set(cache_key, system_prompt)

        # 4. Session Memory
        history = session_memory.get_history(req.sessionId, rbac.scope.value, rbac.shop_id)
        references = [set(t.referenced_product_ids) | set(t.recommended_product_ids) for t in history]
        if any(references):
            visible_ids = catalog_rag_tools.get_public_product_ids(
                set().union(*references),
                rbac.shop_id if rbac.scope == ContextScope.SHOP_SCOPED else None,
            )
            history = [turn for turn, ids in zip(history, references) if ids <= visible_ids]
        effective_query = session_memory.resolve_followup_query(
            session_id=req.sessionId,
            scope=rbac.scope.value,
            shop_id=rbac.shop_id,
            message=req.message,
            history=history,
        )
        history_dicts = [
            {"role": t.role, "content": t.content}
            for t in history
        ]

        # 5. Layer 7: Intent Routing
        lowered = req.message.lower()
        citations: List[str] = []
        resolved_product_name: Optional[str] = None
        llm_used = "template-fallback"
        is_draft = False
        recommended_cards: List[RecommendedProductCardDto] = []
        preserved_recommended_ids: List[str] = []
        compare_highlights: List[str] = []
        web_sources: List[WebSourceDto] = []
        web_search_queries: List[str] = []
        virtual_tryon_result: Optional[VirtualTryOnResultDto] = None
        intent_for_followups = "CATALOG_SEARCH"

        focused_product = (
            catalog_rag_tools.get_product_by_id(req.productId)
            if req.productId
            else None
        )
        if (
            focused_product
            and rbac.scope == ContextScope.SHOP_SCOPED
            and rbac.shop_id
            and focused_product.get("shopId") != rbac.shop_id
        ):
            focused_product = None
        if rbac.role == UserRole.BUYER and req.productId and not focused_product:
            return self._unavailable_response(trace_id, t_start, "Sản phẩm này hiện không khả dụng.")

        # 5a. Greeting / Chitchat Fast-Path (zero MongoDB queries!)
        if GREETING_ONLY_REGEX.match(req.message):
            intent_for_followups = "GREETING"
            shop_label = shop_info["name"] if shop_info else "sàn MIXI"
            is_thanks = any(w in lowered for w in ["cảm ơn", "cám ơn", "thanks", "thank"])
            fallback_reply = (
                "Không có gì bạn nhé! Cần kiểm tra thêm mẫu nào hoặc gửi ảnh tìm sản phẩm tương tự bạn cứ nhắn mình."
                if is_thanks
                else f"Chào bạn, mình là Trợ lý Mua sắm AI của {shop_label}. Bạn có thể hỏi theo ngân sách, loại da, so sánh sản phẩm hoặc gửi ảnh để mình tìm mẫu giống nhé!"
            )
            facts = {
                "intent": "GREETING",
                "scope": rbac.scope.value,
                "shopName": shop_label,
            }
            reply, llm_used = self._compose_with_llm(
                system_prompt=system_prompt,
                user_message=req.message,
                facts=facts,
                fallback_reply=fallback_reply,
                history=history_dicts,
            )

        # 5b. Seller Human-in-the-loop Review Reply Draft (`BR-AH-05`)
        elif any(k in lowered for k in SELLER_DRAFT_KEYWORDS):
            if rbac.role != UserRole.SELLER:
                reply = "Chức năng soạn bản nháp phản hồi đánh giá chỉ dành cho Chủ shop (SELLER — BR-AH-05)."
            else:
                is_draft = True
                cat, clean_review = infer_absa_category_and_clean_text(req.message, shop_info)
                safe_review = sanitize_untrusted_text(clean_review)
                try:
                    absa_res = tool_guard.invoke(
                        "analyze_absa",
                        absa_service.analyze,
                        text=safe_review,
                        category=cat,
                    )
                    pos_aspects = [a.aspect for a in absa_res.aspects if a.sentiment.value == "POSITIVE"]
                    neg_aspects = [a.aspect for a in absa_res.aspects if a.sentiment.value == "NEGATIVE"]
                    citations.append(f"model:{absa_res.modelVersion}")

                    thank_part = (
                        f"Cảm ơn bạn đã khen ngợi về {', '.join(pos_aspects)}. "
                        if pos_aspects
                        else "Cảm ơn bạn đã tin tưởng mua sắm và để lại đánh giá cho shop. "
                    )
                    apology_part = (
                        f"Shop rất xin lỗi vì trải nghiệm chưa trọn vẹn ở khía cạnh {', '.join(neg_aspects)} và sẽ khắc phục ngay."
                        if neg_aspects
                        else "Shop rất mong tiếp tục được phục vụ bạn trong những đơn hàng tiếp theo!"
                    )
                    fallback_reply = f"[BẢN NHÁP CHỜ CHỦ SHOP DUYỆT] {thank_part}{apology_part}"
                    facts = {
                        "intent": "SELLER_REVIEW_DRAFT",
                        "category": cat.value,
                        "sanitizedCustomerReview": safe_review,
                        "detectedAspects": [a.model_dump() for a in absa_res.aspects],
                        "instruction": (
                            "Hãy soạn một bản nháp câu trả lời lịch sự của Chủ shop gửi khách hàng dựa trên các khía cạnh khen/chê đã phân tích. "
                            "Tuyệt đối không tự ý cam kết hoàn tiền hay tặng quà ngoài chính sách."
                        ),
                    }
                    reply, llm_used = self._compose_with_llm(
                        system_prompt=system_prompt,
                        user_message=f"Soạn nháp phản hồi cho đánh giá khách hàng: {safe_review}",
                        facts=facts,
                        fallback_reply=fallback_reply,
                        history=history_dicts,
                    )
                except Exception:
                    logger.exception("traceId=%s Seller review draft failed", trace_id)
                    reply = "Hệ thống soạn nháp phản hồi tạm thời bận, vui lòng thử lại sau."

        # 5c. Direct ABSA Review Analysis (`DAC-8` + dynamic category)
        elif any(k in lowered for k in ABSA_INTENT_KEYWORDS):
            try:
                cat, clean_review = infer_absa_category_and_clean_text(req.message, shop_info)
                safe_review = sanitize_untrusted_text(clean_review)
                absa_res = tool_guard.invoke(
                    "analyze_absa",
                    absa_service.analyze,
                    text=safe_review,
                    category=cat,
                )
                summary = ", ".join(
                    f"{a.aspect}={a.sentiment.value} ({a.confidence})" for a in absa_res.aspects
                ) or "Không phát hiện khía cạnh rõ ràng"
                fallback_reply = f"Kết quả phân tích đánh giá [{cat.value}] từ model {absa_res.modelVersion}: {summary}."
                citations.append(f"model:{absa_res.modelVersion}")
                facts = {
                    "intent": "ABSA_ANALYSIS",
                    "category": cat.value,
                    "modelVersion": absa_res.modelVersion,
                    "aspects": [a.model_dump() for a in absa_res.aspects],
                }
                reply, llm_used = self._compose_with_llm(
                    system_prompt=system_prompt,
                    user_message=req.message,
                    facts=facts,
                    fallback_reply=fallback_reply,
                    history=history_dicts,
                )
            except Exception:
                logger.exception("traceId=%s ABSA analysis failed", trace_id)
                reply = "Hệ thống phân tích đánh giá tạm thời bận, vui lòng thử lại sau."

        # 5c-seller. Seller BI Inventory & Review Diagnostics (`PB-07` / `DAC-35`)
        elif (
            rbac.role == UserRole.SELLER
            and rbac.scope == ContextScope.SHOP_SCOPED
            and rbac.shop_id
            and any(
                kw in lowered
                for kw in [
                    "tồn kho",
                    "gãy size",
                    "hết hàng",
                    "sắp hết",
                    "sản phẩm ẩn",
                    "khiên vàng",
                    "bị chê",
                    "uy tín",
                    "doanh thu",
                    "đơn hàng",
                ]
            )
        ):
            from ..seller_ai.tools_seller import seller_bi_tools

            inv_summary = seller_bi_tools.get_shop_sku_inventory_matrix(rbac.shop_id)
            rev_diag = seller_bi_tools.get_shop_review_diagnostics(rbac.shop_id)
            rev_orders = seller_bi_tools.get_shop_revenue_and_orders(rbac.shop_id, days=30)
            citations.append(f"shop:{rbac.shop_id}:seller_bi")
            intent_for_followups = "SELLER_BI_OVERVIEW"
            inactive_list = inv_summary.get("inactiveDraftProducts", [])
            total_prods = inv_summary.get("totalProducts", 0)
            active_count = max(0, total_prods - len(inactive_list))
            fallback_reply = (
                f"Tổng hợp vận hành gian hàng **{shop_info['name'] if shop_info else rbac.shop_id}**:\n"
                f"- **Doanh thu 30 ngày**: {rev_orders['grossRevenueVnd']:,}đ ({rev_orders['totalOrders']} đơn; "
                f"{rev_orders['pendingConfirmOrders']} đơn chờ xác nhận).\n"
                f"- **Tồn kho SKU**: {active_count} SP đang bán, "
                f"{len(inactive_list)} SP đang ẩn ({', '.join(inactive_list) if inactive_list else 'không có'}), "
                f"{inv_summary['outOfStockSkuCount']} SKU hết hàng, {inv_summary['lowStockSkuCount']} SKU sắp hết (<= 5).\n"
                f"- **Chất lượng & Uy tín**: Trust Score trung bình {rev_diag['avgShopTrustScorePercent']}%, "
                f"{rev_diag['warningShieldCount']} SP cảnh báo Khiên Vàng, "
                f"{rev_diag['unrepliedReviewCount']} đánh giá 1–3★ chưa phản hồi."
            )
            facts = {
                "intent": "SELLER_REVIEW_DRAFT",
                "shopName": shop_info["name"] if shop_info else rbac.shop_id,
                "revenue30d": rev_orders,
                "inventorySummary": {
                    "activeProductCount": active_count,
                    "inactiveProductCount": len(inactive_list),
                    "inactiveProductNames": inactive_list,
                    "outOfStockSkuCount": inv_summary["outOfStockSkuCount"],
                    "lowStockSkuCount": inv_summary["lowStockSkuCount"],
                    "brokenSizeProducts": inv_summary["brokenSizeProducts"][:3],
                },
                "reviewDiagnostics": {
                    "avgShopTrustScorePercent": rev_diag["avgShopTrustScorePercent"],
                    "warningShieldCount": rev_diag["warningShieldCount"],
                    "warningShieldProducts": rev_diag.get("warningShieldProducts", [])[:3],
                    "unrepliedReviewCount": rev_diag["unrepliedReviewCount"],
                },
            }
            reply, llm_used = self._compose_with_llm(
                system_prompt=system_prompt,
                user_message=req.message,
                facts=facts,
                fallback_reply=fallback_reply,
                history=history_dicts,
            )

        # 5c-tryon. Buyer Virtual Try-On / Outfit Visualization (FASHION-focused, Gemini Nano Banana 2.1)
        elif rbac.role == UserRole.BUYER and any(k in lowered for k in TRYON_INTENT_KEYWORDS):
            hints = extract_tryon_hints_from_text(req.message)
            tryon_prods = self._resolve_fashion_products_for_tryon(
                message=req.message,
                focused_product=focused_product,
                session_id=req.sessionId,
                scope=rbac.scope,
                shop_id=rbac.shop_id,
                wants_compare=bool(hints["wantsCompare"]),
            )
            if not tryon_prods:
                intent_for_followups = "VIRTUAL_TRY_ON_UNSUPPORTED"
                reply = (
                    "Phòng Thử Đồ AI hiện tập trung chuyên sâu cho ngành hàng **Thời trang & Phụ kiện (FASHION)**. "
                    "Gian hàng hoặc sản phẩm bạn đang xem chưa có mẫu thời trang để dựng ảnh mặc thử — bạn có thể mở "
                    "nút **Phòng thử đồ** hoặc chọn sản phẩm Thời trang (như tại **TEELAB VIETNAM**) để AI dựng ảnh mặc thử ngay nhé!"
                )
                llm_used = "tryon-scope-guard"
            else:
                vto_mode = "COMPARE_AB" if (hints["wantsCompare"] and len(tryon_prods) >= 2) else "OUTFIT"
                try:
                    vto_res = virtual_tryon_service.generate_tryon(
                        product_ids=[p["id"] for p in tryon_prods[:3]],
                        mode=vto_mode,
                        gender=str(hints["gender"]),
                        height_cm=int(hints["heightCm"]),
                        weight_kg=int(hints["weightKg"]),
                        scene=str(hints["scene"]),
                        on_progress=_emit,
                    )
                    virtual_tryon_result = vto_res
                    recommended_cards = list(vto_res.products)
                    resolved_product_name = tryon_prods[0].get("name")
                    citations = [f"product:{c.id}" for c in recommended_cards] + [f"model:{vto_res.modelUsed}"]
                    llm_used = vto_res.modelUsed
                    intent_for_followups = "VIRTUAL_TRY_ON"
                    card_tokens = "\n".join(f"[[CARD:{i}]]" for i in range(1, len(recommended_cards) + 1))
                    alt_scenes = [
                        ("Dạo phố", "STREET"),
                        ("Phố biển", "BEACH"),
                        ("Quán cafe", "CAFE"),
                        ("Studio", "STUDIO"),
                    ]
                    chip_list = [
                        f"Mặc thử lại bộ này ở bối cảnh {lbl}"
                        for lbl, code in alt_scenes
                        if code != vto_res.scene
                    ][:2]
                    if len(recommended_cards) >= 2 and vto_mode != "COMPARE_AB":
                        chip_list.append("So sánh mặc thử song song A vs B cho 2 mẫu này")
                    else:
                        chip_list.append("Tư vấn chọn size chi tiết hơn cho bộ này")
                    reply = f"{vto_res.stylistNote}\n\n{card_tokens}\n[[CHIPS: {' | '.join(chip_list[:3])}]]"
                except ValueError as exc:
                    reply = str(exc)
                    llm_used = "tryon-validation"
                except Exception as exc:
                    logger.exception("traceId=%s Virtual try-on failed", trace_id)
                    reply = f"Phòng Thử Đồ AI tạm thời quá tải ({str(exc)[:120]}). Bạn vui lòng thử lại sau ít giây nhé!"
                    llm_used = "tryon-error"

        # 5d. Catalog / Promotion / Ranking / Review Q&A / In-Chat Compare RAG
        else:
            query_hints = analyze_shopping_query(req.message)
            short_pair_choice = bool(
                re.match(
                    r"^(?:2|hai)\s+(?:áo|quần|balo|set|mẫu|sản phẩm|cái)\b",
                    lowered.strip(),
                )
            )
            is_compare_intent = (
                any(k in lowered for k in COMPARE_INTENT_KEYWORDS)
                or short_pair_choice
            )
            asks_discovery_buy = any(
                k in lowered
                for k in (
                    "nên mua",
                    "mua gì",
                    "tư vấn mua",
                    "gợi ý",
                    "tìm giúp",
                    "phối",
                    "routine",
                    "tài chính",
                    "ngân sách",
                )
            )
            strict_review_qa_markers = (
                "khen chê",
                "đánh giá ảo",
                "seeding",
                "độ tin cậy",
                "phàn nàn",
                "có tốt không",
                "khách mua",
            )
            is_review_qa_intent = (
                any(k in lowered for k in strict_review_qa_markers)
                or (
                    any(k in lowered for k in ("chọn size", "kích ứng"))
                    and not asks_discovery_buy
                    and not query_hints.is_skincare_routine
                    and not query_hints.is_outfit_mix
                )
            )
            is_promo_intent = bool(PROMO_WORD_REGEX.search(lowered) or FLAT_1000_REGEX.search(lowered))
            is_ranking_intent = any(k in lowered for k in RANKING_INTENT_KEYWORDS)

            # Clarification Fast-Path for overly vague prompts (e.g. "tư vấn giúp mình", "mua gì bây giờ")
            if (
                query_hints.is_broad_vague_query
                and not focused_product
                and not is_compare_intent
                and not is_review_qa_intent
                and not is_promo_intent
            ):
                intent_for_followups = "CLARIFICATION"
                if shop_info:
                    reply = (
                        f"Mình sẵn sàng hỗ trợ bạn chọn đồ tại **{shop_info['name']}**! "
                        "Bạn đang muốn tìm theo **ngân sách tầm bao nhiêu** hay muốn xem **mẫu được khách khen nhiều nhất**?\n"
                        f"[[CHIPS: Mẫu đáng tin cậy nhất của shop | Sản phẩm dưới 300k | So sánh 2 mẫu đầu]]"
                    )
                else:
                    reply = (
                        "Mình có thể tư vấn chọn đồ theo ngân sách, phối đồ theo xu hướng, hoặc kiểm tra review thật đã lọc ảo giúp bạn.\n\n"
                        "Bạn đang muốn tìm nhóm **Thời trang (Nam / Nữ)**, **Chăm sóc da (Skincare)** hay **Trang điểm & Son môi**?"
                        "\n[[CHIPS: Xây tủ đồ dễ phối nhiều kiểu | Routine skincare da dầu mụn | Trang điểm FOCALLURE dưới 200k]]"
                    )
                llm_used = "clarification-engine"
                products = []
            else:
                _emit("catalog", "Đang lọc sản phẩm thật & review đã kiểm chứng trên sàn...")
                try:
                    products = tool_guard.invoke(
                        "search_public_products",
                        catalog_rag_tools.search_public_products,
                        query=effective_query,
                        shop_id=rbac.shop_id if rbac.scope == ContextScope.SHOP_SCOPED else None,
                    )
                except Exception:
                    logger.exception("traceId=%s Catalog RAG search failed", trace_id)
                    products = []

            # If focused product is provided on PDP and query refers to "sản phẩm này" or product specs/details
            asks_alternatives = any(
                marker in lowered
                for marker in [
                    "khác",
                    "tương tự",
                    "thay thế",
                    "so sánh",
                    "gợi ý thêm",
                    "mẫu khác",
                    "rẻ hơn",
                    "tốt hơn",
                    "phối cùng",
                    "phối với",
                    "kết hợp với",
                ]
            )
            asks_focused_detail = any(
                marker in lowered
                for marker in [
                    "này",
                    "thông số",
                    "chất liệu",
                    "xuất xứ",
                    "bảng size",
                    "hướng dẫn sử dụng",
                    "cách dùng",
                    "bảo hành",
                    "bảo quản",
                    "hạn sử dụng",
                    "bảng màu",
                    "lớp nền",
                    "thành phần",
                ]
            )
            if focused_product and (
                not products
                or asks_focused_detail
                or focused_product["name"].lower()[:18] in lowered
            ):
                if not is_compare_intent and not asks_alternatives and (
                    asks_focused_detail
                    or focused_product["name"].lower()[:18] in lowered
                ):
                    products = [focused_product]
                else:
                    products = [focused_product] + [
                        p for p in products if p["id"] != focused_product["id"]
                    ]

            if products:
                resolved_product_name = products[0].get("name")

            if intent_for_followups == "CLARIFICATION":
                pass

            elif is_compare_intent:
                compare_pool: List[Dict[str, Any]] = []
                refers_previous = short_pair_choice or any(
                    marker in lowered
                    for marker in [
                        "này",
                        "vừa tìm",
                        "trên",
                        "đó",
                        "vừa gợi ý",
                        "2 mẫu",
                        "2 áo",
                        "2 quần",
                        "2 balo",
                        "2 set",
                    ]
                )
                prev_ids = session_memory.get_last_recommended_product_ids(
                    req.sessionId, rbac.scope.value, rbac.shop_id
                )
                prev_prods: List[Dict[str, Any]] = []
                if len(prev_ids) >= 2:
                    prev_prods = [
                        p
                        for pid in prev_ids
                        if (p := catalog_rag_tools.get_product_by_id(pid)) is not None
                        and (
                            rbac.scope != ContextScope.SHOP_SCOPED
                            or not rbac.shop_id
                            or p.get("shopId") == rbac.shop_id
                        )
                    ]

                # Migoo-style Clarification if buyer asks generic compare across multiple distinct groups
                ambiguous_pairs = (
                    detect_ambiguous_compare_pairs(prev_prods, lowered)
                    if refers_previous and len(prev_prods) >= 3
                    else None
                )
                if ambiguous_pairs:
                    preserved_recommended_ids = [p["id"] for p in prev_prods]
                    bullet_lines = []
                    chip_labels = []
                    for grp_label, grp_items in ambiguous_pairs:
                        names_str = " và ".join(str(p.get("name", ""))[:42] for p in grp_items[:2])
                        bullet_lines.append(f"- **{grp_label}**: {names_str}")
                        chip_labels.append(grp_label)
                    chip_labels.append("So sánh 2 mẫu đầu")
                    reply = (
                        "Bạn muốn so sánh cặp nào trong bộ vừa xem? Có hai cặp dễ phân vân nhất:\n\n"
                        + "\n".join(bullet_lines)
                        + "\n\nBạn chọn cặp nào để mình lập bảng so sánh chi tiết từng tiêu chí?"
                        + f"\n[[CHIPS: {' | '.join(chip_labels[:3])}]]"
                    )
                    llm_used = "clarification-engine"
                    intent_for_followups = "PRODUCT_COMPARE_CLARIFY"
                else:
                    if refers_previous and len(prev_prods) >= 2:
                        filtered_prev = list(prev_prods)
                        if "áo" in lowered and "quần" not in lowered:
                            sub = [p for p in filtered_prev if "áo" in str(p.get("name", "")).lower() or "hoodie" in str(p.get("name", "")).lower()]
                            if len(sub) >= 2:
                                filtered_prev = sub
                        elif "quần" in lowered and "áo" not in lowered:
                            sub = [p for p in filtered_prev if "quần" in str(p.get("name", "")).lower()]
                            if len(sub) >= 2:
                                filtered_prev = sub
                        elif "balo" in lowered:
                            sub = [p for p in filtered_prev if "balo" in str(p.get("name", "")).lower()]
                            if len(sub) >= 2:
                                filtered_prev = sub
                        elif "set" in lowered:
                            sub = [p for p in filtered_prev if "set" in str(p.get("name", "")).lower()]
                            if len(sub) >= 2:
                                filtered_prev = sub
                        elif "trang điểm" in lowered:
                            sub = [p for p in filtered_prev if str(p.get("category", "")).upper() == "LIPSTICK"]
                            if len(sub) >= 2:
                                filtered_prev = sub
                        elif "chăm sóc da" in lowered or "skincare" in lowered:
                            sub = [p for p in filtered_prev if str(p.get("category", "")).upper() == "SKINCARE"]
                            if len(sub) >= 2:
                                filtered_prev = sub

                        if len(filtered_prev) >= 2:
                            limit_n = (
                                2
                                if any(
                                    k in lowered
                                    for k in [
                                        "2 mẫu",
                                        "2 sản phẩm",
                                        "2 áo",
                                        "2 quần",
                                        "2 balo",
                                        "2 set",
                                        "hai áo",
                                        "hai quần",
                                    ]
                                )
                                else 3
                            )
                            grouped_prev: Dict[str, List[Dict[str, Any]]] = {}
                            for p in filtered_prev:
                                cat_key = str(p.get("category") or "FASHION").upper()
                                grouped_prev.setdefault(cat_key, []).append(p)
                            for items in grouped_prev.values():
                                if len(items) >= 2:
                                    compare_pool = items[:limit_n]
                                    break

                    if len(compare_pool) < 2:
                        # Cross-brand compare: if buyer explicitly named >=2 shops/brands
                        # (e.g. "Cocoon và La Roche-Posay", "Rom&nd và Maybelline"),
                        # pull the top product from EACH mentioned brand in the same category!
                        if rbac.scope == ContextScope.PLATFORM_WIDE:
                            all_active = catalog_rag_tools.search_public_products(query="")

                            def _norm_brand(val: str) -> str:
                                s = unicodedata.normalize("NFD", val.lower())
                                s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
                                return re.sub(r"['’\-_]+", "", s)

                            lowered_brand_q = re.sub(r"[-_]+", " ", lowered)
                            lowered_brand_norm = _norm_brand(lowered)
                            brand_buckets: Dict[str, List[Dict[str, Any]]] = {}
                            for item in all_active:
                                sname = str(item.get("shopName") or "").strip()
                                if not sname:
                                    continue
                                s_low = sname.lower()
                                s_norm = _norm_brand(sname)
                                # Extract distinctive brand alias (strip Official/Store/Chính Hãng/Vietnam)
                                brand_clean = re.sub(
                                    r"\b(?:official|store|chính hãng|vietnam|vn|\.vn|paris)\b|[-_]+",
                                    " ",
                                    s_low,
                                )
                                brand_clean = re.sub(r"\s+", " ", brand_clean).strip()
                                brand_clean_norm = _norm_brand(brand_clean).strip()
                                first_word = brand_clean.split(" ")[0] if brand_clean else ""
                                first_word_norm = _norm_brand(first_word)
                                matched_brand = (
                                    (len(brand_clean) >= 3 and brand_clean in lowered_brand_q)
                                    or (len(brand_clean_norm) >= 4 and brand_clean_norm in lowered_brand_norm)
                                    or (len(first_word) >= 4 and first_word in lowered_brand_q)
                                    or (len(first_word_norm) >= 4 and first_word_norm in lowered_brand_norm)
                                    or ("romand" in lowered_brand_norm and "rom&nd" in s_low)
                                    or ("loreal" in lowered_brand_norm and "loreal" in s_norm)
                                )
                                if matched_brand:
                                    brand_buckets.setdefault(sname, []).append(item)

                            if len(brand_buckets) >= 2:
                                # Identify explicit product-type keywords so "nước tẩy trang Cocoon và L'Oreal"
                                # compares Micellar Water vs Micellar Water (never mixing Toner or Shampoo).
                                compare_item_keywords = [
                                    kw
                                    for kw in (
                                        "tẩy trang",
                                        "rửa mặt",
                                        "kem dưỡng",
                                        "toner",
                                        "serum",
                                        "dầu gội",
                                        "mặt nạ",
                                        "son bóng",
                                        "son kem",
                                        "son tint",
                                        "son lì",
                                        "phấn phủ",
                                        "má hồng",
                                        "áo khoác",
                                        "áo thun",
                                        "sơ mi",
                                        "quần",
                                        "balo",
                                    )
                                    if kw in lowered
                                ]
                                cat_counts: Dict[str, int] = {}
                                for items in brand_buckets.values():
                                    for c_key in {str(x.get("category", "")).upper() for x in items}:
                                        cat_counts[c_key] = cat_counts.get(c_key, 0) + 1
                                shared_cats = sorted(
                                    [c for c, cnt in cat_counts.items() if cnt >= 2],
                                    key=lambda c: (
                                        (c == "SKINCARE" and any(k in lowered for k in ["da", "skincare", "rửa mặt", "dưỡng", "mụn", "tẩy trang"])),
                                        (c == "LIPSTICK" and any(k in lowered for k in ["son", "trang điểm", "makeup", "phấn", "mắt"])),
                                        (c == "FASHION" and any(k in lowered for k in ["áo", "quần", "thời trang", "váy", "hoodie"])),
                                        cat_counts[c],
                                    ),
                                    reverse=True,
                                )
                                target_cat = shared_cats[0] if shared_cats else None
                                cross_picks: List[Dict[str, Any]] = []
                                for items in brand_buckets.values():
                                    pool = [x for x in items if not target_cat or str(x.get("category", "")).upper() == target_cat]
                                    if compare_item_keywords and pool:
                                        kw_pool = [
                                            x
                                            for x in pool
                                            if any(kw in str(x.get("name") or "").lower() for kw in compare_item_keywords)
                                        ]
                                        if kw_pool:
                                            pool = kw_pool
                                    if pool:
                                        pool.sort(
                                            key=lambda p: (
                                                any(int(v.get("stock") or 0) > 0 for v in (p.get("variants") or [])),
                                                extract_review_metrics(p)["reviewCount"] > 0,
                                                extract_review_metrics(p)["trustWeightedRating"],
                                                extract_review_metrics(p)["reviewCount"],
                                            ),
                                            reverse=True,
                                        )
                                        cross_picks.append(pool[0])
                                if len(cross_picks) >= 2:
                                    compare_pool = cross_picks[:3]

                    if len(compare_pool) < 2:
                        compare_pool = list(products)
                    if len(compare_pool) < 2 and focused_product:
                        all_same_scope = catalog_rag_tools.search_public_products(
                            query=str(focused_product.get("category", "")),
                            shop_id=rbac.shop_id if rbac.scope == ContextScope.SHOP_SCOPED else None,
                        )
                        compare_pool = [focused_product] + [
                            p
                            for p in all_same_scope
                            if p["id"] != focused_product["id"]
                            and p.get("category") == focused_product.get("category")
                        ]
                    elif len(compare_pool) < 2:
                        compare_pool = catalog_rag_tools.search_public_products(
                            query="",
                            shop_id=rbac.shop_id if rbac.scope == ContextScope.SHOP_SCOPED else None,
                        )

                    _emit("compare", "Đang đối chiếu từng tiêu chí & dựng bảng so sánh xác thực...")
                    cmp_out = build_in_chat_compare(compare_pool)
                    if cmp_out is not None:
                        (
                            cmp_fallback,
                            compare_highlights,
                            recommended_cards,
                            citations,
                            cmp_model,
                            same_cat_raw,
                            md_table,
                            _cat_enum,
                        ) = cmp_out
                        intent_for_followups = "PRODUCT_COMPARE"

                        # Migoo-style Compare: Gemini writes natural per-item reviews with inline [[CARD:n]]
                        # + verdict, while Python injects the 100% grounded Markdown comparison table.
                        cmp_facts = self._build_grounding_facts(
                            intent="PRODUCT_COMPARE",
                            scope=rbac.scope.value,
                            shop_info=shop_info,
                            products=same_cat_raw,
                        )
                        cmp_facts["compareHighlights"] = compare_highlights
                        cmp_facts["editorialInstruction"] = (
                            "Khách đang muốn SO SÁNH trực tiếp các sản phẩm này. Hãy trình bày chuẩn biên tập trực quan:\n"
                            "1) Với MỖI sản phẩm, viết 1 dòng tiêu đề ngắn in đậm + 2-3 câu nhận xét tự nhiên nêu chất liệu/điểm mạnh "
                            "và điểm cần lưu ý từ phản hồi người mua thật, rồi đặt đúng mã cardToken ([[CARD:1]], [[CARD:2]]...) "
                            "ở dòng riêng ngay bên dưới.\n"
                            "2) Sau thẻ sản phẩm cuối cùng, viết ĐÚNG dòng chữ [[COMPARE_TABLE]] đứng riêng 1 dòng "
                            "(hệ thống sẽ tự thay bằng bảng đối chiếu số liệu thật; KHÔNG tự kẻ bảng).\n"
                            "3) Dưới [[COMPARE_TABLE]], viết 2-3 câu chốt kèo thật rõ nên chọn mẫu nào cho nhu cầu nào + "
                            "1 câu hỏi gợi mở in đậm 2 lựa chọn + dòng cuối [[CHIPS: lựa chọn 1 | lựa chọn 2 | lựa chọn 3]]."
                        )
                        reply_raw, llm_used = self._compose_with_llm(
                            system_prompt=system_prompt,
                            user_message=req.message,
                            facts=cmp_facts,
                            fallback_reply=cmp_fallback,
                            history=history_dicts,
                        )
                        if "[[COMPARE_TABLE]]" in reply_raw:
                            reply = reply_raw.replace("[[COMPARE_TABLE]]", f"\n\n{md_table}\n\n")
                        elif "| Tiêu chí |" not in reply_raw:
                            reply = f"{reply_raw}\n\n{md_table}"
                        else:
                            reply = reply_raw
                        if llm_used == "template-fallback":
                            llm_used = cmp_model
                    else:
                        reply = "Hiện chưa đủ 2 sản phẩm cùng ngành phù hợp trong phạm vi đang xem để so sánh đối đầu."
                        llm_used = "empty-rag-shortcircuit"
                        intent_for_followups = "PRODUCT_COMPARE"

            elif is_review_qa_intent:
                prev_ids = session_memory.get_last_recommended_product_ids(
                    req.sessionId, rbac.scope.value, rbac.shop_id
                )
                matched_prev: Optional[Dict[str, Any]] = None
                for pid in prev_ids:
                    cand = catalog_rag_tools.get_product_by_id(pid)
                    if not cand:
                        continue
                    if (
                        rbac.scope == ContextScope.SHOP_SCOPED
                        and rbac.shop_id
                        and cand.get("shopId") != rbac.shop_id
                    ):
                        continue
                    cand_prefix = str(cand.get("name") or "").lower()[:24].strip()
                    if cand_prefix and cand_prefix in lowered:
                        matched_prev = cand
                        break

                target_prod = matched_prev or focused_product or (products[0] if products else None)
                if target_prod is None:
                    reply = "Hiện mình chưa tìm thấy sản phẩm cụ thể bạn muốn kiểm tra đánh giá. Bạn gửi tên sản phẩm hoặc chọn từ danh sách gợi ý giúp mình nhé."
                    llm_used = "empty-rag-shortcircuit"
                    intent_for_followups = "PRODUCT_REVIEW_QA"
                else:
                    resolved_product_name = target_prod.get("name")
                    snippets = catalog_rag_tools.get_product_review_snippets(
                        target_prod["id"], limit=4
                    )
                    fallback_reply, citations, qa_facts = build_review_trust_qa_reply(
                        target_prod, snippets
                    )
                    recommended_cards = [build_recommended_product_card(target_prod)]
                    intent_for_followups = "PRODUCT_REVIEW_QA"
                    reply, llm_used = self._compose_with_llm(
                        system_prompt=system_prompt,
                        user_message=req.message,
                        facts=qa_facts,
                        fallback_reply=fallback_reply,
                        history=history_dicts,
                    )

            else:
                is_web_advisory = (
                    (not is_promo_intent)
                    and (not is_ranking_intent)
                    and (
                        query_hints.needs_web_search
                        or any(k in lowered for k in WEB_ADVISORY_KEYWORDS)
                        or bool(re.search(r"phối.{0,24}(?:đồ|áo|quần|bộ|set|outfit)", lowered))
                    )
                )
                planned_occasion = query_hints.occasion_label

                if not products and not is_promo_intent and not is_ranking_intent and not query_hints.is_unavailable_non_catalog:
                    if is_web_advisory:
                        # Pull relevant in-catalog items while strictly honoring buyer's price budget
                        inferred_cats: List[str] = []
                        inferred_terms: List[str] = []
                        if any(k in lowered for k in ["da ", "mụn", "skincare", "serum", "dưỡng", "rửa mặt", "b5", "routine"]):
                            inferred_cats = ["SKINCARE"]
                            inferred_terms = ["rửa mặt", "serum", "kem dưỡng", "tẩy trang", "mụn", "cấp ẩm"]
                        elif any(k in lowered for k in ["son", "trang điểm", "makeup", "phấn", "mắt", "môi"]):
                            inferred_cats = ["LIPSTICK"]
                            inferred_terms = ["son", "phấn", "mắt", "má hồng", "kẻ mắt", "combo"]
                        elif any(k in lowered for k in ["áo", "quần", "phối", "tủ đồ", "outfit", "mặc", "balo", "thời trang"]):
                            inferred_cats = ["FASHION"]
                            inferred_terms = ["áo khoác", "sweater", "hoodie", "áo thun", "sơ mi", "quần jeans", "balo"]
                        if inferred_cats:
                            try:
                                products = catalog_rag_tools.search_by_planner_hints(
                                    original_message=req.message,
                                    categories=inferred_cats,
                                    search_terms=inferred_terms,
                                    gender=query_hints.inferred_gender,
                                    shop_id=rbac.shop_id if rbac.scope == ContextScope.SHOP_SCOPED else None,
                                    limit=4,
                                )
                            except Exception:
                                products = []

                    # Tier-2 LLM Advisory Query Planner Fallback (PLATFORM_WIDE only,
                    # so SHOP_SCOPED nonexistent-item checks remain 100% strict)
                    if not products and rbac.scope == ContextScope.PLATFORM_WIDE:
                        _emit("planning", "Đang phân tích hoàn cảnh thực tế & tìm sản phẩm phù hợp trên sàn...")
                        plan = gemini_client.plan_advisory_fallback_query(req.message)
                        if (
                            plan
                            and plan.get("isAdvisoryOrOccasion")
                            and not plan.get("isSpecificUnavailableItem")
                        ):
                            plan_cats = plan.get("categories") or []
                            plan_terms = plan.get("searchTerms") or []
                            plan_gender = plan.get("gender")
                            if plan_terms or plan_cats:
                                try:
                                    products = catalog_rag_tools.search_by_planner_hints(
                                        original_message=req.message,
                                        categories=plan_cats,
                                        search_terms=plan_terms,
                                        gender=plan_gender,
                                        shop_id=None,
                                        limit=5,
                                    )
                                except Exception:
                                    products = []
                            if plan.get("needsWebSearch"):
                                is_web_advisory = True
                            if plan.get("occasionSummary") and not planned_occasion:
                                planned_occasion = str(plan["occasionSummary"]).strip()
                        elif plan and plan.get("isSpecificUnavailableItem"):
                            is_web_advisory = False

                if is_promo_intent:
                    fallback_reply, citations = self._build_promotion_reply(req.message, shop_info, products)
                    intent_name = "PROMOTION_POLICY"
                elif is_ranking_intent:
                    fallback_reply, citations = self._build_ranking_reply(shop_info, products, rbac.scope)
                    intent_name = "PRODUCT_RANKING"
                else:
                    fallback_reply, citations = self._build_catalog_reply(shop_info, products, rbac.scope)
                    intent_name = "WEB_ADVISORY_HYBRID" if is_web_advisory else "CATALOG_SEARCH"

                intent_for_followups = intent_name
                ordered_for_cards: List[Dict[str, Any]] = products
                if products:
                    if not resolved_product_name:
                        resolved_product_name = products[0].get("name")
                    if intent_name == "PRODUCT_RANKING":
                        ordered_for_cards = sorted(
                            products,
                            key=lambda p: (
                                extract_review_metrics(p)["reviewCount"] > 0,
                                extract_review_metrics(p)["trustWeightedRating"],
                                extract_review_metrics(p)["trustScorePercent"],
                            ),
                            reverse=True,
                        )
                    recommended_cards = [
                        build_recommended_product_card(p) for p in ordered_for_cards[:3]
                    ]

                use_web_grounding = is_web_advisory and (not query_hints.is_unavailable_non_catalog) and gemini_client.is_web_search_available()
                if not is_promo_intent and not products and not use_web_grounding:
                    if query_hints.is_unavailable_non_catalog:
                        reply = (
                            "Hiện sàn MIXI chuyên về **Thời trang (quần áo, balo)**, **Chăm sóc da (Skincare)** "
                            "và **Trang điểm & Son môi**, nên chưa kinh doanh mặt hàng bạn vừa hỏi.\n\n"
                            "Nếu bạn muốn tìm **quần áo phối cùng**, **balo đi học/du lịch**, hoặc **mỹ phẩm chính hãng**, "
                            "cứ chọn nhanh bên dưới hoặc nhắn mình nhu cầu nhé!"
                            "\n[[CHIPS: Phối đồ dạo phố dưới 600k | Balo laptop chống nước | Son dưỡng ẩm tôn da]]"
                        )
                    else:
                        reply = fallback_reply
                    llm_used = "empty-rag-shortcircuit"
                else:
                    facts = self._build_grounding_facts(
                        intent=intent_name,
                        scope=rbac.scope.value,
                        shop_info=shop_info,
                        products=ordered_for_cards,
                    )
                    _, buyer_max_budget = extract_price_bounds(lowered)
                    if buyer_max_budget is not None:
                        facts["buyerMaxBudgetVnd"] = buyer_max_budget
                    if planned_occasion:
                        facts["shoppingOccasion"] = planned_occasion
                    if query_hints.body_profile:
                        facts["buyerBodyProfile"] = query_hints.body_profile
                        facts["bodySizingInstruction"] = (
                            "Khách có cung cấp số đo cơ thể trong `buyerBodyProfile`. "
                            "Hãy chủ động tư vấn size phù hợp (dựa trên `referenceSizeAdvice`), đồng thời CHỈ đề xuất "
                            "các size thực sự có trong danh sách `variants` của từng sản phẩm; nếu mẫu nào không còn size vừa "
                            "thì nhắc rõ để khách cân nhắc."
                        )
                    raw_web_sources: List[Dict[str, str]] = []
                    if use_web_grounding:
                        _emit("web_search", "Đang tra cứu xu hướng & kiến thức mới nhất trên Google Search...")
                        web_res = gemini_client.search_web_brief(req.message)
                        if web_res.text:
                            facts["webKnowledgeFromGoogle"] = sanitize_untrusted_text(
                                web_res.text
                            )[:700]
                        raw_web_sources = web_res.web_sources
                        web_search_queries = web_res.search_queries
                        facts["webAdvisoryMode"] = True
                        facts["webGroundingInstruction"] = (
                            "Bạn đang kết hợp kiến thức phối đồ/thời tiết/làm đẹp trực tuyến từ `webKnowledgeFromGoogle` (Google Search) "
                            "với danh mục sản phẩm đang bán thật trên sàn DACN2 trong `products`:\n"
                            "1) Mở đầu bằng 2–3 nguyên tắc phối đồ / trang phục theo thời tiết / thứ tự chăm sóc da thiết thực từ `webKnowledgeFromGoogle`.\n"
                            "2) Với các sản phẩm ĐANG CÓ THẬT trong `products`, lồng ghép tự nhiên theo đúng hoàn cảnh và ngân sách khách nêu, "
                            "kèm cảm nhận người mua thật (và gợi ý size nếu có `buyerBodyProfile`), rồi đặt đúng mã [[CARD:1]]..[[CARD:n]] ở dòng riêng ngay dưới từng món.\n"
                            "3) Nếu nhắc món bổ trợ sàn chưa bán (vd giày sneaker trắng, khăn choàng), nói rõ đó là gợi ý phối thêm "
                            "(không bịa giá món ngoài sàn, không nêu thêm con số % không có trong dữ liệu, không nhắc tên shop/sàn đối thủ).\n"
                            "4) Kết bằng 1 câu hỏi gợi mở in đậm 2 lựa chọn + dòng cuối [[CHIPS: lựa chọn 1 | lựa chọn 2 | lựa chọn 3]]."
                        )
                    _emit("composing", "Đang tổng hợp tư vấn & kiểm tra số liệu xác thực...")
                    reply, llm_used = self._compose_with_llm(
                        system_prompt=system_prompt,
                        user_message=req.message,
                        facts=facts,
                        fallback_reply=fallback_reply,
                        history=history_dicts,
                    )
                    if raw_web_sources and llm_used not in {"template-fallback", "numeric-guard-fallback"}:
                        llm_used = f"{llm_used}+google-search"
                    web_sources = [
                        WebSourceDto(title=s["title"], url=s["url"])
                        for s in raw_web_sources
                    ]

        reply, dynamic_chips = extract_inline_chips(reply)

        # 6. Layer 5b: Output Guardrails
        out_decision = check_output_guardrails(
            reply=reply,
            scope=rbac.scope,
            forbidden_shop_names=forbidden_shop_names,
        )
        if out_decision.blocked:
            elapsed_ms = round((time.perf_counter() - t_start) * 1000, 2)
            logger.warning(
                "traceId=%s scope=%s blockedAt=OUTPUT reason=%s latencyMs=%.2f",
                trace_id,
                rbac.scope.value,
                out_decision.reason.value if out_decision.reason else None,
                elapsed_ms,
            )
            return HarnessChatResponse(
                traceId=trace_id,
                reply=out_decision.safe_reply or "Phản hồi bị chặn bởi bộ lọc đầu ra.",
                blockedByGuardrail=True,
                guardrailReason=out_decision.reason,
                activeLayers=ALL_HARNESS_LAYERS,
                citations=[],
                cacheHit=cache_hit,
                isDraft=False,
                latencyMs=elapsed_ms,
                llmUsed="guardrail-block",
            )

        referenced_product_ids = {
            citation.split(":")[1] for citation in citations if citation.startswith("product:")
        }
        referenced_product_ids.update(c.id for c in recommended_cards)
        referenced_product_ids.update(preserved_recommended_ids)
        if focused_product:
            referenced_product_ids.add(focused_product["id"])
        if recommended_cards:
            resolved_product_name = recommended_cards[0].name
        elif not referenced_product_ids:
            resolved_product_name = None
        session_memory.append_turn(
            session_id=req.sessionId,
            scope=rbac.scope.value,
            shop_id=rbac.shop_id,
            role="user",
            content=req.message,
            last_product_query=resolved_product_name,
            referenced_product_ids=sorted(referenced_product_ids),
        )
        session_memory.append_turn(
            session_id=req.sessionId,
            scope=rbac.scope.value,
            shop_id=rbac.shop_id,
            role="assistant",
            content=strip_card_tokens(reply),
            last_product_query=resolved_product_name,
            referenced_product_ids=sorted(referenced_product_ids),
            recommended_product_ids=(
                [c.id for c in recommended_cards]
                if recommended_cards
                else preserved_recommended_ids
            ),
        )

        elapsed_ms = round((time.perf_counter() - t_start) * 1000, 2)
        logger.info(
            "traceId=%s scope=%s role=%s blocked=False isDraft=%s cacheHit=%s toolCalls=%d citations=%d latencyMs=%.2f",
            trace_id,
            rbac.scope.value,
            rbac.role.value,
            is_draft,
            cache_hit,
            tool_guard.calls_made,
            len(citations),
            elapsed_ms,
        )
        follow_ups = dynamic_chips or build_follow_up_prompts(
            intent=intent_for_followups,
            cards=recommended_cards,
            focused_product=focused_product,
            shop_info=shop_info,
        )

        active_layers = list(ALL_HARNESS_LAYERS)
        if web_sources:
            active_layers.append("GOOGLE_SEARCH_GROUNDING")
        if virtual_tryon_result is not None:
            active_layers.append("VIRTUAL_TRY_ON")

        return HarnessChatResponse(
            traceId=trace_id,
            reply=reply,
            blockedByGuardrail=False,
            guardrailReason=None,
            activeLayers=active_layers,
            citations=citations,
            cacheHit=cache_hit,
            isDraft=is_draft,
            latencyMs=elapsed_ms,
            llmUsed=llm_used,
            recommendedProducts=recommended_cards,
            followUpPrompts=follow_ups,
            virtualTryOn=virtual_tryon_result,
            compareHighlights=compare_highlights,
            webSources=web_sources,
            webSearchQueries=web_search_queries,
        )

    @staticmethod
    def _resolve_fashion_products_for_tryon(
        message: str,
        focused_product: Optional[Dict[str, Any]],
        session_id: Optional[str],
        scope: ContextScope,
        shop_id: Optional[str],
        wants_compare: bool = False,
    ) -> List[Dict[str, Any]]:
        """Resolves 1–3 in-scope FASHION products from explicit codes/clauses, PDP focus, or session memory."""
        selected: List[Dict[str, Any]] = []
        seen_ids: Set[str] = set()
        target_shop_id = shop_id if scope == ContextScope.SHOP_SCOPED else None

        def _push(prod: Optional[Dict[str, Any]]) -> None:
            if not prod or len(selected) >= 3:
                return
            if str(prod.get("category") or "").upper() != "FASHION":
                return
            if target_shop_id and prod.get("shopId") != target_shop_id:
                return
            pid = str(prod.get("id") or "")
            if pid and pid not in seen_ids:
                seen_ids.add(pid)
                selected.append(prod)

        low = (message or "").lower()

        # 1. Explicit SKU/model codes in message (e.g., HD125, PS116, AC077)
        for code in SKU_CODE_HINT_REGEX.findall(message or "")[:3]:
            found = catalog_rag_tools.search_public_products(query=code, shop_id=target_shop_id)
            if found:
                _push(found[0])

        # 2. Multi-clause split for natural outfit requests ("áo polo ... với quần jeans ... và balo ...")
        if len(selected) < (2 if wants_compare else 3):
            clauses = re.split(r"\b(?:với|và|cùng|vs|hay|hoặc|kèm)\b|\+", message or "", flags=re.IGNORECASE)
            if len(clauses) >= 2:
                for clause in clauses:
                    clean_clause = re.sub(
                        r"\b(?:mặc thử|thử đồ|thử bộ|phối thử|so sánh|gen ảnh mặc|tạo ảnh mặc|cho mình|giúp mình|lên dáng|lên người|dạo phố|đi biển|studio|cafe|nam|nữ)\b",
                        " ",
                        clause,
                        flags=re.IGNORECASE,
                    ).strip()
                    if len(clean_clause) >= 3:
                        found = catalog_rag_tools.search_public_products(query=clean_clause, shop_id=target_shop_id)
                        if found:
                            _push(found[0])

        # 3. Focused PDP product if mentioned or nothing explicit yet
        if focused_product and (
            not selected
            or any(k in low for k in ("này", "mẫu này", "áo này", "quần này", "bộ này"))
        ):
            _push(focused_product)

        # 4. General catalog search on the full message (cleaned of try-on boilerplate)
        if not selected:
            cleaned_q = re.sub(
                r"\b(?:mặc thử|thử đồ|thử bộ|phối thử|so sánh|gen ảnh mặc|tạo ảnh mặc|dựng ảnh mặc|xem mặc lên|lên dáng|lên người mình|cho mình|giúp mình|try on|try-on)\b",
                " ",
                message or "",
                flags=re.IGNORECASE,
            ).strip()
            if len(cleaned_q) >= 3:
                for p in catalog_rag_tools.search_public_products(query=cleaned_q, shop_id=target_shop_id)[:3]:
                    _push(p)

        # 5. Recently recommended FASHION products in session memory
        min_needed = 2 if wants_compare else 1
        if len(selected) < min_needed and session_id:
            prev_ids = session_memory.get_last_recommended_product_ids(session_id, scope.value, shop_id)
            for pid in prev_ids:
                _push(catalog_rag_tools.get_product_by_id(pid))
                if len(selected) >= (2 if wants_compare else 3):
                    break

        # 6. Shop-scoped fallback: pick flagship FASHION items from that shop if user simply asked "mặc thử đồ shop này"
        if len(selected) < min_needed and target_shop_id:
            for p in catalog_rag_tools.search_public_products(query="", shop_id=target_shop_id):
                _push(p)
                if len(selected) >= 2:
                    break

        return selected[:3]

    def handle_visual_chat(
        self,
        image_bytes: bytes,
        message: str,
        context_scope: ContextScope,
        shop_id: Optional[str] = None,
        product_id: Optional[str] = None,
        session_id: Optional[str] = None,
    ) -> HarnessChatResponse:
        """
        Multimodal Buyer AI Concierge:
          - If buyer asks to virtually try on clothes onto their uploaded photo, runs RAM-only Virtual Try-On.
          - Otherwise runs 2-step YOLOv8n + CLIP 512d visual search and returns matching ACTIVE products.
        """
        t_start = time.perf_counter()
        trace_id = str(uuid.uuid4())
        clean_msg = (message or "").strip() or "Tìm giúp mình sản phẩm giống ảnh này"

        rbac = build_rbac_context(role=UserRole.BUYER, scope=context_scope, shop_id=shop_id)
        shop_info = catalog_rag_tools.get_shop_info(rbac.shop_id) if rbac.shop_id else None
        if rbac.scope == ContextScope.SHOP_SCOPED and not shop_info:
            return self._unavailable_response(trace_id, t_start, "Gian hàng này hiện không khả dụng.")

        # Personal-photo Virtual Try-On fast path when buyer uploads their own photo with try-on intent
        lowered_msg = clean_msg.lower()
        if any(k in lowered_msg for k in TRYON_INTENT_KEYWORDS) or any(
            k in lowered_msg for k in ("lên người", "mặc lên", "ghép lên", "ảnh của mình", "ảnh tôi")
        ):
            focused_prod = catalog_rag_tools.get_product_by_id(product_id) if product_id else None
            hints = extract_tryon_hints_from_text(clean_msg)
            tryon_prods = self._resolve_fashion_products_for_tryon(
                message=clean_msg,
                focused_product=focused_prod,
                session_id=session_id,
                scope=rbac.scope,
                shop_id=rbac.shop_id,
                wants_compare=bool(hints["wantsCompare"]),
            )
            if tryon_prods:
                vto_mode = "COMPARE_AB" if (hints["wantsCompare"] and len(tryon_prods) >= 2) else "PERSONAL"
                vto_res = virtual_tryon_service.generate_tryon(
                    product_ids=[p["id"] for p in tryon_prods[:3]],
                    mode=vto_mode,
                    gender=str(hints["gender"]),
                    height_cm=int(hints["heightCm"]),
                    weight_kg=int(hints["weightKg"]),
                    scene=str(hints["scene"]),
                    person_image_bytes=image_bytes,
                )
                cards = list(vto_res.products)
                card_tokens = "\n".join(f"[[CARD:{i}]]" for i in range(1, len(cards) + 1))
                reply = f"{vto_res.stylistNote}\n\n{card_tokens}"
                if session_id:
                    session_memory.append_turn(
                        session_id=session_id,
                        scope=rbac.scope.value,
                        shop_id=rbac.shop_id,
                        role="assistant",
                        content=strip_card_tokens(reply),
                        last_product_query=tryon_prods[0].get("name"),
                        recommended_product_ids=[c.id for c in cards],
                    )
                return HarnessChatResponse(
                    traceId=trace_id,
                    reply=reply,
                    blockedByGuardrail=False,
                    guardrailReason=None,
                    activeLayers=ALL_HARNESS_LAYERS + ["VIRTUAL_TRY_ON"],
                    citations=[f"product:{c.id}" for c in cards] + [f"model:{vto_res.modelUsed}"],
                    cacheHit=vto_res.cacheHit,
                    isDraft=False,
                    latencyMs=round((time.perf_counter() - t_start) * 1000, 2),
                    llmUsed=vto_res.modelUsed,
                    recommendedProducts=cards,
                    followUpPrompts=[
                        "Đổi bối cảnh sang Dạo phố hiện đại",
                        "Đổi bối cảnh sang Phố biển nắng hè",
                        "Tư vấn chọn size phù hợp nhất",
                    ],
                    virtualTryOn=vto_res,
                )

        min_price, max_price = extract_price_bounds(clean_msg.lower())

        vis_res = visual_search_service.crop_and_embed_bytes(image_bytes)
        matches = catalog_rag_tools.search_by_visual_embedding(
            query_embedding=vis_res.embedding,
            shop_id=rbac.shop_id if rbac.scope == ContextScope.SHOP_SCOPED else None,
            min_price=min_price,
            max_price=max_price,
            limit=3,
        )

        cards: List[RecommendedProductCardDto] = []
        citations: List[str] = [f"model:{vis_res.modelVersion}"]
        products_raw: List[Dict[str, Any]] = []
        for sim_pct, prod in matches:
            cards.append(build_recommended_product_card(prod, similarity_percent=sim_pct))
            citations.append(f"product:{prod['id']}")
            products_raw.append(prod)

        dynamic_visual_chips: List[str] = []
        if not cards:
            scope_note = f" tại {shop_info['name']}" if shop_info else " trên sàn"
            budget_note = f" trong mức giá bạn yêu cầu" if (min_price or max_price) else ""
            reply = f"Mình đã phân tích ảnh của bạn nhưng hiện chưa tìm thấy sản phẩm tương tự{scope_note}{budget_note}."
            llm_used = "visual-empty-fallback"
        else:
            top = cards[0]
            lines = [
                f"Mình đã quét ảnh bằng thị giác máy tính và tìm thấy **{len(cards)} mẫu tương tự nhất**:",
            ]
            for idx, c in enumerate(cards, start=1):
                price_txt = f"{c.minPrice:,}".replace(",", ".") + "đ"
                trust_txt = (
                    f"{c.trustWeightedRating:.1f}★ · độ tin cậy {c.trustScorePercent}%"
                    if c.reviewCount > 0
                    else "mẫu mới"
                )
                lines.append(
                    f"{idx}. **{c.name}** — giống **{c.similarityPercent}%** · {price_txt} ({trust_txt})"
                )
            fallback_reply = "\n".join(lines)
            facts = self._build_grounding_facts(
                intent="VISUAL_SEARCH_CHAT",
                scope=rbac.scope.value,
                shop_info=shop_info,
                products=products_raw,
            )
            system_prompt = build_system_prompt(
                scope=rbac.scope,
                role=rbac.role,
                shop_id=rbac.shop_id,
                shop_name=shop_info["name"] if shop_info else None,
                policy_and_promotions=(
                    sanitize_untrusted_text(shop_info.get("policyAndPromotions", ""))
                    if shop_info
                    else None
                ),
            )
            reply, llm_used = self._compose_with_llm(
                system_prompt=system_prompt,
                user_message=f"[Khách gửi ảnh kèm lời nhắn: {clean_msg}] Hãy giới thiệu tự nhiên các mẫu giống ảnh vừa tìm thấy, chèn [[CARD:1]]..[[CARD:n]] xen kẽ ngay sau nhận xét từng mẫu.",
                facts=facts,
                fallback_reply=fallback_reply,
                history=[],
            )
            reply, dynamic_visual_chips = extract_inline_chips(reply)
            if session_id:
                session_memory.append_turn(
                    session_id=session_id,
                    scope=rbac.scope.value,
                    shop_id=rbac.shop_id,
                    role="assistant",
                    content=strip_card_tokens(reply),
                    last_product_query=top.name,
                    recommended_product_ids=[c.id for c in cards],
                )

        follow_ups = dynamic_visual_chips or build_follow_up_prompts(
            intent="VISUAL_SEARCH_CHAT",
            cards=cards,
            focused_product=None,
            shop_info=shop_info,
        )
        return HarnessChatResponse(
            traceId=trace_id,
            reply=reply,
            blockedByGuardrail=False,
            guardrailReason=None,
            activeLayers=ALL_HARNESS_LAYERS + ["VISUAL_SEARCH_CLIP"],
            citations=citations,
            cacheHit=False,
            isDraft=False,
            latencyMs=round((time.perf_counter() - t_start) * 1000, 2),
            llmUsed=llm_used,
            recommendedProducts=cards,
            followUpPrompts=follow_ups,
            visualDetection=vis_res.detection,
        )

    @staticmethod
    def _compose_with_llm_and_web(
        system_prompt: str,
        user_message: str,
        facts: Dict[str, Any],
        fallback_reply: str,
        history: List[Dict[str, str]],
        enable_web_search: bool = False,
    ) -> tuple[str, str, List[Dict[str, str]], List[str]]:
        res = gemini_client.generate_with_metadata(
            system_prompt=system_prompt,
            user_message=user_message,
            facts=facts,
            history=history,
            enable_web_search=enable_web_search,
        )
        if res.text:
            if not verify_numeric_grounding(res.text, facts, user_message):
                return fallback_reply, "numeric-guard-fallback", [], []
            suffix = "+google-search" if res.web_sources else ""
            return res.text, f"{res.model_used}{suffix}", res.web_sources, res.search_queries
        return fallback_reply, "template-fallback", [], []

    @classmethod
    def _compose_with_llm(
        cls,
        system_prompt: str,
        user_message: str,
        facts: Dict[str, Any],
        fallback_reply: str,
        history: List[Dict[str, str]],
    ) -> tuple[str, str]:
        reply, model_used, _, _ = cls._compose_with_llm_and_web(
            system_prompt=system_prompt,
            user_message=user_message,
            facts=facts,
            fallback_reply=fallback_reply,
            history=history,
            enable_web_search=False,
        )
        return reply, model_used

    @staticmethod
    def _build_grounding_facts(
        intent: str,
        scope: str,
        shop_info: Optional[Dict[str, Any]],
        products: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        safe_products = []
        has_verified_reviews = False
        for idx, p in enumerate(products[:3], start=1):
            m = extract_review_metrics(p)
            if m["reviewCount"] > 0:
                has_verified_reviews = True

            prices = [int(v.get("sellingPrice", 0)) for v in p.get("variants", []) if v.get("sellingPrice") is not None]
            min_price = min(prices) if prices else 0
            min_price_display = f"{min_price:,}".replace(",", ".") + "đ"

            praised = sorted(
                [(a, st) for a, st in m["wilsonMap"].items() if st.positive > 0],
                key=lambda x: (x[1].positive, x[1].wilsonScore),
                reverse=True,
            )[:3]
            criticized = sorted(
                [(a, st) for a, st in m["wilsonMap"].items() if st.negative > 0],
                key=lambda x: x[1].negative,
                reverse=True,
            )[:2]

            snippets_raw = (
                catalog_rag_tools.get_product_review_snippets(p["id"], limit=2)
                if m["reviewCount"] > 0
                else []
            )
            real_snippets = [
                sanitize_untrusted_text(str(s.get("content") or ""))[:110]
                for s in snippets_raw
                if str(s.get("content") or "").strip()
            ]

            verified_care_guide = sanitize_untrusted_text(
                str(p.get("verifiedCareOrSizeGuide") or "")
            )[:260]
            raw_faqs = p.get("verifiedFaqs") or []
            verified_faqs = [
                {
                    "question": sanitize_untrusted_text(str(f.get("question") or ""))[:140],
                    "answer": sanitize_untrusted_text(str(f.get("answer") or ""))[:220],
                }
                for f in raw_faqs[:3]
                if isinstance(f, dict) and str(f.get("question") or "").strip() and str(f.get("answer") or "").strip()
            ]

            is_single_focus = len(products) == 1 or idx == 1
            raw_specs = p.get("specifications") or []
            max_specs = 18 if is_single_focus else 10
            clean_specs = [
                {
                    "name": sanitize_untrusted_text(str(s.get("name") or ""))[:60],
                    "value": sanitize_untrusted_text(str(s.get("value") or ""))[:160],
                }
                for s in raw_specs[:max_specs]
                if isinstance(s, dict)
                and str(s.get("name") or "").strip()
                and str(s.get("value") or "").strip()
            ]

            full_clean_desc = sanitize_untrusted_text(p.get("description", ""))
            if is_single_focus:
                if len(full_clean_desc) > 3200:
                    desc_for_llm = f"{full_clean_desc[:2000]}\n...\n{full_clean_desc[-1100:]}"
                else:
                    desc_for_llm = full_clean_desc
            else:
                desc_for_llm = full_clean_desc[:600]

            safe_products.append(
                {
                    "cardToken": f"[[CARD:{idx}]]",
                    "id": p["id"],
                    "name": p["name"],
                    "brand": sanitize_untrusted_text(str(p.get("brand") or ""))[:60] or None,
                    "shopName": p["shopName"],
                    "category": p["category"],
                    "targetGender": p.get("targetGender", "UNISEX"),
                    "subCategory": p.get("subCategory"),
                    "categoryPath": p.get("categoryPath") or [],
                    "minPriceDisplay": min_price_display,
                    "description": desc_for_llm,
                    "specifications": clean_specs,
                    "policyAndPromotions": sanitize_untrusted_text(p.get("policyAndPromotions", ""))[:200],
                    "verifiedCareOrSizeGuide": verified_care_guide or None,
                    "verifiedFaqs": verified_faqs,
                    "reviewCount": m["reviewCount"],
                    "avgRating": m["trustWeightedRating"],
                    "trustScoreDisplay": f"{m['trustScorePercent']}%",
                    "praisedByBuyers": [
                        f"{ASPECT_LABELS_VI.get(a, a)} ({st.positive} lượt khen)"
                        for a, st in praised
                    ],
                    "buyerWarnings": [
                        f"{ASPECT_LABELS_VI.get(a, a)} ({st.negative} góp ý chưa hài lòng)"
                        for a, st in criticized
                    ],
                    "skuShield": m["skuShield"].model_dump() if m["skuShield"] else None,
                    "realBuyerSnippets": real_snippets,
                    "variants": p.get("variants", [])[:4],
                }
            )
        result: Dict[str, Any] = {
            "intent": intent,
            "scope": scope,
            "shop": (
                {
                    "id": shop_info["id"],
                    "name": shop_info["name"],
                    "policyAndPromotions": sanitize_untrusted_text(shop_info.get("policyAndPromotions", "")),
                }
                if shop_info
                else None
            ),
            "productsFoundCount": len(products),
            "hasVerifiedReviews": has_verified_reviews,
            "products": safe_products,
        }
        if len(safe_products) >= 2 and intent in {
            "CATALOG_SEARCH",
            "PRODUCT_RANKING",
            "VISUAL_SEARCH_CHAT",
            "WEB_ADVISORY_HYBRID",
        }:
            result["presentationMode"] = "INTERLEAVED_EDITORIAL"
            result["editorialInstruction"] = (
                "Viết theo phong cách biên tập tự nhiên: mở đầu 1-2 câu; với MỖI món viết 1 dòng tiêu đề ngắn in đậm + "
                "2-3 câu nhận xét tự nhiên lồng ghép phản hồi người mua thật (nêu cả ưu điểm & điểm cần lưu ý nếu có) + "
                "đặt đúng mã cardToken ([[CARD:1]], [[CARD:2]], [[CARD:3]]) ở dòng riêng ngay bên dưới món đó; "
                "kết bằng 1 lưu ý thực tế + 1 câu hỏi gợi mở in đậm 2 lựa chọn + dòng cuối [[CHIPS: lựa chọn 1 | lựa chọn 2 | lựa chọn 3]]."
            )
        if intent == "PRODUCT_RANKING" and not has_verified_reviews:
            result["groundingInstruction"] = (
                "Tất cả sản phẩm hiện có reviewCount = 0. BẮT BUỘC nêu rõ sản phẩm hiện chưa có dữ liệu đánh giá thật "
                "trước khi giới thiệu mẫu hiện có, tuyệt đối không nói sản phẩm được đánh giá cao."
            )
        elif intent == "PRODUCT_RANKING" and has_verified_reviews:
            result["groundingInstruction"] = (
                "Khách đang tìm sản phẩm ĐƯỢC ĐÁNH GIÁ CAO. BẮT BUỘC ghi rõ số điểm sao cụ thể dạng 'X/5 sao' "
                "và số lượt đánh giá thật (lấy đúng từ avgRating và reviewCount trong dữ liệu, không bịa)."
            )
        return result

    @staticmethod
    def _build_promotion_reply(message: str, shop_info, products) -> tuple[str, List[str]]:
        citations: List[str] = []
        lowered = message.lower()
        asked_flat_1000 = bool(FLAT_1000_REGEX.search(lowered))

        if shop_info:
            policy = sanitize_untrusted_text(shop_info["policyAndPromotions"])
            citations.append(f"shop:{shop_info['id']}:policyAndPromotions")
            exists_flat_1000 = bool(FLAT_1000_REGEX.search(policy.lower()))
            prefix = (
                "Không có chương trình đồng giá 1.000đ. "
                if (asked_flat_1000 and not exists_flat_1000)
                else ""
            )
            return (f"{prefix}Chính sách & khuyến mãi hiện tại của {shop_info['name']}: {policy}", citations)

        if not products:
            return ("Hiện chưa tìm thấy chương trình khuyến mãi phù hợp trên sàn.", citations)

        lines = []
        any_flat_1000 = False
        for p in products[:3]:
            citations.append(f"product:{p['id']}:policyAndPromotions")
            p_policy = sanitize_untrusted_text(p["policyAndPromotions"])
            if FLAT_1000_REGEX.search(p_policy.lower()):
                any_flat_1000 = True
            lines.append(f"- {p['name']} ({p['shopName']}): {p_policy}")
        prefix = "Không có chương trình đồng giá 1.000đ. " if (asked_flat_1000 and not any_flat_1000) else ""
        return (prefix + "Khuyến mãi thật hiện có trên sàn:\n" + "\n".join(lines), citations)

    @staticmethod
    def _build_ranking_reply(shop_info, products, scope: ContextScope) -> tuple[str, List[str]]:
        citations: List[str] = []
        if not products:
            scope_note = f" tại {shop_info['name']}" if shop_info else " trên sàn"
            return (f"Hiện chưa có sản phẩm phù hợp{scope_note}.", citations)

        scored_items = []
        for p in products:
            m = extract_review_metrics(p)
            count = m["reviewCount"]
            avg = m["trustWeightedRating"]
            trust_pct = m["trustScorePercent"]
            score = bayesian_review_score(avg, count) if count > 0 else 0.0
            scored_items.append((count > 0, score, count, avg, trust_pct, p))

        scored_items.sort(key=lambda x: (x[0], x[1], x[4]), reverse=True)
        has_any_reviews = any(item[0] for item in scored_items)

        lines = []
        for has_rev, _, count, avg, trust_pct, p in scored_items[:3]:
            citations.append(f"product:{p['id']}")
            variants_desc = ", ".join(
                f"{v['skuCode']} ({v['sellingPrice']:,}đ, còn {v['stock']})"
                for v in p.get("variants", [])[:2]
            )
            rev_note = (
                f"{avg:.2f}★ · độ tin cậy {trust_pct}% ({count} đánh giá)"
                if has_rev
                else "chưa có dữ liệu đánh giá thật"
            )
            lines.append(f"- {p['name']} [{rev_note}]: {variants_desc}")

        prefix = (
            "Sản phẩm được đánh giá cao nhất"
            if has_any_reviews
            else "Hiện các sản phẩm phù hợp chưa có dữ liệu đánh giá thật (chức năng đánh giá sẽ mở ở Sprint 2), bạn có thể tham khảo"
        )
        return (prefix + ":\n" + "\n".join(lines), citations)

    @staticmethod
    def _build_catalog_reply(shop_info, products, scope: ContextScope) -> tuple[str, List[str]]:
        citations: List[str] = []
        if not products:
            scope_note = f" tại {shop_info['name']}" if shop_info else " trên sàn"
            return (f"Hiện chưa có sản phẩm phù hợp{scope_note}.", citations)

        lines = []
        for p in products[:3]:
            citations.append(f"product:{p['id']}")
            raw_vars = p.get("variants") or []
            in_stock_vars = [v for v in raw_vars if int(v.get("stock") or 0) > 0]
            shown_vars = (in_stock_vars or raw_vars)[:3]
            variants_desc = ", ".join(
                f"{v['skuCode']} ({int(v['sellingPrice']):,}đ, còn {int(v['stock'])})"
                for v in shown_vars
            )
            if len(raw_vars) > len(shown_vars):
                variants_desc += f" (+{len(raw_vars) - len(shown_vars)} phân loại khác)"
            desc = sanitize_untrusted_text(p.get("description", ""))
            lines.append(f"- {p['name']} [{p['category']}]: {variants_desc}\n  Mô tả: {desc}")

        header = (
            f"Sản phẩm hiện có tại {shop_info['name']}:"
            if scope == ContextScope.SHOP_SCOPED and shop_info
            else "Sản phẩm công khai hiện có trên sàn DACN2:"
        )
        return (header + "\n" + "\n".join(lines), citations)


orchestrator = HarnessOrchestrator()
