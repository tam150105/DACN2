# Kế Hoạch & Đặc Tả Chi Tiết — Sprint 2 (Sàn Mới DACN2)
## Giao Dịch Đa Shop, `Goong Map GPS`, `VNPay Sandbox` & Đánh Giá Nối `BamiBERT / TrustScore`

- **Sprint:** Sprint 2 (`18/11/2026 – 21/11/2026` — Nhịp cuốn chiếu 4 ngày).
- **Căn cứ:** `D-009` → `D-022`, `D-036` → `D-040`, [ORDER_TO_REVIEW_BA.md](../product/ORDER_TO_REVIEW_BA.md), [SYSTEM_DESIGN_NEW_MARKETPLACE.md](../SYSTEM_DESIGN_NEW_MARKETPLACE.md), [ROADMAP_UPGRADE_SPRINT_2_TO_4.md](ROADMAP_UPGRADE_SPRINT_2_TO_4.md).
- **Sprint Goal:** Khơi thông mạch máu giao dịch và đánh giá xác thực của sàn mới: Người mua thêm hàng nhiều shop vào giỏ chung, chọn địa chỉ `Goong Map / GPS`, tính phí vận chuyển chuẩn Shopee 2 kênh (Toàn quốc 63 Tỉnh 3 Miền & Hỏa tốc xe máy `vehicle=bike`), đặt đơn tách riêng từng shop với `COD` hoặc `VNPay Sandbox` (`HMAC-SHA512`, giữ đơn retry khi lỗi); Chủ shop xác nhận và giao đơn trên `/seller`; khi đơn hoàn tất, Người mua viết/sửa đánh giá (tối đa 1 lần) nối thẳng sang `BamiBERT 17-head + Spam Probe Head` để cập nhật tức thời **Điểm Sao Thực (`Trustpilot/Amazon Bayesian Time-Decay`)** và **Biểu đồ `Wilson Radar 17 khía cạnh`**.

---

## 1. Bảng Tổng Hợp Phân Công Sprint 2 (`DAC-11` → `DAC-20`)

| Mã Linear | Story | Tên Task | Ước lượng | Phụ trách (Owner) | Review chéo |
|---|---|---|:---:|---|---|
| **`DAC-11`** | Dùng chung *(Critical Path)* | Thiết kế 4 Mongoose Schemas (`carts`, `checkout_sessions`, `orders`, `reviews`), Bảng 63 Tỉnh – 3 Miền & Hợp đồng OpenAPI Sprint 2 | **4h** | **Tâm (`TV1`)** *(chủ trì, cùng Nguyên & Nghĩa)* | **Nguyên, Nghĩa** |
| **`DAC-12`** | **`US-04`** *(PB-03 / D-039)* | Xây dựng API Giỏ hàng đa shop (`/api/v1/cart`) & Module Tính phí ship Shopee 2 kênh + `Goong Map Distance Matrix` (`vehicle=bike`) | **6h** | **Tâm (`TV1`)** | **Nguyên (`TV2`)** |
| **`DAC-13`** | **`US-04`** *(PB-03 / D-013..022)* | Xây dựng API Checkout tách đơn từng shop, tích hợp `VNPay Sandbox` (`HMAC-SHA512`, retry `UNPAID`) & Máy trạng thái đơn hàng | **6h** | **Tâm (`TV1`)** | **Nguyên (`TV2`)** |
| **`DAC-14`** | **`US-04`** *(PB-03 / D-017, D-022)* | Xây dựng giao diện Web Chủ shop (`/seller` — Tab Quản lý Đơn hàng): duyệt đơn, chuyển Đang giao & kiểm soát trạng thái thanh toán | **6h** | **Tâm (`TV1`)** | **Nguyên (`TV2`)** |
| **`DAC-15`** | **`US-05`** *(PB-03 / D-026, D-039)* | Xây dựng giao diện Người mua trên Website (`React`): Giỏ hàng đa shop, Checkout chọn địa chỉ `Goong Autocomplete/GPS`, chọn kênh ship & `VNPay/COD` | **6h** | **Nguyên (`TV2`)** | **Nghĩa (`TV3`)** |
| **`DAC-16`** | **`US-05`** *(PB-03, PB-04)* | Xây dựng giao diện Theo dõi Đơn hàng có Bản đồ lộ trình (`Goong Polyline`), nút `Đã nhận hàng / Retry VNPay` & Modal Viết/Sửa Đánh giá (1 lần) trên Website | **6h** | **Nguyên (`TV2`)** | **Nghĩa (`TV3`)** |
| **`DAC-17`** | **`US-05`** *(PB-03, PB-04 / D-026)* | Xây dựng luồng Giỏ hàng, Checkout định vị GPS (`expo-location`), Theo dõi đơn & Viết/Sửa Đánh giá trên App Mobile Android/iOS (`Expo`) | **6h** | **Nguyên (`TV2`)** | **Nghĩa (`TV3`)** |
| **`DAC-18`** | **`US-06`** *(PB-05, PB-08 / D-038)* | Nâng cấp `FastAPI` `BamiBERT` Đa nhiệm (`POST /api/v1/ai/reviews/evaluate`): 17 khía cạnh + Vector `768d` bắt trùng ý + Khen rỗng + `Spam Probe Head` tính $c_i$ | **6h** | **Nghĩa (`TV3`)** | **Tâm (`TV1`)** |
| **`DAC-19`** | **`US-06`** *(PB-04, PB-05 / D-038)* | Xây dựng API Đánh giá (`/api/v1/reviews`) kiểm tra đơn `COMPLETED`, khóa `editCount <= 1` & Động cơ tính điểm `Trustpilot Bayesian Time-Decay` + `Wilson Score 95%` | **5h** | **Nghĩa (`TV3`)** | **Tâm (`TV1`)** |
| **`DAC-20`** | **`US-06`** *(PB-05, PB-08 / D-038)* | Xây dựng Component Web `ProductTrustRadarCard`: Huy hiệu `AI Trust Score`, Sao Thực vs Sao Gốc, Biểu đồ Radar 17 khía cạnh (`Wilson`) & Bộ lọc Review Nghi vấn | **5h** | **Nghĩa (`TV3`)** | **Tâm (`TV1`)** |

