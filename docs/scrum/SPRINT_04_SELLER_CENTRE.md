# Sprint 4 — Kênh Người Bán chuẩn Shopee Seller Centre & Trang Trí Shop (Storefront Builder)

**Thời gian:** `24/11/2026 – 28/11/2026`  
**Project Linear:** `P-DAC-4` (`DAC-31` → `DAC-40`)  
**Quyết định kiến trúc đã chốt:** `D-045`, `D-046`, `D-047`, `D-048` tại [DECISIONS.md](../product/DECISIONS.md)  
**Hợp đồng API:** [openapi-sprint4.yaml](../../specs/004-sprint4-seller-centre/contracts/openapi-sprint4.yaml)

---

## 1. Sprint Goal

Lột xác toàn bộ Kênh Người Bán (`/seller`) từ giao diện form kỹ thuật ban đầu thành **Shopee Seller Centre vận hành thực chiến** (chuẩn cấu trúc 7 nhóm của `banhang.shopee.vn`), kết nối trực tiếp vào **Cloudflare R2**, **MongoDB Atlas**, **Goong Map** và **BamiBERT v3 + AI Harness**, đồng thời mở **Trình Trang Trí Shop (Shop Decoration Builder)** xuất bản trực tiếp ra **Trang chủ Gian hàng riêng `/shops/:shopId`** phía Người mua:

1. **Khung Shopee Seller Centre & Trang Tổng quan (`D-045`)**: Sidebar trái 7 nhóm (*Quản lý Đơn hàng · Quản lý Sản phẩm · Kênh Marketing · Chăm sóc Khách hàng · Tài chính · Dữ liệu · Quản lý Shop*, chừa sẵn 2 mục chờ gọn đẹp cho Sprint 5: *Quản lý Tồn kho AI* & *Công cụ Tối ưu AI*); bố cục Tổng quan 70/30 gồm *Danh sách cần làm*, *Phân tích bán hàng 7/30 ngày*, *Hiệu quả bán hàng* và *Tab Doanh thu*.
2. **Quản lý Sản phẩm & Upload ảnh Cloudflare R2 (`D-046`)**: Bảng sản phẩm có thumbnail, lọc trạng thái, sửa nhanh giá/tồn/ẩn-hiện; Form Đăng/Sửa SP upload nhiều ảnh trực tiếp lên Cloudflare R2 (tự động kích hoạt auto-embed CLIP 512d Visual Search), chọn Danh mục 3 cấp Shopee + Giới tính, khối lượng/kích thước gói và bảng SKU Màu×Size.
3. **Trang Trí Shop (`Shop Decoration`) & Trang chủ Gian hàng `/shops/:shopId` (`D-047`)**: Chủ shop tự thiết kế trang chủ gian hàng bằng tối đa **8 block thuộc 5 loại** (`HERO_BANNER`, `PRODUCT_COLLECTION`, `LOOKBOOK_GRID`, `PROMO_HIGHLIGHT`, `BRAND_STORY`) + Màu chủ đạo `themeColor` + 3 mẫu thiết kế nhanh + AI gợi ý bố cục + Live Preview → xuất bản thẳng ra **`/shops/:shopId`** phía Người mua.
4. **Voucher của Shop (`D-048`), Giao hàng loạt & Trung tâm Đánh giá Human-in-the-loop (`PB-07`, `PB-12`)**: Tạo thẻ Voucher hiển thị trên `/shops/:shopId` và tự động đồng bộ sự thật vào `policyAndPromotions` cho AI Chatbot; xác nhận đơn hàng loạt & in phiếu giao hàng; quản lý đánh giá kèm thẻ khía cạnh BamiBERT v3 + Khiên SKU, nút **AI Soạn nháp phản hồi** → Chủ shop sửa & duyệt đăng công khai.
5. **Dữ liệu Demo thực chiến trên MongoDB Atlas**: Gắn 3 tài khoản Seller demo vào 3 shop Mall thật giàu dữ liệu (**Coolmate**, **TEELAB VIETNAM**, **La Roche-Posay Chính Hãng**) kèm ~30 đơn hàng lịch sử 30 ngày và 3 giao diện Trang Trí Shop mẫu khác biệt.

---

## 2. Năm Loại Block Trang Trí Shop Chuẩn Hóa (`D-047`)

Lưu trong `ShopModel.storefrontLayout.blocks[]` (tối đa 8 block, trường `enabled: boolean` để ẩn/hiện nhanh):

