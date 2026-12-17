# Sprint 5 — Trí Tuệ Vận Hành Tự Hành Chủ Shop & Kệ Chiến Dịch Đa Mùa (`Autonomous Seller Center`)

**Thời gian:** `28/11/2026 – 02/12/2026`  
**Project Linear:** `P-DAC-5` (`DAC-41` → `DAC-49`, `DAC-51`)  
**Quyết định kiến trúc đã chốt:** `D-049`, `D-050`, `D-051`, `D-052` tại [DECISIONS.md](../product/DECISIONS.md)  
**Hợp đồng API:** [openapi-sprint5.yaml](../../specs/005-sprint5-autonomous-seller/contracts/openapi-sprint5.yaml)  
*(Cụm Phòng Kiểm toán CSV Độc lập `/audit-csv` và Cổng Quản trị Sàn `/admin` + Đồ thị Mạng bắt ổ Seeding được tách riêng sang **Sprint 6 — `P-DAC-6`** theo `D-049`.)*

---

## 1. Sprint Goal

Mở khóa trọn vẹn 2 tab AI đang chờ trên Sidebar Kênh Người Bán (`Quản lý tồn kho AI` & `Công cụ tối ưu AI`), kết hợp dữ liệu giao dịch thật (`orders`), thị giác máy tính (`YOLOv8n + CLIP 512d`), ngôn ngữ tự nhiên (`BamiBERT v3 17 khía cạnh`), tìm kiếm trực tuyến (`Google Search Grounding`) và toán học tối ưu hóa để khép kín vòng lặp **Phát hiện vấn đề → Giả lập What-If → Đề xuất Playbook đa bước → Chủ shop tinh chỉnh & Phê duyệt → Đo lường Trước/Sau & Hoàn tác 1 chạm**, đồng thời xuất bản **Kệ Chiến dịch Đa mùa hòa hợp bản sắc riêng từng shop** trên `/shops/:shopId` mà vẫn giữ **Chatbot Người mua tư vấn khách quan 100%**.

---

## 2. Sáu Mô-đun Cốt Lõi & Chốt Chặn An Toàn (`S5-M1` → `S5-M6`)