---

## 2. Hướng Dẫn Kỹ Thuật Chi Tiết Từng Task (`DAC-11` → `DAC-20`)

### 🔹 `DAC-11`: [Critical Path] 5 Mongoose Schemas (`carts`, `checkout_sessions`, `orders`, `reviews`, `review_analyses`), Từ điển 63 Tỉnh – 3 Miền & OpenAPI Sprint 2 (4h)
- **Phụ trách:** Tâm (`TV1` chủ trì) | **Review:** Nguyên (`TV2`), Nghĩa (`TV3`)
- **Files mục tiêu:**
  - `apps/backend/src/database/schemas/cart.schema.ts`
  - `apps/backend/src/database/schemas/checkout-session.schema.ts`
  - `apps/backend/src/database/schemas/order.schema.ts`
  - `apps/backend/src/database/schemas/review.schema.ts`
  - `apps/backend/src/database/schemas/review-analysis.schema.ts`
  - `apps/backend/src/shipping/vn-provinces.constant.ts`
  - `specs/002-sprint2-orders-goong-trustscore/contracts/openapi-sprint2.yaml`
- **Cấu trúc Schema bắt buộc (dùng `_id: string` UUID v4):**
  1. **`Cart` (`carts`)**: `_id`, `buyerId` (unique index), `items[]` (`productId`, `variantId`, `shopId`, `quantity`, `selected: boolean`).
  2. **`CheckoutSession` (`checkout_sessions`)**: `_id`, `buyerId`, `idempotencyKey` (unique), `paymentMethod` (`'COD' | 'VNPAY_SANDBOX'`), `paymentStatus` (`'UNPAID' | 'PAID' | 'FAILED'`), `totalGoodsAmount`, `totalShippingFee`, `totalPayableAmount`, `orderIds: string[]`, `failedShops[]`, `vnpTxnRef`.
  3. **`Order` (`orders`)**: `_id`, `orderCode`, `checkoutSessionId`, `buyerId`, `shopId`, `shopName`, `shippingAddress` (`fullName`, `phone`, `addressLine`, `province`, `lat`, `lng`), `pickupAddress` (`province`, `lat`, `lng`), `shippingChannel` (`'STANDARD' | 'EXPRESS_2H'`), `shippingZone`, `distanceKm`, `durationMinutes`, `routePolyline`, `totalWeightGrams`, `shippingFee`, `goodsSubtotal`, `grandTotal`, `paymentMethod`, `paymentStatus`, `orderStatus`, `completionSource`, `items[]`.
  4. **`Review` (`reviews` — Nhẹ cho hiển thị UI):** `_id`, unique `(orderId, orderItemId)`, `buyerId`, `buyerDisplayName`, `productId`, `shopId`, `rating`, `content`, `editCount` (`0 | 1`), `revision`, `source`, `helpfulCount`, `helpfulVoterIds` (`select: false`), `aiSummary` (snapshot gọn không chứa vector `768d`), `sellerReply`.
  5. **`ReviewAnalysis` (`review_analyses` — Tách riêng dữ liệu AI nặng chuẩn MongoDB):** `_id`, `reviewId`, trường lọc lặp lại (`productId`, `shopId`, `rating`, `revision`, `isLatest`, `isSuspicious`), `modelVersion`, `status`, `aspects[]` (có `confidence`), `clsEmbedding` (`768d`), `trustSignals`, `credibilityWeight` ($c_i$), `suspicionReasons[]`, `latencyMs`.
  6. **Mở rộng `Product.reviewSummary` (Computed Pattern):** Thêm `verifiedReviewCount`, `suspiciousReviewCount`, `rawAvgRating`, `trustWeightedRating`, `trustScorePercent`, `wilsonAspectScores`, `skuShieldHint`, và mở rộng `AddressSubdocument` thêm `lat`, `lng`.