| Loại Block (`type`) | Mô tả hiển thị trên `/shops/:shopId` | Dữ liệu chính |
| :--- | :--- | :--- |
| **`HERO_BANNER`** | Banner ảnh lớn / Slider 1–4 ảnh (tải lên R2) có tiêu đề, phụ đề & nút CTA dẫn thẳng tới sản phẩm/danh mục | `slides[{ imageUrl, headline, caption, ctaLabel, targetProductId, targetSubCategory }]` |
| **`PRODUCT_COLLECTION`** | Khối Bộ sưu tập sản phẩm (vd *"BST Thu Đông"*, *"Bán Chạy Nhất"*) | `title`, `selectionMode` (`MANUAL \| TOP_TRUSTED \| BEST_PRICE \| NEWEST`), `productIds[]`, `limit` |
| **`LOOKBOOK_GRID`** | Lưới 2–3 ảnh Lookbook/Danh mục nổi bật bấm lọc nhanh trong shop | `title`, `tiles[{ imageUrl, label, targetSubCategory }]` |
| **`PROMO_HIGHLIGHT`** | Khối thẻ Voucher & Chính sách ưu đãi chính thức của shop | Đọc đồng bộ từ `shop.vouchers[]` và `shop.policyAndPromotions` |
| **`BRAND_STORY`** | Khối Câu chuyện thương hiệu / Cam kết Mall chính hãng | `title`, `storyImageUrl`, `storyBody`, `highlights[]` |

*(Shop nào chưa tự trang trí sẽ tự động render bố cục mặc định gồm Header Mall + Khối Ưu đãi + SP tin cậy nhất + Tất cả SP.)*

---

## 3. Phân Bổ 10 Tasks Cân Bằng 3 Thành Viên (`DAC-31` → `DAC-40`)

| Mã Linear | Phụ trách | Review | Ước lượng | Nhánh Git | Phạm vi & Deliverable |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **`DAC-31`** *(Critical Path)* | **Tâm (`TV1`)** | Nguyên | 4h | `feat/sprint4-dac-31-32-33-34` | Mở rộng `ShopModel` (`logoUrl`, `coverUrl`, `themeColor`, `contactPhone`, `shippingChannels`, `vouchers[]`, `storefrontLayout`) + API `POST /api/v1/seller/media/upload` (Cloudflare R2, JPG/PNG/WebP `<= 5MB`). |
| **`DAC-32`** | **Tâm (`TV1`)** | Nguyên | 5h | `feat/sprint4-dac-31-32-33-34` | Backend `GET /api/v1/seller/dashboard/overview`, `PUT /api/v1/seller/shops/me/decoration`, `PUT /api/v1/seller/shops/me/vouchers` (tự sync `policyAndPromotions`), `PATCH .../quick-update`, `POST /api/v1/seller/orders/batch-confirm` & mở rộng `GET /api/v1/catalog/shops/:shopId`. |
| **`DAC-33`** | **Tâm (`TV1`)** | Nguyên | 5h | `feat/sprint4-dac-31-32-33-34` | Backend Trung tâm Đánh giá & Duyệt phản hồi (`GET /api/v1/seller/reviews` khóa `shopId`, `POST .../reply-draft`, `PUT .../reply-publish` trả công khai phía Buyer). |
| **`DAC-34`** | **Tâm (`TV1`)** | Nguyên | 4h | `feat/sprint4-dac-31-32-33-34` | Bộ Backend E2E Tests Sprint 4 (`apps/backend/test/sprint4-seller-centre.e2e-spec.ts`) kiểm chứng upload validation, RBAC cô lập shop, decoration, voucher sync, batch confirm, draft→publish reply & 100% E2E Sprint 1–4 PASS. |
| **`DAC-35`** | **Nghĩa (`TV3`)** | Tâm | 5h | `feat/sprint4-dac-35-36-37` | FastAPI `POST /api/v1/ai/seller/reply-draft` (BamiBERT v3 + Vertex AI + Guardrails `BR-AH-05`), `POST /api/v1/ai/seller/decoration-suggest`, và nâng cấp Seller AI Harness (`PB-07` tra kho sắp hết & đánh giá tiêu cực của riêng shop). |
| **`DAC-36`** | **Nghĩa (`TV3`)** | Tâm | 4h | `feat/sprint4-dac-35-36-37` | Script Python idempotent seed dữ liệu demo thực chiến lên Atlas: 3 tài khoản Seller demo (`seller.coolmate@vku.udn.vn`, `seller.teelab@vku.udn.vn`, `seller.laroche@vku.udn.vn`) + ~30 đơn hàng lịch sử 30 ngày + 3 bộ `storefrontLayout` & `vouchers` mẫu đẹp (giữ nguyên 2 shop seed cũ). |
| **`DAC-37`** | **Nghĩa (`TV3`)** | Tâm | 7h | `feat/sprint4-dac-35-36-37` | Xây trang Trang chủ Shop `/shops/:shopId` (`ShopStorefrontPage.tsx`, render 5 loại block + Voucher + Tab `Dạo / Sản phẩm / Chính sách` + Chat AI Shop `SHOP_SCOPED`, nối nút *"Xem Shop"*), hiển thị Phản hồi Chủ shop trên `ProductTrustRadarCard.tsx`, tạo `SellerAiAssistantDrawer.tsx` & `pytest` Sprint 4. |
| **`DAC-38`** | **Nguyên (`TV2`)** | Nghĩa | 6h | `feat/sprint4-dac-38-39-40` | Khung Layout Shopee Seller Centre (`/seller`: Sidebar trái 7 nhóm, bỏ chữ debug, đăng nhập nhanh 3 shop Mall thật) + Trang Tổng quan 70/30 (*Danh sách cần làm*, *Phân tích bán hàng 7/30 ngày*, *Hiệu quả bán hàng*) + Tab *Tài chính / Doanh thu*. |
| **`DAC-39`** | **Nguyên (`TV2`)** | Nghĩa | 7h | `feat/sprint4-dac-38-39-40` | Tab *Quản lý Sản phẩm* (ảnh thumbnail, lọc trạng thái, sửa nhanh giá/tồn/ẩn-hiện, Form Upload ảnh R2 + Danh mục 3 cấp Shopee + khối lượng/kích thước + bảng SKU) & Tab *Trang Trí Shop* (`ShopDecorationTab` 2 cột: chỉnh 5 loại block, sắp thứ tự Lên/Xuống, màu chủ đạo, 3 template nhanh, AI gợi ý, Live Preview & Xuất bản). |
| **`DAC-40`** | **Nguyên (`TV2`)** | Nghĩa | 6h | `feat/sprint4-dac-38-39-40` | Nâng cấp *Quản lý Đơn hàng* (6 tab trạng thái, tìm mã đơn, xác nhận hàng loạt, modal In phiếu giao hàng) + Tab *Kênh Marketing (Voucher)* + Tab *Quản lý Đánh giá* (BamiBERT tag, Khiên SKU, nút AI Soạn nháp → sửa → Duyệt đăng) + Tab *Hồ sơ Shop & Kho Goong Map*; `tsc && vite build` 0 lỗi. |

