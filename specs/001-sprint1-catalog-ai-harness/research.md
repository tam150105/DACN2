# Phase 0 Research: Sprint 1 — Multi-Channel Catalog & 7-Layer AI Harness

Ngày lập: 15/11/2026. Giải quyết toàn bộ lựa chọn kỹ thuật cho Sprint 1 dựa trên đề cương §6 và quyết định `D-023` → `D-032`.

---

## 1. Công nghệ Ứng dụng Điện thoại Đa nền tảng (`D-025`, `D-026`, `D-030`)

- **Decision**: Sử dụng **React Native với Expo** cho ứng dụng điện thoại Android & iOS.
- **Rationale**: Cả 3 thành viên đều là Full-stack làm việc với `React` (Web) và `NestJS` (TypeScript). Dùng `React Native / Expo` cho phép dùng chung 100% ngôn ngữ TypeScript, kiểu dữ liệu (`types/interfaces`) và logic gọi API với Website `React`, đồng thời chạy thử nghiệm ngay trên cả máy ảo Android lẫn iPhone qua Expo Go mà không tốn thời gian cấu hình native phức tạp trong Sprint 1 tuần.
- **Alternatives considered**:
  - *Flutter (Dart)*: Phải học và duy trì thêm ngôn ngữ Dart riêng biệt, không tái sử dụng được mã TypeScript với `React` và `NestJS`.
  - *Web Responsive / PWA đơn thuần*: Bị loại theo `D-025` (người dùng yêu cầu ứng dụng điện thoại riêng biệt cho Android và iOS).

---

## 2. Cơ chế Bảo mật Dữ liệu Nội bộ Gian hàng & Sản phẩm Ẩn (`BR-CAT-02`, `D-035`)

- **Decision**: Thực thi ranh giới dữ liệu ở **2 tầng độc lập**:
  1. **Tầng Database Query / DTO Serialization (`NestJS`)**: Endpoint công khai `/api/v1/catalog/*` chỉ truy vấn sản phẩm `status = ACTIVE` thuộc shop `status = ACTIVE`, chỉ chọn các trường công khai (`_id`, `skuCode`, `attributes`, `sellingPrice`, `stock`) qua `PublicSkuDto` và tuyệt đối không lộ `passwordHash`, `ownerId`, `version`. Chỉ endpoint `/api/v1/seller/*` (có Guard khóa `shop.ownerId === currentUser.id`) mới trả về dữ liệu quản trị nội bộ và sản phẩm `INACTIVE` của chính shop đó.
  2. **Tầng AI Tool Schema & Guardrails (`FastAPI` Harness)**: Tool tra cứu sản phẩm cấp cho phiên chat của `Buyer` chỉ đọc Catalog công khai (`ACTIVE`), kết hợp `guardrails.py` chặn mọi truy vấn dò doanh thu nội bộ, danh sách khách hàng hoặc tài khoản quản trị (`SECRET_FIELD_ACCESS_BLOCKED`).
- **Rationale**: Nếu đưa dữ liệu quản trị nội bộ vào context của LLM rồi chỉ dặn trong System Prompt *"đừng nói cho khách"*, kẻ tấn công có thể dùng Prompt Injection để ép LLM tiết lộ. Việc cắt bỏ ngay từ tầng Query/Tool đảm bảo an toàn tuyệt đối.
- **Alternatives considered**: Chỉ lọc bằng System Prompt (bị loại vì không an toàn trước Prompt Injection).

---

## 3. Kiến trúc 7 Lớp của AI Harness (`D-027`, `D-028`, `D-029`)

- **Decision**: Tổ chức pipeline xử lý hội thoại trong `apps/ai-service/src/harness/` theo 7 mô-đun tuần tự:
  1. **`guardrails_in.py` (Guardrails Input)**: Kiểm tra mẫu câu gài lệnh (Prompt Injection) và chặn ngay các yêu cầu thao tác tiền bạc/hoàn tiền/sửa giá (`BR-AH-03`).
  2. **`rbac_context.py` (Phân quyền & Khóa ngữ cảnh)**: Xác thực vai trò (`Buyer` vs `Seller`) và phạm vi mở chat (`scope = SHOP` kèm `shopId` hoặc `scope = PLATFORM` theo `BR-AH-01`).
  3. **`orchestrator.py` (Điều phối)**: Phân loại ý định (Intent):
     - Nếu cần phân tích câu đánh giá → gọi trực tiếp `model_absa` nội bộ (`D-024`).
     - Nếu hỏi thông tin sản phẩm/tồn kho/khuyến mãi có cấu trúc → gọi Tool/RAG tương ứng.
     - Chỉ gọi LLM sinh câu trả lời tự nhiên trên dữ liệu đã truy xuất.
  4. **`cache.py` (Prompt Caching)**: Lưu đệm System Prompt và thông tin chính sách tĩnh của từng `shopId` trên Redis/Memory.
  5. **`prompt_builder.py` (System Prompt)**: Lắp ghép System Prompt khóa cứng phạm vi: nếu `scope == SHOP` thì cấm gợi ý sang shop khác.
  6. **`tools_rag.py` (RAG & Tool/MCP)**: Tra cứu đúng sản phẩm đang `active` và văn bản `policyAndPromotions` thật của shop (`BR-AH-02` — chống bịa sale "1.000đ").
  7. **`guardrails_out.py` (Guardrails Output & Human-in-the-loop)**: Quét đầu ra lần cuối để đảm bảo không chứa từ khóa nhạy cảm hoặc cam kết hoàn tiền trái phép; nếu là tác vụ gợi ý trả lời review của Seller thì gắn trạng thái `DRAFT` (`BR-AH-05`).
- **Rationale**: Tách thành 7 mô-đun rõ ràng giúp dễ dàng viết bài kiểm thử tự động (`pytest`) chứng minh từng lớp trước Hội đồng bảo vệ.
- **Alternatives considered**: Viết một hàm gọi LLM nguyên khối (bị loại vì không chứng minh được kiến trúc Harness 7 lớp).