---

### 🔹 `DAC-12`: [US-04] API Giỏ hàng Đa shop & Module Tính phí ship Shopee 2 kênh + `Goong Map Distance Matrix` (6h)
- **Phụ trách:** Tâm (`TV1`) | **Review:** Nguyên (`TV2`)
- **Files mục tiêu:** `apps/backend/src/cart/cart.controller.ts`, `apps/backend/src/cart/cart.service.ts`, `apps/backend/src/shipping/shipping.controller.ts`, `apps/backend/src/shipping/shipping.service.ts`
- **Các bước thực hiện rõ ràng:**
  1. **API Giỏ hàng (`GET /api/v1/cart`, `POST /api/v1/cart/items`, `PATCH /api/v1/cart/items/:variantId`, `DELETE /api/v1/cart/items/:variantId`)**:
     - Nhóm các món trong giỏ theo từng `shopId`, tự động kiểm tra tồn kho thực tế (`stock`) và trạng thái `ACTIVE` của sản phẩm.
  2. **API Gợi ý địa chỉ & Tọa độ `Goong Map` (`GET /api/v1/shipping/places/autocomplete?q=...`, `GET /api/v1/shipping/places/geocode?placeId=...` hoặc `lat=...&lng=...`)**:
     - Gọi `https://rsapi.goong.io/Place/AutoComplete` và `Geocode` bằng `GOONG_API_KEY` ở Backend (có fallback danh sách địa chỉ mẫu tại Đà Nẵng / Hà Nội / TP.HCM khi chạy test offline hoặc chưa điền key).
  3. **API Báo giá Vận chuyển theo từng Shop (`POST /api/v1/shipping/quote`)**:
     - Tính khối lượng tính cước của từng shop: $W = \max\left(\sum \text{weightGrams}, \frac{D \times R \times C}{6000}\right)$.
     - **Kênh `STANDARD` (`SPX Express`):** Tra `vn-provinces.constant.ts` xác định `SAME_PROVINCE` (`18.000đ` cho `1.000g` đầu, `+2.500đ/500g` vượt), `SAME_REGION` (`22.000đ`, `+2.500đ/500g`), `INTER_REGION` (`27.000đ`, `+5.000đ/500g`).
     - **Kênh `EXPRESS_2H` (`SPX Instant`):** Gọi `https://rsapi.goong.io/DistanceMatrix?origins=...&destinations=...&vehicle=bike` và `Direction` lấy `distanceKm`, `durationMinutes`, `routePolyline` (fallback công thức Haversine $\times 1.25$ hệ số đường phố nếu offline). Chỉ cho phép chọn `EXPRESS_2H` khi `SAME_PROVINCE` và `distanceKm <= 25`, với cước: $16.000\text{đ} + \max(0, \lceil \text{distanceKm} - 2 \rceil) \times 4.000\text{đ}$.

---

