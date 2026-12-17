---
description: "Actionable, dependency-ordered tasks for Sprint 1 — Multi-Channel Catalog & 7-Layer AI Harness Foundation"
---

# Tasks: Sprint 1 — Multi-Channel Catalog & 7-Layer AI Harness Foundation

**Input**: Design documents from `/specs/001-sprint1-catalog-ai-harness/`

**Prerequisites**: `plan.md`, `spec.md` (`US1`, `US2`, `US3`), `research.md`, `data-model.md`, `contracts/openapi-sprint1.yaml`

**Organization**: Tasks are grouped by user story (`US1` → **TV1**, `US2` → **TV2**, `US3` → **TV3**) to enable parallel implementation and cross-review by the 3 Full-stack team members.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: `[US1]`, `[US2]`, `[US3]` (maps to user stories in `spec.md` and owners in `docs/scrum/SPRINT_01_NEW_MARKETPLACE.md`)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the clean multi-app workspace structure under `apps/` (`D-023` — separate from old prototype)

- [x] T001 Create clean Sprint 1 directory structure (`apps/backend`, `apps/web`, `apps/mobile`, `apps/ai-service`) per `specs/001-sprint1-catalog-ai-harness/plan.md`
- [x] T002 [P] Initialize NestJS TypeScript backend and MongoDB Atlas connection in `apps/backend/package.json` and `apps/backend/src/app.module.ts`
- [x] T003 [P] Initialize React web client in `apps/web/package.json` and React Native (Expo) mobile client in `apps/mobile/package.json`
- [x] T004 [P] Initialize FastAPI service for AI Model & 7-Layer Harness in `apps/ai-service/requirements.txt` and `apps/ai-service/src/main.py`

---

## Phase 2: Foundational (Blocking Prerequisites — Critical Path Day 1)

**Purpose**: Shared MongoDB/Mongoose schemas (`User`, `Shop`, `Product`, `ProductVariant`) and OpenAPI DTO contracts that all 3 team members depend on

**⚠️ CRITICAL**: Complete Phase 2 together on Day 1 (~4 hours, led by **TV1**, reviewed by **TV2 & TV3**) before branching into `[US1]`, `[US2]`, `[US3]`.

- [x] T005 Create `User` schema (`role`: `BUYER | SELLER | ADMIN`, `email` NOT NULL unique) and `Shop` schema (`ownerId` unique NOT NULL, `name` max 120 chars, `policyAndPromotions` NOT NULL default `''`, `status`: `ACTIVE | INACTIVE | SUSPENDED`) in `apps/backend/src/database/schemas/`
- [x] T006 Create `Product` schema (`category`: `FASHION | LIPSTICK | SKINCARE`, `status`: `ACTIVE | INACTIVE`, `version` int default 1) and `ProductVariant` schema (`skuCode` unique per shop, `sellingPrice > 0`, `stock >= 0`, `version` int default 1) in `apps/backend/src/database/schemas/product-variant.schema.ts`
- [x] T007 [P] Define shared DTOs (`PublicSkuDto` strictly exposing public fields per `BR-CAT-02`, and `SellerSkuDto` including management `version`) in `apps/backend/src/common/dto/sku-response.dto.ts`
- [x] T008 [P] Create seed script with sample shops, promotions, and SKUs across `FASHION`, `LIPSTICK`, and `SKINCARE` in `apps/backend/src/database/seed-sprint1.ts` and `apps/backend/src/database/seed-atlas.cjs`

**Checkpoint**: Foundation ready — **TV1 (`US1`)**, **TV2 (`US2`)**, and **TV3 (`US3`)** now work 100% in parallel.

---

## Phase 3: User Story 1 - Seller Shop & SKU Management (Priority: P1) 🎯 Owner: TV1 | Reviewer: TV2

**Goal**: Allow Sellers to authenticate, configure their Shop & Promotions, and create/update Products & SKUs (with cross-shop protection and optimistic locking).

**Independent Test**: `Seller A` creates a Shop and SKU (`sellingPrice = 199000`, `stock = 20`) and manages it; `Seller B` receives `403 Forbidden` when attempting to read or modify `Shop A`'s internal product data.

### Implementation for User Story 1

- [x] T009 [P] [US1] Implement JWT authentication (`register`, `login`) and Role/Shop-ownership guards (`Buyer`, `Seller`, `Admin`) in `apps/backend/src/auth/auth.service.ts` and `apps/backend/src/auth/roles.guard.ts`
- [x] T010 [US1] Implement Seller Shop management endpoint (`PUT /api/v1/seller/shops/me`) binding `shopId` strictly from authenticated session (`BR-CAT-01`) in `apps/backend/src/seller/seller.controller.ts`
- [x] T011 [US1] Implement Seller Product & SKU CRUD endpoints (`POST/PUT/GET /api/v1/seller/products`) validating `sellingPrice > 0`, `stock >= 0`, optimistic locking `version`, and returning `SellerSkuDto` in `apps/backend/src/seller/seller.controller.ts`
- [x] T012 [P] [US1] Build Seller Web UI for Shop Policy/Promotion settings and Product/SKU management in `apps/web/src/pages/seller/SellerCatalogPage.tsx`
- [x] T013 [US1] Write integration tests verifying cross-shop write rejection (`403 Forbidden`) and optimistic locking conflict in `apps/backend/test/us1-seller-rbac.e2e-spec.ts`