| Mã | Tên mô-đun | Đặc tả nghiệp vụ & Chốt chặn kỹ thuật bắt buộc |
| :--- | :--- | :--- |
| **`S5-M1`** | **Màn hình Đón `"3 Việc Ưu Tiên Hôm Nay"` & Chuông Header** | Chuông cảnh báo `🔥 / ⚠️` trên Header `/seller` + khối **Top-3 Hành Động Đáng Tiền Nhất Ngày** hiển thị `estimatedImpactVnd` và nhãn `confidenceLevel` (`HIGH \| MEDIUM \| LOW`) giúp chủ shop nhỏ không bị ngợp thông tin. |
| **`S5-M2`** | **Tối ưu Tồn kho Có Trần Vốn, Cold-Start, Cận Date (`FEFO`) & `What-If`** | • Tính `daysToStockout` từ tốc độ bán + `Delta_Sentiment` của `BamiBERT v3` và chia Ma trận 4 ô (`RESTOCK_URGENT`, `QUALITY_FREEZE`, `HIGH_QUALITY_OVERSTOCK`, `STABLE`).<br/>• **Cold-Start Guard (`D-050`):** Nếu SKU có `n_review < 5` hoặc `n_order < 3` trong kỳ, tự động co mẫu (shrinkage) về trung bình shop và gắn `confidenceLevel = LOW` (`Ít dữ liệu — Đang theo dõi`).<br/>• **Trần vốn (`budgetVnd`):** Phân bổ lượng nhập tối ưu không vượt ngân sách vốn nhập hàng.<br/>• **Mỹ phẩm Cận Date (`FEFO < 90 ngày`):** Lưu `batchCode` + `expiryDate`; dưới 90 ngày tự chặn gợi ý nhập mới và đẩy sang ưu tiên xả cận date minh bạch.<br/>• **Thanh trượt `What-If Simulator`:** Giả lập `% giảm giá` & `leadTimeDays`, trả về dải biên độ dao động `P10 / P50 / P90`. |
| **`S5-M3`** | **Radar Đối chuẩn Ngành Bảo mật `k-Anonymity` (`Khu A`)** | Chồng biểu đồ 17 khía cạnh của Shop lên Trung bình Ngành trên sàn; bắt buộc kiểm tra **`k >= 3` gian hàng khác đang `ACTIVE`** cùng ngành (`D-050`) — dưới 3 shop tự động ẩn đường ngành để chống suy ngược đối thủ. |
| **`S5-M4`** | **Bác sĩ Đa phương thức, Ghép Bộ & Ưu tiên Review (`Khu B`)** | • Khám đồng thời **Ảnh bìa (`YOLOv8n / Vision`)** + **Chữ mô tả (`BamiBERT` theo biến thể SKU)**, viết bản vá `Trước ↔ Sau`, chấm lại `listingHealthScore` (`/100`).<br/>• **Claim & Spec Guardrail (`D-051`):** Cấm tự bịa công dụng không có căn cứ; bật `touchesHardSpecs = true` (Cờ Cảnh Báo Đỏ bắt Chủ shop tick xác nhận riêng) khi chạm thông số kỹ thuật cứng.<br/>• Truyền hướng dẫn chọn size/loại da đã duyệt sang `Buyer AI Concierge` (giữ tư vấn khách quan, tuyệt đối không lái khách mua hàng tồn).<br/>• Ghép đôi `Smart Bundle` bằng `CLIP 512d` + bảng chấm điểm khẩn cấp review `priorityScore` (`0–100`, mục §4.3 Đề cương), tách riêng review nghi spam. |
| **`S5-M5`** | **Trung tâm Điều hành Playbook Đa mùa, `Stop-Loss` & `Rollback` (`Khu C`)** | • **Playbook 4 bước hỗ trợ nhiều sản phẩm & mọi dịp** (`NOEL`, `TET`, `HALLOWEEN`, `SUMMER`, `BLACK_FRIDAY`, `CUSTOM`): *(1) Gom rổ 3–6 SP dư kho hợp mùa (loại size khan `<= 5`) + món nhỏ kéo AOV → (2) Batch SEO Google Search → (3) Mở Voucher kéo AOV (khóa trần `<= 30%`) + kiểm tra xung đột `Pre-Flight` + cài Cầu chì `Stop-Loss` (tự ngắt theo đáy kho hoặc trần tiền giảm) → (4) Xuất bản kệ `SEASONAL_CAMPAIGN` hòa hợp bản sắc riêng từng shop trên `/shops/:shopId`*.<br/>• So sánh **Phương án A (Giữ biên lợi nhuận) vs Phương án B (Thu hồi vốn nhanh)** + sửa số trực tiếp trên thẻ.<br/>• **3 tầng `Autopilot`** (tự cảm ơn review 5★ có rate-limit & đổi câu chữ chống spam; tự thắng phanh ngắt đẩy bán khi review 1–2★ lỗi tăng vọt) + hộp truy vết **`X-Ray`** + **`Full Rollback` 1 chạm** từ `snapshotsBefore[]` + bảng đo hiệu quả thực tế `7 ngày Trước vs Sau`. |
| **`S5-M6`** | **Bộ Chỉ số Đánh giá Thực nghiệm Bảo vệ (`Evaluation Suite`)** | Tự động đo và xuất báo cáo 4 chỉ số bảo vệ trước Hội đồng: *(1) Số ngày tránh đứt hàng (`Stockout Days Saved`)*, *(2) Tỷ lệ chặn vi phạm Guardrail `100%`*, *(3) Mức tăng `Listing Health Score`*, *(4) Tỷ lệ duyệt & tinh chỉnh đề xuất*. |

