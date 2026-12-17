# Sprint 3 — `Visual Search` 2 Bước, Bàn Cân AI Đối Đầu & Khiên Cảnh Báo Chọn SKU

**Thời gian:** `21/11/2026 – 25/11/2026`  
**Project Linear:** `P-DAC-3` (`DAC-21` → `DAC-30`)  
**Quyết định kiến trúc đã chốt:** `D-041`, `D-042`, `D-043`, `D-044` tại [DECISIONS.md](../product/DECISIONS.md)  
**Hợp đồng API:** [openapi-sprint3.yaml](../../specs/003-sprint3-visual-compare-shield/contracts/openapi-sprint3.yaml)

---

## 1. Sprint Goal

Đột phá trải nghiệm mua sắm thông minh đa phương thức trên cả Website & App Android/iOS:
1. **Tìm kiếm bằng Hình ảnh 2 bước (`Visual Search` — `US-07`)**: Khách tải/chụp 1 ảnh sản phẩm (kèm tùy chọn lọc ngành/giá/chữ) → `YOLOv8n` tự khoanh vùng món hàng bỏ nền nhiễu *(fallback toàn ảnh / center-crop khi `conf < 0.25` cho son môi & mỹ phẩm)* → `openai/clip-vit-base-patch32` trích vector `512 chiều` chuẩn hóa L2 → truy vấn bắt buộc bằng **`MongoDB Atlas $vectorSearch` (HNSW)** qua index `product_visual_embedding_idx`.
2. **Bàn Cân AI Đối Đầu (`/compare` — `US-08`)**: Khách chọn 2–3 sản phẩm **cùng ngành** → xem Biểu đồ Radar 7 trục chồng lớp 2–3 màu, so sánh Độ tin cậy đánh giá (`AI Trust Score`), giá/tồn kho và đoạn **AI Harness chốt kèo tư vấn** dựa trên dữ liệu thực.
3. **Khiên Nhắc Chọn SKU 2 Trạng Thái (`Smart Fit / Skin Shield` — `US-09`)**: Hiển thị Khiên **Xanh (`SAFE`)** hoặc **Vàng (`WARNING`, khi `>= 2` lượt chê khía cạnh nhạy cảm)** ngay dưới nút chọn phân loại trên trang Chi tiết sản phẩm Web & App Mobile.

---

## 2. Cấu Hình Bắt Buộc MongoDB Atlas Vector Search Index (`D-042`)

Trong **`DAC-21`**, tạo Vector Search Index trên **MongoDB Atlas UI** → Database `dacn2_marketplace` → Collection `products`:
- **Index Name:** `product_visual_embedding_idx`
- **Index Type:** `Vector Search`
- **JSON Definition:**
```json
{
  "fields": [
    {
      "type": "vector",
      "path": "visualEmbedding",
      "numDimensions": 512,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "status"
    },
    {
      "type": "filter",
      "path": "category"
    }
  ]
}
```

---

## 3. Phân Bổ 10 Tasks Cân Bằng 3 Thành Viên

| Mã Linear | Người phụ trách | Ước lượng | Phạm vi & Deliverable |
| :--- | :--- | :---: | :--- |
| **`DAC-21`** *(Critical Path)* | **Tâm (`TV1`)** | 3h | Thêm `visualEmbedding: number[]` (`select: false`) vào `ProductModel`, thêm `skuShield` vào `ProductReviewSummaryDto`, tạo Index `product_visual_embedding_idx` trên Atlas UI, chốt `openapi-sprint3.yaml`. |
| **`DAC-22`** | **Nghĩa (`TV3`)** | 6h | FastAPI `apps/ai-service/src/visual_search/`: lazy-load `YOLOv8n` + `openai/clip-vit-base-patch32` + Smart Fallback (`conf < 0.25`) → mở `POST /api/v1/ai/visual/crop-embed` & `embed-batch` → backfill `visualEmbedding[512]` cho 38 sản phẩm từ ảnh R2 `cuoiki`. |
| **`DAC-23`** | **Nghĩa (`TV3`)** | 5h | Logic sinh Khiên SKU 2 trạng thái (`SAFE`/`WARNING`) từ `BamiBERT v3` + FastAPI `POST /api/v1/ai/harness/compare-summary` chốt kèo 2–3 SP cùng ngành (grounded, tiếng Việt phổ thông). |
| **`DAC-24`** | **Nghĩa (`TV3`)** | 5h | `pytest` đầy đủ Sprint 3 (`visual_search` + `compare-summary`) & chạy Benchmark `Top-1 / Top-5 Recall` + latency lưu vào `docs/benchmarks/VISUAL_SEARCH_BENCHMARK_SPRINT3.md`. |
| **`DAC-25`** | **Tâm (`TV1`)** | 6h | Backend `POST /api/v1/catalog/visual-search` (upload ảnh <= 5MB + filter ngành/giá/chữ → gọi FastAPI `crop-embed` → truy vấn bắt buộc Atlas `$vectorSearch`) + auto-embed ảnh mới trong `SellerProductsService`. |
| **`DAC-26`** | **Tâm (`TV1`)** | 5h | Backend `POST /api/v1/catalog/compare` (validate 2–3 SP **cùng ngành**, trả `400` nếu khác ngành → tổng hợp Radar/Trust/Giá/Kho → gọi AI Harness chốt kèo). |
| **`DAC-27`** | **Tâm (`TV1`)** | 5h | Tích hợp tính `skuShield` 2 trạng thái vào `ReviewsService.recalculateProductSummary()`, recalculate 38 SP trên Atlas & viết Backend E2E test `test/sprint3-visual-compare-shield.e2e-spec.ts`. |
| **`DAC-28`** | **Nguyên (`TV2`)** | 6h | Web `VisualSearchModal.tsx` + nút Camera trên thanh tìm kiếm `BuyerCatalogPage` (kéo thả/chọn ảnh, vẽ khung `bbox` kiểu Google Lens, hiện kết quả kèm `% tương đồng`). |
| **`DAC-29`** | **Nguyên (`TV2`)** | 6h | Web Bàn cân `/compare` (`ProductComparePage.tsx`: nút `+ So sánh`, thanh nổi chọn tối đa 3 SP cùng ngành, Radar SVG chồng lớp 2–3 màu, AI chốt kèo) + gắn Khiên SKU Xanh/Vàng trên `ProductDetailPage.tsx`. |
| **`DAC-30`** | **Nguyên (`TV2`)** | 6h | Mobile Expo (`apps/mobile`): `expo-image-picker` gọi `Visual Search`, hiển thị Khiên SKU 2 trạng thái & So sánh nhanh 2 SP cùng ngành. |

---

## 4. Quy Tắc Git & Definition of Done (DoD)

- **Nhánh Git bắt buộc**: Mỗi thành viên làm trên nhánh riêng (`feat/sprint3-dac-21-25-26-27`, `feat/sprint3-dac-22-23-24`, `feat/sprint3-dac-28-29-30`), **không push thẳng lên `origin/main`** để tránh conflict như cuối Sprint 2.
- **Bảo mật dữ liệu**: `visualEmbedding` (512 số float) tuyệt đối không xuất hiện trong `GET /api/v1/catalog/products`, `GET /api/v1/catalog/products/:id` hay `POST /api/v1/catalog/visual-search`.
- **Kiểm chứng bắt buộc trước khi chuyển `Done`**:
  - Backend: `nest build` + toàn bộ `npm run test:e2e` PASS.
  - AI Service: `pytest` PASS 100%.
  - Web: `tsc && vite build` 0 lỗi.
  - Mobile: `npx tsc --noEmit` 0 lỗi.