### 🔹 `DAC-13`: [US-04] API Checkout Tách đơn từng Shop, `VNPay Sandbox` (`HMAC-SHA512`) & Máy trạng thái đơn (6h)
- **Phụ trách:** Tâm (`TV1`) | **Review:** Nguyên (`TV2`)
- **Files mục tiêu:** `apps/backend/src/orders/orders.controller.ts`, `apps/backend/src/orders/orders.service.ts`, `apps/backend/src/orders/vnpay.util.ts`
- **Các bước thực hiện rõ ràng:**
  1. **Tách đơn từng shop & Xử lý shop hết hàng (`POST /api/v1/orders/checkout` — `BR-OR-08, BR-OR-09`):**
     - Kiểm tra `idempotencyKey` chống bấm đúp.
     - Với từng shop được chọn trong giỏ: dùng `findOneAndUpdate` trừ tồn kho nguyên tử (`variants.stock >= quantity`). Nếu Shop B hết hàng, ghi Shop B vào `failedShops[]`, **vẫn tạo đơn bình thường cho Shop A còn hàng** và chỉ tính tổng tiền của các shop thành công (`D-014`).
  2. **Tích hợp `VNPay Sandbox` chính thức (`vnpay.util.ts` — `BR-OR-07, BR-OR-15`):**
     - Sắp xếp tham số `vnp_*` theo bảng chữ cái, ký `HMAC-SHA512` với `VNP_HASH_SECRET`, trả về `paymentUrl` trỏ tới `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` (kèm endpoint xác thực chữ ký callback `GET /api/v1/orders/vnpay-return` và nút mô phỏng kết quả nhanh cho E2E test).
     - Khi thanh toán thất bại (`vnp_ResponseCode !== '00'`), giữ các đơn ở `paymentStatus = 'UNPAID'` (`D-021`).
     - Endpoint `POST /api/v1/orders/checkout-sessions/:id/retry-payment`: sinh link thanh toán mới trên chính các đơn đang `UNPAID`, tuyệt đối không tạo đơn mới hay trừ kho lần 2.
  3. **Máy trạng thái đơn hàng (`BR-OR-11..16`):**
     - `PATCH /api/v1/orders/:id/cancel` (Buyer): chỉ cho phép khi `orderStatus === 'PENDING_CONFIRM'`, hoàn lại tồn kho đúng 1 lần.
     - `PATCH /api/v1/seller/orders/:id/confirm` & `/ship` (Seller): kiểm tra `order.shopId === sellerShopId`. **Nếu `paymentMethod === 'VNPAY_SANDBOX'` và `paymentStatus !== 'PAID'` thì chặn cứng `400 Bad Request` (`D-022`)**.
     - `PATCH /api/v1/orders/:id/confirm-received` (Buyer): chỉ cho phép khi `orderStatus === 'SHIPPING'`, chuyển sang `'COMPLETED'`, gán `completionSource = 'BUYER_CONFIRMED'`.
     - Job/Hàm quét các đơn `'SHIPPING'` quá 72 giờ (`shippedAt <= now - 72h`) tự chuyển `'COMPLETED'` với `completionSource = 'AUTO_72H'` (`D-020`).

---

### 🔹 `DAC-14`: [US-04] Giao diện Web Chủ shop (`/seller` — Tab Quản lý Đơn hàng) (6h)
- **Phụ trách:** Tâm (`TV1`) | **Review:** Nguyên (`TV2`)
- **Files mục tiêu:** `apps/web/src/pages/seller/SellerOrdersTab.tsx`, `apps/web/src/pages/seller/SellerCatalogPage.tsx`, `apps/web/src/services/sellerOrderApi.ts`
- **Các bước thực hiện rõ ràng:**
  1. Bổ sung thanh chuyển Tab trên trang `/seller`: **Tab 1: Sản phẩm & Chính sách** | **Tab 2: Quản lý Đơn hàng (`Orders`)**.
  2. Hiển thị danh sách đơn hàng của riêng shop đang đăng nhập, bộ lọc theo trạng thái (`Tất cả`, `Chờ xác nhận`, `Đã xác nhận`, `Đang giao`, `Hoàn tất`, `Đã hủy`).
  3. Trên mỗi thẻ đơn hàng hiển thị rõ: Mã đơn, danh sách SKU + ảnh, kênh giao hàng (`SPX Tiêu chuẩn` / `Hỏa tốc 2h` kèm số `km`), trạng thái thanh toán (`COD` / `VNPay Đã thanh toán` / `VNPay Chờ thanh toán`).
  4. Nút thao tác theo đúng máy trạng thái:
     - Nếu đơn `VNPay` đang `UNPAID`: vô hiệu hóa nút *Xác nhận đơn* và hiện nhãn nhắc *"Chờ khách hoàn tất thanh toán VNPay (`D-022`)"*.
     - Khi hợp lệ: bấm **`[Xác nhận đơn]`** (`PENDING_CONFIRM` → `CONFIRMED`) và **`[Giao cho Shipper]`** (`CONFIRMED` → `SHIPPING`).

