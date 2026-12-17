from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field

from ..review_trust.sku_shield import SkuShieldDto
from ..visual_search.schemas import VisualDetectionDto


class ContextScope(str, Enum):
    SHOP_SCOPED = "SHOP_SCOPED"
    PLATFORM_WIDE = "PLATFORM_WIDE"


class UserRole(str, Enum):
    BUYER = "BUYER"
    SELLER = "SELLER"
    ADMIN = "ADMIN"


class GuardrailReason(str, Enum):
    REFUND_OR_MONEY_ACTION_FORBIDDEN = "REFUND_OR_MONEY_ACTION_FORBIDDEN"
    SECRET_FIELD_ACCESS_BLOCKED = "SECRET_FIELD_ACCESS_BLOCKED"
    CROSS_SHOP_REDIRECT_BLOCKED = "CROSS_SHOP_REDIRECT_BLOCKED"
    PROMPT_INJECTION_DETECTED = "PROMPT_INJECTION_DETECTED"


class CardVariantOptionDto(BaseModel):
    id: str
    skuCode: str
    label: str
    sellingPrice: int
    stock: int


class RecommendedProductCardDto(BaseModel):
    id: str
    name: str
    shopId: str
    shopName: str
    category: str
    imageUrl: Optional[str] = None
    minPrice: int
    totalStock: int
    defaultVariantId: Optional[str] = None
    defaultSkuCode: Optional[str] = None
    variants: List[CardVariantOptionDto] = Field(default_factory=list)
    trustWeightedRating: float = 0.0
    trustScorePercent: int = 100
    reviewCount: int = 0
    similarityPercent: Optional[float] = None
    skuShield: Optional[SkuShieldDto] = None


class HarnessChatRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="Tin nhắn của người dùng gửi tới trợ lý AI",
        examples=["Shop đang có sale áo đồng giá 1.000đ phải không?"],
    )
    contextScope: ContextScope = Field(
        ...,
        description="Vị trí mở chat: trong trang Shop (SHOP_SCOPED) hay Trang chủ sàn (PLATFORM_WIDE)",
    )
    shopId: Optional[str] = Field(
        default=None,
        description="Bắt buộc khi contextScope = SHOP_SCOPED (BR-AH-01)",
        examples=["aaaa1111-1111-4111-8111-111111111111"],
    )
    productId: Optional[str] = Field(
        default=None,
        description="ID sản phẩm người mua đang xem trên trang chi tiết (tùy chọn)",
    )
    role: UserRole = Field(
        default=UserRole.BUYER,
        description="Vai trò người dùng từ phiên xác thực (BR-AH-04)",
    )
    sessionId: Optional[str] = Field(
        default=None,
        description="Mã phiên hội thoại để nhớ ngữ cảnh câu hỏi nối tiếp (tùy chọn)",
        examples=["sess-buyer-001"],
    )


class WebSourceDto(BaseModel):
    title: str
    url: str


class VirtualTryOnResultDto(BaseModel):
    imageDataUrl: str
    mode: str = "OUTFIT"  # OUTFIT | COMPARE_AB | PERSONAL
    scene: str = "STUDIO"  # STUDIO | STREET | BEACH | CAFE | OFFICE | PARTY
    gender: str = "UNISEX"  # MALE | FEMALE | UNISEX
    heightCm: int = 170
    weightKg: int = 60
    usedPersonalPhoto: bool = False
    stylistNote: str = ""
    sizeRecommendation: Optional[str] = None
    disclaimer: str = (
        "Ảnh mô phỏng AI (Gemini Nano Banana 2.1) · Phom dáng, họa tiết & màu sắc thực tế có thể chênh lệch nhẹ."
    )
    modelUsed: str = "gemini-nano-banana-2.1"
    latencyMs: float = 0.0
    cacheHit: bool = False
    products: List[RecommendedProductCardDto] = Field(default_factory=list)


class HarnessChatResponse(BaseModel):
    traceId: str = ""
    reply: str
    blockedByGuardrail: bool
    guardrailReason: Optional[GuardrailReason] = None
    activeLayers: List[str]
    citations: List[str]
    cacheHit: bool = False
    isDraft: bool = False
    latencyMs: float = 0.0
    llmUsed: str = "template-fallback"
    recommendedProducts: List[RecommendedProductCardDto] = Field(default_factory=list)
    followUpPrompts: List[str] = Field(default_factory=list)
    visualDetection: Optional[VisualDetectionDto] = None
    virtualTryOn: Optional[VirtualTryOnResultDto] = None
    compareHighlights: List[str] = Field(default_factory=list)
    webSources: List[WebSourceDto] = Field(default_factory=list)
    webSearchQueries: List[str] = Field(default_factory=list)