---

## 4. Ranh Giới File (Chống Conflict) & Definition of Done (DoD)

- **Phân tách file tuyệt đối**:
  - **Tâm**: chỉ chỉnh `apps/backend/src/*` và `apps/backend/test/*`.
  - **Nguyên**: chỉ chỉnh `apps/web/src/pages/seller/*`, `apps/web/src/services/sellerApi.ts`, `apps/web/src/services/sellerOrderApi.ts`, `apps/web/src/styles/seller.css`.
  - **Nghĩa**: chỉnh `apps/ai-service/*`, script Python seed Atlas, `ShopStorefrontPage.tsx`, `ProductTrustRadarCard.tsx`, `SellerAiAssistantDrawer.tsx`, `App.tsx`, `BuyerCatalogPage.tsx`, `ProductDetailPage.tsx`, `buyer.css`.
- **Quy tắc Git**: Không push trực tiếp lên `main`; làm trên nhánh riêng theo bảng trên và mở Review trước khi ghép vào `main`.
- **Kiểm chứng bắt buộc trước khi chuyển `Done`**:
  - Backend: `nest build` + toàn bộ `npm run test:e2e` (Sprint 1–4) PASS.
  - AI Service: `pytest` PASS 100% (bao gồm test chống vượt quyền chéo shop & chống hứa hoàn tiền `BR-AH-05`).
  - Web: `npx tsc --noEmit && npm run build` 0 lỗi; luồng live end-to-end (Seller xuất bản Trang Trí Shop → `/shops/:shopId` đổi ngay; Seller duyệt phản hồi review → hiển thị ngay trên trang chi tiết SP).
- **Lộ trình kế tiếp (Sprint 5)**: Gắn trực tiếp vào 2 mục chờ trên Sidebar Seller Centre (*Quản lý Tồn kho AI `Days-to-Stockout`* & *Công cụ Tối ưu AI `AI Listing Doctor` + Thẻ đề xuất 1 chạm*), mở Phòng Kiểm toán CSV (`/audit-csv`) và Trang Admin (`/admin`).
