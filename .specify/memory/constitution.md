# DACN2 Marketplace & AI Harness Constitution

## Core Principles

### I. Multi-Shop & Multi-Channel Isolation (NON-NEGOTIABLE)
Mỗi gian hàng (`Shop`) quản lý độc lập sản phẩm, biến thể (`SKU`), đơn hàng và dữ liệu quản trị nội bộ (doanh thu, danh sách khách hàng, sản phẩm ẩn `INACTIVE`, chính sách). Quyền sở hữu (`shopId`) luôn được xác thực từ phiên đăng nhập ở Backend (`NestJS`), không bao giờ tin tham số `shopId` do Client hoặc LLM gửi lên. Website (`React`) và ứng dụng điện thoại (`Android/iOS`) dùng chung API và quy tắc nghiệp vụ.

### II. Internal Data & Role Boundary Enforcement (`BR-CAT-02` & Cross-Shop Protection)
Dữ liệu quản trị nội bộ của shop (thống kê nội bộ, khách hàng, khóa phiên bản `version`, sản phẩm đang ẩn `INACTIVE`) chỉ trả về cho chính Chủ shop sở hữu (`Seller`). Mọi API công khai cho Người mua (`Buyer`), Chủ shop khác và các công cụ (Tool) của AI phục vụ người mua chỉ đọc sản phẩm `ACTIVE` thuộc shop `ACTIVE` và tuyệt đối không được chứa dữ liệu quản trị nội bộ (`D-035`).

### III. AI Harness 7-Layer Safety & Grounding
Mọi tương tác Chatbot/AI Agent trên sàn phải đi qua bộ khung **AI Harness 7 lớp**:
1. **System Prompt**: Định danh vai trò và khóa ngữ cảnh theo vị trí mở chat (trang Shop A chỉ tư vấn hàng Shop A; Trang chủ sàn tìm hàng toàn sàn, không chỉ ra ngoài sàn).
2. **RAG**: Chỉ trả lời chính sách/khuyến mãi có căn cứ, chống bịa đặt (như sale ảo "1.000đ").
3. **Tool/MCP**: Kết nối đọc dữ liệu thật (kho, sản phẩm, đánh giá).
4. **Phân quyền (RBAC)**: Tách biệt quyền đọc của Buyer và Seller.
5. **Guardrails & Human-in-the-loop**: Chặn Prompt Injection và từ chối yêu cầu hoàn tiền/sửa giá qua chat; phản hồi đánh giá do AI soạn bắt buộc ở trạng thái nháp (`DRAFT`) chờ Chủ shop duyệt.
6. **Prompt Caching**: Lưu đệm ngữ cảnh tĩnh.
7. **Orchestrator**: Điều phối tác vụ phân tích khía cạnh/cảm xúc (ABSA) và lọc spam về dịch vụ Model AI nội bộ (`FastAPI` — tái sử dụng model hiện tại theo `D-024`), chỉ gọi LLM khi cần tổng hợp/tư vấn.

### IV. Transaction-Backed Reviews & Provenance
Chỉ người mua có đơn hàng hoàn tất (do người mua xác nhận hoặc tự động sau 3 ngày Đang giao) mới được đánh giá sản phẩm đã mua (tối đa 1 đánh giá/dòng đơn, sửa tối đa 1 lần). Đánh giá nhập từ CSV hoặc dữ liệu thử nghiệm phải gắn nhãn nguồn riêng, không trộn vào điểm sao giao dịch thật.

### V. Vertical Slice & Cross-Review Verification (Definition of Done)
Mỗi tính năng trong Sprint được phát triển theo lát cắt dọc (Database → Backend API → Web/Mobile UI hoặc AI Service), có kiểm thử phân quyền/kịch bản lỗi và bắt buộc được một thành viên khác trong nhóm kiểm tra chéo (peer review) trước khi ghi nhận hoàn thành.

## Technology Stack & Architecture Constraints

- **Web Frontend**: React (phục vụ Người mua, Chủ shop, Admin).
- **Mobile App**: Đa nền tảng Android & iOS (React Native / Expo, phục vụ Người mua).
- **Core Backend**: NestJS + MongoDB Atlas (`@nestjs/mongoose`, `D-034`) (xác thực, gian hàng, catalog, đơn hàng, review, phân quyền).
- **AI Service**: FastAPI (tái sử dụng Model AI ABSA/Spam hiện tại + bộ điều phối AI Harness).

## Development Workflow & Quality Gates

- Không coi mã nguồn nguyên mẫu cũ là chức năng sàn mới đã nghiệm thu (`D-023`).
- Mọi thay đổi phạm vi so với đề cương được ghi nhận trong `docs/product/DECISIONS.md`.
- Mỗi User Story phải đạt đầy đủ tiêu chí nghiệm thu Gherkin và vượt qua bộ kịch bản kiểm thử bảo mật/phân quyền tương ứng.

## Governance

Hiến pháp này áp dụng cho toàn bộ quá trình xây dựng sàn mới DACN2. Mọi tài liệu đặc tả (`spec.md`), kế hoạch kỹ thuật (`plan.md`) và danh sách công việc (`tasks.md`) phải tuân thủ 5 nguyên tắc cốt lõi trên.

**Version**: 1.1.0 | **Ratified**: 2026-11-15 | **Last Amended**: 2026-11-18
