# Implementation Plan: Sprint 1 — Multi-Channel Catalog & 7-Layer AI Harness Foundation

**Branch**: `[001-sprint1-catalog-ai-harness]` | **Date**: 2026-11-15 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-sprint1-catalog-ai-harness/spec.md`

## Summary

Triển khai lát cắt nền tảng của sàn thương mại điện tử nhiều shop mới (Sprint 1: 16/11 – 22/11/2026) gồm 3 nhánh song song cho 3 thành viên Full-stack:
1. **Core Auth & Seller Shop/SKU (`US-01`)**: Xác thực 3 vai trò (`Buyer`, `Seller`, `Admin`), quản lý Gian hàng (kèm chính sách/khuyến mãi) và Sản phẩm/SKU (`sellingPrice`, `stock`, `status`, `version`) trên `NestJS` + `MongoDB` + `React` Web.
2. **Multi-Channel Buyer Catalog (`US-02`)**: API công khai đọc/tìm kiếm/lọc sản phẩm đang `ACTIVE` (ẩn sản phẩm `INACTIVE` và các trường quản trị nội bộ ở tầng DTO/Serializer) phục vụ đồng thời giao diện **Website (`React`)** và **App điện thoại Android/iOS (`React Native / Expo`)**.
3. **Reused AI Model & 7-Layer AI Harness (`US-03`)**: Đóng gói Model AI ABSA hiện tại trên `FastAPI` và xây dựng bộ khung **AI Harness 7 lớp** (System Prompt khóa ngữ cảnh shop/sàn, RAG/Tool đọc dữ liệu thật, Phân quyền cô lập dữ liệu nội bộ shop, Guardrails chặn yêu cầu hoàn tiền & Prompt Injection, Caching, Orchestrator).

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js 20 LTS) cho Backend/Web/Mobile; Python 3.11+ cho dịch vụ AI (`FastAPI`).

**Primary Dependencies**: `NestJS` + `@nestjs/mongoose` (Backend API, RBAC, DTO serialization), `React 18 + Vite` (Website), `React Native + Expo` (Android/iOS Mobile App), `FastAPI + PyTorch/Transformers` (AI Service & Harness).

**Storage**: `MongoDB Atlas` (`dacn2_marketplace` — lưu trữ nghiệp vụ User, Shop, Product, ProductVariant/SKU theo `D-034`) + bộ nhớ đệm Prompt Caching.

**Testing**: `Jest` / `Supertest` (kiểm thử tích hợp API & phân quyền chéo shop trên `NestJS`), `pytest` (kiểm thử Model AI endpoint & 4 kịch bản an toàn của AI Harness trên `FastAPI`).

**Target Platform**: Web Browser (`React`), Android & iOS (`Expo / React Native`), Docker/Local Server (`NestJS` + `FastAPI`).

**Project Type**: Multi-channel Web + Mobile + AI Microservice Marketplace.

**Performance Goals**: Thời gian phản hồi API Catalog công khai `< 300ms` (p95); thời gian suy luận phân tích khía cạnh/cảm xúc của Model AI `< 2s`/nhận xét.

**Constraints**: Tuyệt đối không lộ dữ liệu quản trị nội bộ shop hoặc sản phẩm `INACTIVE` ra API công khai và công cụ AI của Người mua (`BR-CAT-02`, `D-035`); không có chức năng hoàn tiền qua Chatbot (`BR-AH-03`).

**Scale/Scope**: 3 ngành hàng MVP (`Thời trang`, `Son môi`, `Skincare`), 3 vai trò người dùng, 4 kịch bản kiểm thử an toàn cốt lõi của AI Harness trong Sprint 1.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Multi-Shop & Multi-Channel Isolation**: ✅ PASS — `shopId` khi ghi luôn lấy từ JWT session của `Seller`; Website và Mobile App gọi chung `/api/v1/catalog/*`.
- **II. Internal Data & Role Boundary Enforcement (`BR-CAT-02`)**: ✅ PASS — Tách biệt rõ `SellerSkuResponseDto` (kèm `version` quản trị) và `PublicSkuResponseDto` (chỉ đọc sản phẩm `ACTIVE` của shop `ACTIVE`).
- **III. AI Harness 7-Layer Safety & Grounding**: ✅ PASS — Thiết kế đầy đủ 7 lớp trong `ai-service/src/harness/` và bộ test 4 kịch bản "AI gây chuyện".
- **IV. Transaction-Backed Reviews & Provenance**: ✅ PASS — Chuẩn bị sẵn hợp đồng API phân tích Model AI để nối với luồng đơn hàng–đánh giá ở Sprint 2.
- **V. Vertical Slice & Cross-Review Verification**: ✅ PASS — Chia thành 3 lát cắt dọc độc lập cho `TV1`, `TV2`, `TV3` kèm vòng tròn review chéo.

## Project Structure

### Documentation (this feature)

```text
specs/001-sprint1-catalog-ai-harness/
├── plan.md              # Kế hoạch kỹ thuật Sprint 1 ($speckit-plan)
├── research.md          # Quyết định kiến trúc & công nghệ Phase 0
├── data-model.md        # Thiết kế thực thể & ràng buộc dữ liệu Phase 1
├── quickstart.md        # Hướng dẫn chạy & kiểm chứng 3 lát cắt Sprint 1
├── contracts/           # Hợp đồng OpenAPI dùng chung cho TV1, TV2, TV3
│   └── openapi-sprint1.yaml
└── tasks.md             # Danh sách công việc chi tiết ($speckit-tasks)
```

### Source Code (repository root)

> **Lưu ý (`D-023`):** Giữ nguyên mã nguyên mẫu cũ để tham khảo/lấy trọng số model; khởi tạo cấu trúc sàn mới tách biệt và sạch sẽ:

```text
apps/
├── backend/                     # NestJS Core API (TV1 & TV2)
│   ├── src/
│   │   ├── auth/                # JWT Auth & RBAC Guards (Buyer, Seller, Admin)
│   │   ├── shops/               # Quản lý Gian hàng & Chính sách/Khuyến mãi
│   │   ├── seller/              # CRUD Gian hàng & Sản phẩm/SKU của Seller (khóa shopId & version)
│   │   └── catalog/             # API đọc/tìm kiếm/lọc công khai (chỉ ACTIVE, ẩn trường nội bộ)
│   └── test/
│       └── sprint1-rbac.e2e-spec.ts
├── web/                         # React Website cho Buyer, Seller, Admin (TV1 & TV2)
│   └── src/
│       ├── pages/seller/        # Quản lý Gian hàng & Sản phẩm/SKU (TV1)
│       └── pages/buyer/         # Trang chủ, Tìm kiếm/Lọc, Chi tiết SP & Shop (TV2)
├── mobile/                      # React Native (Expo) cho Android & iOS Buyer (TV2)
│   └── src/
│       ├── screens/             # CatalogScreen, ProductDetailScreen, ShopScreen
│       └── services/api.ts      # Gọi chung API /api/v1/catalog/*
└── ai-service/                  # FastAPI Model Service & 7-Layer AI Harness (TV3)
    ├── src/
    │   ├── model_absa/          # Nạp Model AI hiện tại (Thời trang/Son môi/Skincare)
    │   └── harness/             # 7 lớp: prompt, rag, tools, rbac, guardrails, cache, orchestrator
    └── tests/
        └── test_harness_safety.py
```

**Structure Decision**: Sử dụng cấu trúc đa ứng dụng trong `apps/` (`backend`, `web`, `mobile`, `ai-service`) để tách biệt hoàn toàn với code nguyên mẫu cũ (`D-023`), đồng thời giúp 3 thành viên Full-stack làm việc song song trên các thư mục riêng biệt mà không gây xung đột Git.

## Complexity Tracking

Không có vi phạm Constitution.
