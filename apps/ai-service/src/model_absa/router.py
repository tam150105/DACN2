from fastapi import APIRouter

from .schemas import ABSAAnalyzeRequest, ABSAAnalyzeResponse, ModelInventoryResponse
from .service import absa_service

router = APIRouter(prefix="/api/v1/ai/absa", tags=["AI Model ABSA (D-024)"])


@router.get(
    "/models",
    response_model=ModelInventoryResponse,
    summary="Kiểm kê thông tin Model AI ABSA hiện tại",
)
def get_absa_model_inventory() -> ModelInventoryResponse:
    return absa_service.get_inventory()


@router.post(
    "/analyze",
    response_model=ABSAAnalyzeResponse,
    summary="Phân tích khía cạnh & cảm xúc đánh giá theo ngành hàng",
)
def analyze_review_absa(payload: ABSAAnalyzeRequest) -> ABSAAnalyzeResponse:
    return absa_service.analyze(text=payload.text, category=payload.category)