---

## 3. Phân Bổ 10 Tasks Cân Bằng 3 Thành Viên (`DAC-41` → `DAC-49`, `DAC-51`)

| Mã Linear | Phụ trách | Review | Ước lượng | Nhánh Git | Phạm vi & Deliverable |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **`DAC-41`** *(Critical Path)* | **Tâm (`TV1`)** | Nguyên | 4h | `feat/sprint5-dac-41-42-43-44` | Mở rộng `Product` (`batchCode`, `expiryDate`, `verifiedCareGuide`), `ShopModel` (`autopilotConfig`, loại block `SEASONAL_CAMPAIGN`) và tạo schema `seller_action_proposals` (lưu Playbook 4 bước đa SP, Option A/B, `stopLossRule`, `snapshotsBefore[]`, `postActionMetrics`). |
| **`DAC-42`** | **Tâm (`TV1`)** | Nguyên | 5h | `feat/sprint5-dac-41-42-43-44` | Backend API Tồn kho AI (`GET /api/v1/seller/ai-inventory`, `POST .../what-if`) & Đối chuẩn Ngành (`GET /api/v1/seller/ai-optimizer/benchmark` khóa cứng `k-anonymity >= 3` shop) + danh sách Review ưu tiên §4.3 & chẩn đoán Listing Doctor. |
| **`DAC-43`** | **Tâm (`TV1`)** | Nguyên | 5h | `feat/sprint5-dac-41-42-43-44` | Backend API Trung tâm Đề xuất & Thực thi Playbook (`GET/POST /api/v1/seller/action-proposals`, `POST .../:id/approve` có kiểm tra `specMutationConfirmed` & trần giảm `<= 30%`, `POST .../:id/rollback` nguyên tử, `PUT /api/v1/seller/shops/me/autopilot`) + tích hợp Cầu chì `Stop-Loss` tự ngắt trong `OrdersService.checkout`. |
| **`DAC-44`** | **Tâm (`TV1`)** | Nguyên | 4h | `feat/sprint5-dac-41-42-43-44` | Bộ Backend E2E Tests Sprint 5 (`apps/backend/test/sprint5-autonomous-seller.e2e-spec.ts`): kiểm chứng RBAC chéo shop, `k-anonymity < 3`, Cold-Start/Capital Cap/FEFO, khóa thông số cứng, duyệt Playbook đa SP → `Stop-Loss` tự ngắt → `Rollback` 100% nguyên trạng & đảm bảo toàn bộ E2E Sprint 1–5 PASS. |
| **`DAC-45`** | **Nghĩa (`TV3`)** | Tâm | 6h | `feat/sprint5-dac-45-46-47` | FastAPI Toán Tồn kho (`POST /api/v1/ai/seller/inventory-optimize` & `/inventory-what-if` trả `P10/P50/P90`, Cold-Start shrinkage, phân bổ `budgetVnd`, `FEFO < 90d`) + `POST /api/v1/ai/seller/listing-doctor` (`YOLOv8n/Vision` + `BamiBERT` + `CLIP Smart Bundle` + `Claim/Spec Guardrail` + truyền hướng dẫn chọn size/da khách quan sang `Buyer AI Concierge`). |
| **`DAC-46`** | **Nghĩa (`TV3`)** | Tâm | 6h | `feat/sprint5-dac-45-46-47` | FastAPI `POST /api/v1/ai/seller/playbook-generate` (gom rổ đa SP hợp mùa + món kéo AOV, Option A vs B, Batch SEO Google Search, `evidenceXray`) + nâng cấp `ShopStorefrontPage.tsx` & `storefront-2026.css` render khối `SEASONAL_CAMPAIGN` (`Noel / Tết / Halloween / Mùa Hè...`) tiệp bản sắc riêng từng shop & tự ẩn món chạm `Stop-Loss`. |
| **`DAC-47`** | **Nghĩa (`TV3`)** | Tâm | 5h | `feat/sprint5-dac-45-46-47` | Seed mẫu `batchCode` + `expiryDate` cận hạn cho mỹ phẩm trên Atlas, nối `SellerAiAssistantDrawer` với `action-proposals`, viết `tests/test_autonomous_seller_sprint5.py` & script đo 4 chỉ số thực nghiệm bảo vệ (`S5-M6`). |
| **`DAC-48`** | **Nguyên (`TV2`)** | Nghĩa | 6h | `feat/sprint5-dac-48-49-51` | Mở khóa tab `Quản lý tồn kho AI` (`SellerAiInventoryTab.tsx`), thêm Chuông báo `🔥 / ⚠️` trên Header + khối `"3 Việc Ưu Tiên Hôm Nay"`, Ma trận 4 ô, ô nhập `Ngân sách vốn`, nhãn `Ít dữ liệu` / `Cận Date` và Thanh trượt `What-If Simulator` vẽ biểu đồ dải `P10–P90`. |
| **`DAC-49`** | **Nguyên (`TV2`)** | Nghĩa | 6h | `feat/sprint5-dac-48-49-51` | Mở khóa tab `Công cụ tối ưu AI` — Khu A (Biểu đồ SVG `Radar 17 khía cạnh 2 lớp` có khóa `k-anonymity`) & Khu B (Bác sĩ Đa phương thức khám Ảnh + Chữ diff `Trước ↔ Sau`, hộp Cảnh báo Đỏ xác nhận thông số cứng, thẻ `Smart Bundle` & bảng Ưu tiên Review §4.3). |
| **`DAC-51`** | **Nguyên (`TV2`)** | Nghĩa | 6h | `feat/sprint5-dac-48-49-51` | Xây dựng Khu C `Trung tâm Điều hành Tự hành` (`SellerActionCenter.tsx`): chọn dịp mùa lễ, chuyển `Option A / B`, tick đa SP & 4 bước, sửa thông số live tính lại tiền, cảnh báo `Pre-Flight` + `Stop-Loss`, công tắc 3 tầng `Autopilot`, ngăn kéo `X-Ray`, tab `Lịch sử & Đo hiệu quả 7 ngày Trước–Sau` kèm nút `Hoàn tác 1 chạm`; `tsc && vite build` 0 lỗi. |

