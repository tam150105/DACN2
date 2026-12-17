"""
DACN2 New Marketplace — AI Service & 7-Layer AI Harness (`apps/ai-service`)
Owner in Sprint 1: Trần Trung Nghĩa (TV3) | Reviewer: Tâm (TV1)
"""
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .harness.router import router as harness_router
from .model_absa.router import router as absa_router
from .review_trust.router import router as review_trust_router
from .seller_ai.router import router as seller_ai_router
from .visual_search.router import router as visual_search_router

PLAYGROUND_HTML = Path(__file__).resolve().parent / "static" / "playground.html"

app = FastAPI(
    title="DACN2 AI Model & 7-Layer Harness Service",
    version="4.0.0",
    description="Reused BamiBERT v3 ABSA Model (D-024), Anti-Seeding Review Trust (D-038), 2-Step Visual Search YOLOv8n+CLIP (D-041), Buyer AI Concierge V3, and Seller Sidekick VIP Engine (DAC-35).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://muala.me",
        "https://www.muala.me",
        "https://dacn2-web.amplify.app",
        "http://127.0.0.1:5173",
        "http://localhost:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(absa_router)
app.include_router(harness_router)
app.include_router(review_trust_router)
app.include_router(seller_ai_router)
app.include_router(visual_search_router)


@app.get("/", include_in_schema=False)
def ai_test_console() -> FileResponse:
    return FileResponse(PLAYGROUND_HTML)


@app.get("/health")
def health_check() -> dict:
    return {"status": "ok", "service": "dacn2-ai-service"}