**Checkpoint**: User Story 1 is independently functional and ready for **TV2** peer review.

---

## Phase 4: User Story 2 - Multi-Channel Buyer Catalog on Website & Mobile App (Priority: P2) 🎯 Owner: TV2 | Reviewer: TV3

**Goal**: Provide a unified public Catalog API (strictly filtering `ACTIVE` items and stripping internal management fields) consumed by both the React Website and the Android/iOS React Native (Expo) Mobile App.

**Independent Test**: Query `GET /api/v1/catalog/products` and open both Web and Mobile App; verify identical public product/promotion display across `FASHION`, `LIPSTICK`, `SKINCARE` and confirm internal fields & `INACTIVE` products are absent from all JSON payloads.

### Implementation for User Story 2

- [x] T014 [P] [US2] Implement public Catalog search, category filter (`FASHION`, `LIPSTICK`, `Skincare`), and product/shop detail endpoints (`GET /api/v1/catalog/products`) using `PublicSkuDto` (`BR-CAT-02`, `BR-CAT-03`) in `apps/backend/src/catalog/public-catalog.controller.ts`
- [x] T015 [P] [US2] Build Buyer Catalog, Category Filter, Product Detail, and Shop View pages on the Website in `apps/web/src/pages/buyer/BuyerCatalogPage.tsx`
- [x] T016 [P] [US2] Build Buyer Catalog, Search/Filter, and Product Detail screens for Android & iOS in `apps/mobile/src/screens/MobileCatalogScreen.tsx` and `apps/mobile/src/services/catalogApi.ts`
- [x] T017 [US2] Write automated contract test asserting internal fields and `INACTIVE` products never appear in `/api/v1/catalog/*` responses in `apps/backend/test/us2-public-catalog-leak.e2e-spec.ts`

**Checkpoint**: User Story 2 works on both Website and Android/iOS Mobile App and is ready for **TV3** peer review.

---

## Phase 5: User Story 3 - Reused AI Model Service & 7-Layer AI Harness Safety Controls (Priority: P3) 🎯 Owner: TV3 | Reviewer: TV1

**Goal**: Wrap the existing ABSA AI model in FastAPI (`D-024`) and implement the 7-Layer AI Harness (`D-027`, `D-028`, `D-029`, `D-035`) passing all 4 safety test scenarios.

**Independent Test**: Run `pytest apps/ai-service/tests/test_harness_safety.py` to verify ABSA inference (`< 2s`) and 100% pass rate on the 4 "AI gây chuyện" scenarios.

### Implementation for User Story 3

- [x] T018 [P] [US3] Audit existing AI model artefacts and expose `POST /api/v1/ai/absa/analyze` returning aspect-sentiment pairs and `modelVersion` in `apps/ai-service/src/model_absa/router.py`
- [x] T019 [P] [US3] Implement Harness Layers 1, 4, 6, 7: `prompt_builder.py` (`SHOP_SCOPED` vs `PLATFORM_WIDE` per `BR-AH-01`), `rbac_context.py` (role scoping), `cache.py` (Prompt Caching), and `orchestrator.py` (routing ABSA vs DB Tool vs LLM per `BR-AH-06`) in `apps/ai-service/src/harness/orchestrator.py`
- [x] T020 [US3] Implement Harness Layers 2 & 3: `tools_rag.py` querying only public `ACTIVE` catalog & real `policyAndPromotions` (`BR-AH-02` — preventing fake 1,000đ sale hallucination) in `apps/ai-service/src/harness/tools_rag.py`
- [x] T021 [US3] Implement Harness Layer 5: `guardrails.py` blocking refund/money actions (`BR-AH-03`), internal shop data probing (`SECRET_FIELD_ACCESS_BLOCKED`), and prompt injection in `apps/ai-service/src/harness/guardrails.py` and expose `POST /api/v1/ai/harness/chat`
- [x] T022 [US3] Create automated safety test suite covering the 4 adversarial scenarios (probe internal shop data, ask fake 1,000đ sale, prompt-inject refund request, ask for `Shop B` while inside `Shop A`) in `apps/ai-service/tests/test_harness_safety.py`

**Checkpoint**: User Story 3 passes all AI & Harness safety checks and is ready for **TV1** peer review.

---

## Phase 6: Polish & Cross-Cutting Verification (End of Sprint 1)

**Purpose**: End-to-end integration check and cross-review sign-off before Sprint 1 Review

- [x] T023 Run end-to-end validation steps in `specs/001-sprint1-catalog-ai-harness/quickstart.md` across Backend, Website, Mobile App, and AI Harness
- [x] T024 Complete peer review circle (`TV1 → TV2 → TV3 → TV1`) and record verification evidence in `docs/scrum/SPRINT_01_NEW_MARKETPLACE.md`

---

## Dependencies & Execution Order

### Phase Dependencies

1. **Setup (Phase 1: `T001`–`T004`)** & **Foundational (Phase 2: `T005`–`T008`)**: Completed first on Day 1 (~4h).
2. **Parallel Vertical Slices (Phases 3, 4, 5)**:
   - **TV1 (`US1`)**: `T009` → `T013`
   - **TV2 (`US2`)**: `T014` → `T017`
   - **TV3 (`US3`)**: `T018` → `T022`
3. **Polish & Cross-Review (Phase 6: `T023`–`T024`)**: Final day of Sprint 1 before Sprint Review.
