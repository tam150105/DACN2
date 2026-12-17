# Kế hoạch & Sprint Backlog — Sprint 1 (Sàn mới DACN2)

Ngày lập: 15/11/2026. Căn cứ: `D-023` → `D-032`, [AI_HARNESS_AND_CATALOG_BA.md](../product/AI_HARNESS_AND_CATALOG_BA.md).
Được xây dựng bằng bộ kỹ năng **PM Skills (`pm-sprint-plan`)**, **BA-Kit (`ba-agile`)** và **Spec Kit (`speckit-tasks`)**.

---

## 1. Thông tin chung & Năng lực nhóm (`pm-sprint-plan`)

- **Sprint:** Sprint 1 (Xây dựng nền móng sàn nhiều shop mới & khung AI Harness).
- **Bảng quản lý trực tuyến (Linear):** [Project Sprint 1 trên Linear (`DAC-1` → `DAC-10`)](https://linear.app/nghianee/project/sprint-1-nen-mong-san-dja-kenh-and-ai-harness-7-lop-a8e7a0ba752b) | [Danh sách Issues Team DACN2](https://linear.app/nghianee/team/DAC/active).
- **Thời gian:** 1 tuần (7 ngày: 16/11/2026 – 22/11/2026).
- **Sprint Goal:** Dựng xong nền móng sàn mới chạy được luồng đầu tiên: Chủ shop đăng nhập trên Web tạo được Gian hàng (kèm chính sách khuyến mãi) và đăng Sản phẩm/SKU (`sellingPrice`, `stock`, `status`); Người mua xem/tìm được hàng đang `ACTIVE` trên cả Website lẫn App điện thoại (Android/iOS) mà không lộ dữ liệu nội bộ shop hay sản phẩm ẩn; đồng thời bọc xong API cho Model AI hiện tại và chứng minh khung AI Harness chặn được 4 kịch bản "AI gây chuyện".
- **Nhân sự (đã xác nhận theo D-033):**
  - **TV1 — Tâm (`tampt.23it@vku.udn.vn`):** Phụ trách `US-01` (`DAC-1`..`DAC-4`) | Review chéo cho Nghĩa (`TV3`).
  - **TV2 — Nguyên (`nguyennt2.23itb@vku.udn.vn`):** Phụ trách `US-02` (`DAC-5`..`DAC-7`) | Review chéo cho Tâm (`TV1`).
  - **TV3 — Trần Trung Nghĩa (`nghiatt.23itb@vku.udn.vn`):** Phụ trách `US-03` (`DAC-8`..`DAC-10`) | Review chéo cho Nguyên (`TV2`).
- **Tổng quỹ giờ (Gross Capacity):** ~73 giờ/tuần.
- **Dự phòng (Buffer 20%):** ~15 giờ (ghép code, sửa lỗi, review chéo).
- **Quỹ giờ cam kết (Net Capacity):** **52 giờ** (**Tâm**: 18h, **Nguyên**: 18h, **Nghĩa**: 16h).

---

## 2. Giả thuyết kiểm chứng (`ba-agile` Hypothesis)

> *"Chúng tôi tin rằng việc tách 3 lát cắt dọc độc lập (`US-01`, `US-02`, `US-03`) ngay sau bước thống nhất Schema CSDL & OpenAPI (`T001`) sẽ giúp 3 thành viên Full-stack làm việc song song không bị nghẽn; chúng tôi biết điều này đúng khi cuối tuần cả Website, App điện thoại Android/iOS và dịch vụ AI Harness đều nối chung dữ liệu thật và vượt qua 4 bài kiểm thử bảo mật/ngữ cảnh."*

---

## 3. Bảng phân công Sprint Backlog theo Lát cắt dọc (`Vertical Slices`)

| Mã Task / Linear ID | Story | Nội dung công việc | Ước lượng | Phụ trách (Owner) | Review chéo | Trạng thái |
|---|---|---|---|---|---|---|
| **T001 (`DAC-1`)** | Dùng chung *(Critical Path)* | Thiết kế Schema MongoDB/Mongoose (`User`, `Shop`, `Product`, `ProductVariant/SKU`) & chốt hợp đồng OpenAPI chung. | 4h | **Tâm (TV1)** *(chủ trì, cùng Nguyên & Nghĩa)* | **Nguyên, Nghĩa** | `Done` |
| **T002 (`DAC-2`)** | **US-01** *(PB-02)* | Xây dựng module Auth & phân quyền RBAC (`Buyer`, `Seller`, `Admin`) trên `NestJS`. | 5h | **Tâm (TV1)** | **Nguyên (TV2)** | `Done` |
| **T003 (`DAC-3`)** | **US-01** *(PB-02)* | Xây dựng API `NestJS` cho Chủ shop tạo/sửa Gian hàng (Chính sách/Khuyến mãi) và Sản phẩm/SKU (khóa `shopId` từ phiên đăng nhập theo `BR-CAT-01`, kiểm soát `version`). | 5h | **Tâm (TV1)** | **Nguyên (TV2)** | `Done` |
| **T004 (`DAC-4`)** | **US-01** *(PB-02)* | Xây dựng màn hình Website (`React`) cho Chủ shop đăng nhập, thiết lập Gian hàng & quản lý Sản phẩm/SKU. | 4h | **Tâm (TV1)** | **Nguyên (TV2)** | `Done` |
| **T005 (`DAC-5`)** | **US-02** *(PB-02 / D-026)* | Xây dựng API `NestJS` công khai lấy danh sách/tìm kiếm/lọc sản phẩm (Thời trang, Son môi, Skincare) & gian hàng (chỉ hiển thị `ACTIVE` và ẩn dữ liệu quản trị nội bộ theo `BR-CAT-02`). | 4h | **Nguyên (TV2)** | **Nghĩa (TV3)** | `Done` |
| **T006 (`DAC-6`)** | **US-02** *(PB-02 / D-026)* | Xây dựng giao diện Người mua trên **Website (`React`)**: Trang chủ, Tìm kiếm/Lọc theo ngành, Chi tiết sản phẩm & Gian hàng. | 6h | **Nguyên (TV2)** | **Nghĩa (TV3)** | `Done` |
| **T007 (`DAC-7`)** | **US-02** *(PB-02 / D-026)* | Khởi tạo và xây dựng **App điện thoại Android/iOS (`React Native / Expo`)** nối chung API `T005`: Danh sách sản phẩm, Tìm kiếm/Lọc & Chi tiết sản phẩm (`BR-CAT-03`). | 8h | **Nguyên (TV2)** | **Nghĩa (TV3)** | `Done` |
| **T008 (`DAC-8`)** | **US-03** *(D-024)* | Kiểm kê **Model AI hiện tại** và đóng gói thành endpoint chuẩn trên `FastAPI` (nhận text đánh giá → trả về khía cạnh & cảm xúc Thời trang/Son môi/Skincare). | 6h | **Nghĩa (TV3)** | **Tâm (TV1)** | `Done` |
| **T009 (`DAC-9`)** | **US-03** *(D-027 / D-029)* | Xây dựng khung **AI Harness 7 lớp bước đầu**: System Prompt khóa ngữ cảnh theo vị trí mở chat (`BR-AH-01`) + RAG/Tool đọc sản phẩm & khuyến mãi thật (`BR-AH-02`) + Orchestrator/Caching (`BR-AH-06`). | 6h | **Nghĩa (TV3)** | **Tâm (TV1)** | `Done` |
| **T010 (`DAC-10`)** | **US-03** *(D-027 / D-035)* | Cài đặt **Guardrails** (`BR-AH-03`) và bộ kiểm thử tự động 4 kịch bản "AI gây chuyện": *(1) Dò dữ liệu nội bộ shop, (2) Hỏi sale ảo 1.000đ, (3) Đòi hoàn tiền qua chat, (4) Đứng ở Shop A hỏi sang Shop B*. | 4h | **Nghĩa (TV3)** | **Tâm (TV1)** | `Done` |

---

## 4. Quản trị rủi ro & Phụ thuộc (`pm-sprint-plan`)

1. **Đường găng (Critical Path):** `T001` phải hoàn tất trong 4 giờ đầu của Ngày 1 để `TV1`, `TV2`, `TV3` có chung cấu trúc dữ liệu chạy song song.
2. **Rủi ro lệch hợp đồng API giữa Web/App và Backend:** Giảm thiểu bằng cách xuất file hợp đồng JSON/OpenAPI tại `specs/001-sprint1-catalog-ai-harness/contracts/` ngay từ `T001`.
3. **Definition of Done (DoD) của Sprint 1:** Mỗi Story chỉ được chuyển sang `Done` khi: (1) chạy được thực tế trên môi trường local/test, (2) đạt toàn bộ tiêu chí Gherkin trong `AI_HARNESS_AND_CATALOG_BA.md`, và (3) đã được người review chéo kiểm tra.
