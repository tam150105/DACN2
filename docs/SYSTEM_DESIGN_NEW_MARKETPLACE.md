# Thiết Kế Kiến Trúc & Cơ Sở Dữ Liệu Tổng Thể — Sàn TMĐT Đa Shop & AI 3 Tầng (DACN2)

**Cập nhật:** 18/11/2026 (`DAC-1` Foundation)  
**Căn cứ nghiệp vụ:** `DE_CUONG_CHI_TIET_DACN2.md`, `DECISIONS.md` (`D-009` → `D-034`), `PRODUCT_BACKLOG.md` (`PB-01` → `PB-14`), `AI_HARNESS_AND_CATALOG_BA.md` (`BR-CAT-01..03`, `BR-AH-01..06`).

---

## 1. Kiến Trúc Hệ Thống Đa Kênh (4-App Monorepo)

```mermaid
flowchart TD
    Web["Website React (apps/web)<br/>Buyer + Seller + Admin"] --> API["Core Backend NestJS (apps/backend)<br/>REST API /api/v1/* + RBAC JWT"]
    Mobile["Mobile App Expo Android/iOS (apps/mobile)<br/>Buyer Channel"] --> API
    Web --> AI["AI Service FastAPI (apps/ai-service)<br/>BamiBERT 17-Head + 7-Layer AI Harness"]
    Mobile --> AI
    API <--> DB[("MongoDB Atlas Cloud<br/>dacn2_marketplace")]
    AI -- "Read-only Public Catalog<br/>(status: ACTIVE)" --> DB
    AI <--> Cache[("Prompt & Session Memory Cache<br/>In-Memory / Redis")]
    AI --> Gemini["Google Gemini 3.5 Flash-Lite<br/>(Grounded Synthesis + Fallback)"]
```

### Quy ước Kỹ thuật Cốt lõi (Bất khả xâm phạm xuyên suốt các Sprint)
1. **Khóa chính đồng nhất (`_id: string` — UUID v4)**: Toàn bộ các bảng (`users`, `shops`, `products`, `carts`, `orders`, `reviews`...) dùng chuỗi UUID (`crypto.randomUUID()`) để đồng bộ 100% giữa NestJS, FastAPI, React, Expo và hợp đồng OpenAPI mà không gặp lỗi ép kiểu `ObjectId`.
2. **Bảo mật dữ liệu nội bộ & Sản phẩm ẩn (`BR-CAT-02`, `D-035`)**:
   - **Lớp 1 (Backend)**: Public Catalog chỉ trả về sản phẩm đang `ACTIVE` thuộc shop đang `ACTIVE`, ẩn toàn bộ sản phẩm `INACTIVE` và trường quản trị nội bộ (`version`, `ownerId`, `passwordHash`).
   - **Lớp 2 (AI Harness)**: `tools_rag.py` chỉ truy vấn `status: "ACTIVE"` và loại bỏ metadata nội bộ trước khi đưa vào ngữ cảnh LLM.
3. **Cô lập quyền sở hữu Gian hàng (`BR-CAT-01`, `BR-AH-04`)**: `shopId` khi Chủ shop thao tác hoặc hỏi đáp AI bắt buộc lấy từ phiên xác thực JWT, không bao giờ tin `shopId` do client tự điền hay do LLM sinh ra.
4. **Mật khẩu băm chuẩn `scrypt` (`password.util.ts`)**: Định dạng `scrypt$<saltHex>$<derivedKeyHex>` bằng `node:crypto` kết hợp so sánh hằng thời gian `timingSafeEqual`.

---

## 2. Sơ Đồ Quan Hệ Thực Thể Tổng Thể (9 Collections — Lộ Trình Sprint 1 → 4)

```mermaid
erDiagram
    USERS ||--o| SHOPS : "sở hữu 1-1 (ownerId)"
    USERS ||--o| CARTS : "giỏ hàng đa kênh (buyerId)"
    SHOPS ||--o{ PRODUCTS : "quản lý (shopId)"
    USERS ||--o{ CHECKOUT_SESSIONS : "thanh toán 1 lần (COD/Sandbox)"
    CHECKOUT_SESSIONS ||--o{ ORDERS : "tách đơn riêng từng Shop"
    SHOPS ||--o{ ORDERS : "xác nhận & giao hàng"
    ORDERS ||--o{ REVIEWS : "đơn COMPLETED mở quyền review"
    PRODUCTS ||--o{ REVIEWS : "cập nhật reviewSummary"
    USERS ||--o{ MODERATION_LOGS : "ADMIN kiểm duyệt"
```

### Phân bổ triển khai theo đúng nguyên tắc Scrum (Just-in-Time Schema)