---

## 4. Ranh Giới File (Chống Conflict) & Definition of Done (DoD)

- **Phân tách file tuyệt đối**:
  - **Tâm (`TV1`)**: chỉ chỉnh `apps/backend/src/*` và `apps/backend/test/*`.
  - **Nguyên (`TV2`)**: chỉ chỉnh `apps/web/src/pages/seller/*`, `apps/web/src/services/sellerApi.ts`, `apps/web/src/styles/seller.css`.
  - **Nghĩa (`TV3`)**: chỉnh `apps/ai-service/*`, `apps/web/src/pages/buyer/ShopStorefrontPage.tsx`, `apps/web/src/styles/storefront-2026.css`, `apps/web/src/components/seller/SellerAiAssistantDrawer.tsx` và script Python dữ liệu/thực nghiệm.
- **Kiểm chứng bắt buộc trước khi chuyển `Done`**:
  - Backend: `nest build` + toàn bộ `npm run test:e2e` (Sprint 1–5) PASS 100%.
  - AI Service: `pytest` PASS 100% (bao gồm test Cold-Start, `k-anonymity`, chống bịa công dụng, không thiên vị hàng tồn ở Buyer Chatbot & `BR-AH-05`).
  - Web: `tsc --noEmit && vite build` 0 lỗi, `npx astryx doctor` 0 fail; luồng live end-to-end (Chủ shop chạy Playbook Đa mùa → kệ `SEASONAL_CAMPAIGN` lên `/shops/:shopId` đúng bản sắc shop → bấm `Hoàn tác` khôi phục sạch 100%).