---

### 🔹 `DAC-15`: [US-05] Giao diện Người mua trên Website: Giỏ hàng Đa shop, Checkout `Goong Map / GPS` & `VNPay/COD` (6h)
- **Phụ trách:** Nguyên (`TV2`) | **Review:** Nghĩa (`TV3`)
- **Files mục tiêu:** `apps/web/src/components/BuyerCartDrawer.tsx`, `apps/web/src/pages/buyer/BuyerCheckoutModal.tsx`, `apps/web/src/services/orderApi.ts`
- **Các bước thực hiện rõ ràng:**
  1. Thêm nút **"Thêm vào giỏ"** trên thẻ sản phẩm & modal chi tiết SKU; mở `BuyerCartDrawer` hiển thị các món được gom nhóm theo từng Gian hàng (`Shop A`, `Shop B`), cho phép tích chọn món, tăng/giảm số lượng, xóa món.
  2. Màn hình/Modal **Thanh toán (`BuyerCheckoutModal`)**:
     - Khu vực Địa chỉ nhận hàng: Ô tìm kiếm gọi `Goong Place Autocomplete` gợi ý địa chỉ hẻm theo thời gian thực + nút **"📍 Lấy vị trí GPS hiện tại"** (`navigator.geolocation`).
     - Với từng Gian hàng trong đơn: Cho phép chọn kênh **`Giao Tiêu chuẩn (18k–27k)`** hoặc **`Giao Hỏa tốc 2 Giờ`** (hiển thị rõ số `km` xe máy và số phút từ `Goong Distance Matrix`, tự động khóa nếu khác tỉnh hoặc $>25\text{ km}$).
     - Chọn phương thức thanh toán: **`Thanh toán khi nhận hàng (COD Demo)`** hoặc **`VNPay Sandbox`**.
     - Khi có 1 shop hết hàng lúc bấm Đặt đơn: hiển thị thông báo rõ shop nào thành công, shop nào thất bại do hết hàng (`D-014`).

---

### 🔹 `DAC-16`: [US-05] Giao diện Theo dõi Đơn hàng có Bản đồ `Goong Polyline` & Viết/Sửa Đánh giá (1 lần) trên Website (6h)
- **Phụ trách:** Nguyên (`TV2`) | **Review:** Nghĩa (`TV3`)
- **Files mục tiêu:** `apps/web/src/pages/buyer/BuyerOrdersPage.tsx`, `apps/web/src/components/OrderRouteMap.tsx`, `apps/web/src/components/ReviewFormModal.tsx`
- **Các bước thực hiện rõ ràng:**
  1. Trang/Drawer **"Đơn mua của tôi" (`BuyerOrdersPage`)**:
     - Hiển thị tiến trình trạng thái từng đơn (`Chờ xác nhận` → `Đã xác nhận` → `Đang giao` → `Hoàn tất`).
     - Nút **`[Hủy đơn]`** (chỉ hiện khi `PENDING_CONFIRM`), nút **`[Thanh toán lại VNPay]`** (khi `paymentStatus === 'UNPAID'`), và nút **`[Đã nhận được hàng]`** (khi `orderStatus === 'SHIPPING'`).
  2. Component **Bản đồ Lộ trình Giao hàng (`OrderRouteMap`)**:
     - Nhúng bản đồ tương tác hiển thị **Ghim Kho Shop**, **Ghim Nhà Khách** và vẽ đường **`routePolyline`** từ `Goong Direction API` nối 2 điểm kèm thẻ thông tin quãng đường `km` & thời gian chạy xe máy.
  3. Modal **Viết & Sửa Đánh giá (`ReviewFormModal`)**:
     - Chỉ mở nút **`[Đánh giá sản phẩm]`** trên từng dòng hàng khi đơn đã **`COMPLETED`** (`BR-OR-02`).
     - Nếu dòng hàng đã đánh giá và `editCount === 0`: hiện nút **`[Sửa đánh giá (còn 1 lượt)]`**. Nếu `editCount >= 1`: hiện nhãn *"Đã hết lượt chỉnh sửa (`BR-OR-04`)"*.