| STT | Collection | Phân hệ | Sprint triển khai code thật | Trường khóa & Ràng buộc nghiệp vụ chính |
|:---:|---|---|:---:|---|
| 1 | **`users`** | Định danh | **Sprint 1 (`DAC-1, 2`)** | `_id` (UUID), `email` (unique), `passwordHash` (`select: false`), `role` (`BUYER\|SELLER\|ADMIN`), `status` (`ACTIVE\|BANNED`), `addresses[]` (tỉnh/quận/phường phục vụ tính phí ship `D-015`). |
| 2 | **`shops`** | Gian hàng | **Sprint 1 (`DAC-1, 3`)** | `_id` (UUID), `ownerId` (unique — 1 Seller 1 Shop), `name`, `pickupAddress` (kho gửi `D-015`), `policyAndPromotions` (`BR-AH-02`), `status` (`ACTIVE\|INACTIVE\|SUSPENDED`). |
| 3 | **`products`** | Danh mục & SKU | **Sprint 1 (`DAC-1, 3, 5`)** | `_id` (UUID), `shopId`, `category` (`FASHION\|LIPSTICK\|SKINCARE`), `images[]`, `weightGrams` (`D-015`), `version` (optimistic locking), `reviewSummary` (`reviewCount`, `avgRating`, `aspectScores`), `variants[]` (`skuCode` unique theo shop, `sellingPrice`, `stock`). |
| 4 | **`carts`** | Giỏ hàng đa shop | **Sprint 2 (`PB-03`)** | `_id` (UUID), `buyerId` (unique — đồng bộ giỏ hàng giữa Web và App điện thoại `D-026`), `items[]` (`productId`, `variantId`, `shopId`, `quantity`, `selected`). |
| 5 | **`checkout_sessions`** | Phiên đặt đơn | **Sprint 2 (`PB-03`)** | `_id` (UUID), `buyerId`, `idempotencyKey` (unique — chống tạo đơn trùng), `paymentMethod` (`COD\|SANDBOX`), `paymentStatus` (`UNPAID\|PAID\|FAILED` — hỗ trợ retry khi Sandbox lỗi `D-021`), `orderIds[]`. |
| 6 | **`orders`** | Đơn hàng từng Shop | **Sprint 2 (`PB-03`)** | `_id` (UUID), `checkoutSessionId`, `buyerId`, `shopId` (`D-013, D-014`), `items[]` (**Snapshot** tên, SKU, `unitSellingPrice` lúc mua, `isReviewed`), `shippingFee` (`D-015`), `paymentStatus` (chặn Shop xử lý nếu Sandbox `UNPAID` `D-022`), `orderStatus` (`PENDING_CONFIRM` → `CONFIRMED` → `SHIPPING` → `COMPLETED` / `CANCELLED` `D-017..020`), `completionSource` (`BUYER_CONFIRMED\|AUTO_72H`). |
| 7 | **`reviews`** | Đánh giá nghiệp vụ | **Sprint 2 (`DAC-11, 19`)** | `_id` (UUID), unique `(orderId, orderItemId)` (`D-010`), `buyerId`, `productId`, `shopId`, `rating` (1–5), `content`, `editCount` (`<= 1` theo `D-011`), `revision`, `helpfulCount`, `aiSummary` (snapshot hiển thị nhẹ, không chứa vector 768d), `sellerReply`. |
| 8 | **`review_analyses`** | Dữ liệu AI Đánh giá *(tách riêng)* | **Sprint 2 (`DAC-11, 18, 19`)** | `_id` (UUID), unique `(reviewId, revision, modelVersion)`, trường lọc lặp lại (`productId`, `shopId`, `isLatest`, `isSuspicious`), `aspects[]`, `clsEmbedding` (768d), `trustSignals`, `credibilityWeight` ($c_i$), `suspicionReasons[]` (nuôi `Wilson Radar`, `Khiên SKU`, `Tối ưu kho`, `Listing Doctor`). |
| 9 | **`product_embeddings`** | Tìm kiếm Hình ảnh AI | **Sprint 3 (`D-037`)** | `_id` (UUID), `productId`, trường lọc lặp lại (`category`, `shopId`, `status`, `minPrice`), `yoloCropBox`, `clipEmbedding` (512d cho MongoDB Atlas `$vectorSearch`). |
| 10 | **`seller_action_proposals`** | Vận hành Tự hành Chủ shop | **Sprint 4 (`D-040`)** | `_id` (UUID), `shopId`, `productId`, `type` (`INVENTORY_RESTOCK\|LISTING_DOCTOR_PATCH\|PROMO_CLEARANCE`), `status` (`PENDING\|APPROVED\|REJECTED`), `evidence`, `suggestedChange` (duyệt 1 chạm). |
| 11 | **`csv_jobs`** | Dịch vụ CSV độc lập | **Sprint 4 (`PB-10`)** | `_id` (UUID), `ownerId`, `category`, `totalRows`, `processedRows`, `status`, `results[]` (tách biệt hoàn toàn, không trộn vào `reviews` đã mua thật). |
| 12 | **`moderation_logs`** | Quản trị Admin | **Sprint 4 (`PB-11`)** | `_id` (UUID), `adminId`, `targetType` (`SHOP\|PRODUCT\|REVIEW\|USER`), `targetId`, `action`, `reason`, `createdAt` (bất biến, không sửa cảm xúc model hay lịch sử đơn). |

---

## 3. Tài Khoản Mẫu Dùng Chung Trên MongoDB Atlas (`npm run seed`)

Lệnh nạp lại dữ liệu chuẩn trên `dacn2_marketplace`:
```powershell
cd apps/backend
npm run seed
```

| Vai trò | Email đăng nhập | Mật khẩu Demo | Gian hàng sở hữu |
|---|---|---|---|
| **Seller A (Thời trang)** | `seller.fashion@vku.udn.vn` | `Password123!` | `Shop Thời Trang A (Việt Hàn Style)` (`aaaa1111-1111-4111-8111-111111111111`) |
| **Seller B (Mỹ phẩm)** | `seller.beauty@vku.udn.vn` | `Password123!` | `Shop Mỹ Phẩm B (Glow Beauty)` (`bbbb2222-2222-4222-8222-222222222222`) |
| **Buyer Demo** | `buyer.demo@vku.udn.vn` | `Password123!` | *(Có sẵn địa chỉ nhận hàng tại Đà Nẵng)* |
| **Admin** | `admin@vku.udn.vn` | `Password123!` | *(Toàn quyền kiểm duyệt sàn)* |