---

### 🔹 `DAC-17`: [US-05] Đồng bộ Luồng Giỏ hàng, Checkout GPS (`expo-location`), Đơn mua & Đánh giá trên App Mobile (`Expo`) (6h)
- **Phụ trách:** Nguyên (`TV2`) | **Review:** Nghĩa (`TV3`)
- **Files mục tiêu:** `apps/mobile/src/screens/MobileCartCheckoutScreen.tsx`, `apps/mobile/src/screens/MobileOrdersScreen.tsx`, `apps/mobile/src/services/orderApi.ts`
- **Các bước thực hiện rõ ràng:**
  1. Bổ sung thanh điều hướng dưới cùng (Bottom Tabs) trên App Mobile Android/iOS: **`Khám phá`** · **`Giỏ hàng`** · **`Đơn mua`**.
  2. Tại tab **Giỏ hàng & Checkout**: nối chung API `/api/v1/cart` và `/api/v1/shipping/quote`, hỗ trợ lấy tọa độ GPS thiết bị để báo giá ship Shopee 2 kênh và đặt đơn tách shop (`COD` / `VNPay Sandbox`).
  3. Tại tab **Đơn mua**: xem trạng thái từng đơn, thông tin lộ trình `km` giao hàng, bấm *Hủy đơn / Thanh toán lại / Đã nhận hàng* và mở form **Viết / Sửa đánh giá (tối đa 1 lần)** đồng bộ thời gian thực với Website.

---

### 🔹 `DAC-18`: [US-06] Nâng cấp `FastAPI` `BamiBERT` Đa nhiệm + `Spam Probe Head` + Vector `768d` Chống Seeding (6h)
- **Phụ trách:** Nghĩa (`TV3`) | **Review:** Tâm (`TV1`)
- **Files mục tiêu:** `apps/ai-service/src/review_trust/service.py`, `apps/ai-service/src/review_trust/router.py`, `apps/ai-service/src/review_trust/schemas.py`, `apps/ai-service/tests/test_review_trust.py`
- **Các bước thực hiện rõ ràng:**
  1. Xây dựng endpoint `POST /api/v1/ai/reviews/evaluate` nhận: `{ text, rating, category, existingEmbeddings, minutesFromDeliveryToReview, recentReviewCountLast15m }`.
  2. Chạy **1 lượt forward duy nhất** qua `BamiBERT` để trích đồng thời:
     - **Kết quả 17 khía cạnh cảm xúc (`aspects`)** và vector biểu diễn câu **`cls_embedding` (`768 chiều`)** (chuẩn hóa L2).
     - **Kiểm tra đạo văn ngữ nghĩa (`maxSimilarity`)**: Tính Cosine Similarity giữa `cls_embedding` mới với các review trước đó của cùng sản phẩm.
     - **Kiểm tra khen rỗng (`isHollowPraise`)**: `rating == 5` nhưng 0/17 khía cạnh thực chất được nhắc tới (`not_mentioned`).
     - **Kiểm tra mâu thuẫn Sao – Cảm xúc (`sentimentRatingMismatch`)**: `rating >= 4` nhưng đa số khía cạnh là `NEGATIVE` (hoặc `rating <= 2` nhưng toàn `POSITIVE`).
     - **Đầu dò `Spam Probe Head` + Tín hiệu hành vi đơn hàng**: Kết hợp xác suất spam văn bản (huấn luyện từ đặc trưng `ViSpamReviews v2` + `cls_embedding`) với tín hiệu `minutesFromDeliveryToReview < 2` và `recentReviewCountLast15m >= 5` qua hàm Logistic có hiệu chuẩn để trả về $\hat{p}_{\text{spam}, i} \in [0, 1]$, trọng số tin cậy **$c_i = 1 - \hat{p}_{\text{spam}, i}$**, cờ `isSuspicious` và danh sách lý do tiếng Việt giải thích minh bạch (`suspicionReasons`).

---

### 🔹 `DAC-19`: [US-06] API Đánh giá (`/api/v1/reviews`) & Động cơ Toán học `Trustpilot Bayesian Time-Decay` + `Wilson Score 95%` (5h)
- **Phụ trách:** Nghĩa (`TV3`) | **Review:** Tâm (`TV1`)
- **Files mục tiêu:** `apps/backend/src/reviews/reviews.controller.ts`, `apps/backend/src/reviews/reviews.service.ts`, `apps/backend/src/reviews/trust-math.util.ts`, `apps/backend/test/us6-reviews-trustscore.e2e-spec.ts`
- **Các bước thực hiện rõ ràng:**
  1. **API Tạo & Sửa Đánh giá (`POST /api/v1/reviews`, `PUT /api/v1/reviews/:id`, `GET /api/v1/catalog/products/:id/reviews`)**:
     - Xác thực chặt `BR-OR-01..06`: Chỉ chủ đơn (`order.buyerId === currentUser.id`) của đơn đã `COMPLETED` mới được tạo review cho `orderItemId` đó; khóa unique `(orderId, orderItemId)`.
     - Khi sửa review (`PUT /api/v1/reviews/:id`): dùng điều kiện nguyên tử `editCount: 0` → tăng `editCount = 1`, `revision += 1` (`BR-OR-04`); nếu gọi sửa lần 2 trả `400 Bad Request`.
  2. **Cài đặt Bộ Công thức Chuẩn Quốc tế trong `trust-math.util.ts` (`D-038`)**:
     - **Điểm Sao Thực (`Trustpilot / Amazon Formula`):**
       $$R_{\text{Trust}} = \frac{C \cdot m + \sum_{i=1}^{n} R_i \cdot w_i \cdot c_i}{C + \sum_{i=1}^{n} w_i \cdot c_i}, \quad w_i = e^{-\lambda \Delta t_{\text{days}}} \;\;(C = 7,\; m = 3.5,\; \lambda = 0.015)$$
     - **Điểm từng khía cạnh trên Biểu đồ Radar (`Wilson Score Lower Bound` 95%, $z = 1.96$):**
       $$\text{Score}_{\text{Wilson}, k} = \frac{\hat{p}_k + \frac{z^2}{2v_k} - z\sqrt{\frac{\hat{p}_k(1-\hat{p}_k)}{v_k} + \frac{z^2}{4v_k^2}}}{1 + \frac{z^2}{v_k}}, \quad v_k = \sum_{i \in M_k} c_i$$
     - Tự động tính lại và lưu vào `Product.reviewSummary` ngay sau mỗi lần tạo/sửa đánh giá (tách biệt hoàn toàn review `VERIFIED_PURCHASE` khỏi dữ liệu `CSV_IMPORT`).

---

### 🔹 `DAC-20`: [US-06] Component Giao diện `ProductTrustRadarCard`: Huy hiệu `AI Trust Score`, Biểu đồ `Wilson Radar` & Tab Lọc Nghi vấn (5h)
- **Phụ trách:** Nghĩa (`TV3`) | **Review:** Tâm (`TV1`)
- **Files mục tiêu:** `apps/web/src/components/ProductTrustRadarCard.tsx`, `apps/web/src/pages/buyer/BuyerCatalogPage.tsx`
- **Các bước thực hiện rõ ràng:**
  1. Hiển thị **Huy hiệu Độ tin cậy Thực (`AI Trust Score`)** ngay trên thẻ sản phẩm và modal chi tiết sản phẩm:
     - Màu Xanh (`>= 80%`): *"Đánh giá xác thực độ tin cậy cao"*.
     - Màu Vàng/Đỏ (`< 80%`): Cảnh báo *"Phát hiện dấu hiệu đánh giá trùng lặp/bất thường"* kèm so sánh trực quan **Sao Gốc (`4.9★`) vs Sao Thực `Trustpilot` (`3.9★`)**.
  2. Vẽ **Biểu đồ Radar SVG các khía cạnh của ngành hàng** (`Thời trang` / `Son môi` / `Skincare`) dựa trên điểm `Wilson Score 95%`, kèm thanh tỷ lệ Khen / Trung tính / Chê cho từng khía cạnh.
  3. Danh sách bình luận bên dưới có bộ lọc: **`Tất cả`** · **`Đánh giá Xác thực (Tin cậy cao)`** · **`Đánh giá Nghi vấn (Đã lọc khỏi điểm sao)`** (hiển thị rõ tag khía cạnh `BamiBERT` bóc tách được và lý do vì sao bình luận nghi vấn bị giảm trọng số $c_i$).
