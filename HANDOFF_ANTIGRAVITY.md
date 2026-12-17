# Bàn giao DACN2 sang phiên AI mới

Ngày 15/11/2026. Đọc tệp này trước khi tiếp tục. Không coi các tài liệu cũ hoặc mã demo là trạng thái đã nghiệm thu của sản phẩm mới.

## Mục tiêu và vai trò

Người dùng muốn AI hỗ trợ vai trò **Scrum Master** cho đồ án DACN2, đi đúng nhịp Scrum, không thúc ép sprint, không tự gán việc hoặc ghi Done. Người dùng chưa làm PO/BA trước đây; giải thích ngắn, dễ hiểu. Khi cần hỏi, tối đa **3 câu mỗi lượt**. Nhóm sẽ tự ước lượng và chia task tại **Sprint Planning**.

**Sản phẩm mới:** sàn thương mại điện tử nhiều shop cho thời trang và mỹ phẩm, gồm **website và ứng dụng điện thoại**. Mỗi shop có gian hàng, sản phẩm, đơn và dashboard riêng; không có chức năng thu phí mở shop. Người mua tìm hàng, giỏ nhiều shop, đặt hàng, COD demo hoặc thanh toán sandbox, theo dõi và đánh giá. Phân tích đánh giá theo khía cạnh là điểm khác biệt, không phải toàn bộ sàn. Skincare thuộc MVP; AR là mở rộng.

**D-023/024:** code/web hiện tại chỉ là nguyên mẫu đưa sản phẩm và bình luận lên để thử model. Xây **sàn mới từ đầu**. Giữ nguyên code cũ; **tái sử dụng model AI hiện tại** vào sàn mới sau khi kiểm tra artefact/API/chất lượng. Không tính demo cũ là chức năng sàn mới đã hoàn thành.

**D-025 & D-026:** người dùng chốt làm **Website** (Người mua + Chủ shop + Admin) và **App điện thoại đa nền tảng Android & iOS** (chỉ làm luồng Người mua: tìm hàng, giỏ hàng, đặt đơn, theo dõi đơn, đánh giá). Đề cương repo chưa nêu app rõ, cần đối chiếu phạm vi với GVHD trước khi cam kết sprint.

**D-027, D-028 & D-035:** đã chốt chính thức **Product Goal 3 trụ cột** cho sàn mới. Định hướng **Chatbot/AI Agent của sàn theo kiến trúc AI Harness 7 lớp** (*System Prompt, RAG, Tool/MCP nối kho/đơn/review, Phân quyền cứng theo vai trò & shop, Guardrails, Prompt Caching, Orchestrator*) phục vụ cả Khách mua hàng lẫn Chủ shop, kèm bộ kịch bản test "AI gây chuyện". Không làm chức năng hoàn tiền qua chatbot (Guardrails chặn/từ chối thẳng yêu cầu hoàn tiền qua chat; phần người duyệt giữ ở chủ shop duyệt nháp trả lời đánh giá). Trong `PB-02`, shop có mục Chính sách/Khuyến mãi đang áp dụng và ranh giới bảo mật dữ liệu nội bộ (`BR-CAT-02`, `D-035`) để phục vụ kiểm chứng phân quyền & RAG của Harness.

**D-029 & D-030:** (1) Chatbot của sàn hoạt động theo ngữ cảnh trang đang mở (trong trang Shop A chỉ tư vấn hàng Shop A, không khuyên sang Shop B; ở trang chủ sàn được tìm hàng toàn sàn, không chỉ ra ngoài sàn); (2) Chốt 3 nhóm hạng mục đầu tiên cho Sprint 1: Auth + Shop/SKU & chính sách (`PB-02`), Catalog trên cả Web & App Android/iOS, và Kiểm kê Model AI hiện tại + khung AI Harness 7 lớp; (3) Nhóm có 3 thành viên đều là Full-stack, quỹ thời gian 3–4h/ngày/người, độ dài mỗi Sprint là **1 tuần (7 ngày)**, bộ công nghệ `React + NestJS + FastAPI + MongoDB Atlas` (`D-034`) + App Android/iOS dùng chung API.

**D-031, D-032 & D-033:** người dùng đã chốt ước lượng, Sprint Goal và **phân công Sprint 1 (16/11–22/11/2026)** cho 3 thành viên Full-stack trên cả tài liệu [SPRINT_01_NEW_MARKETPLACE.md](docs/scrum/SPRINT_01_NEW_MARKETPLACE.md) lẫn bảng Linear (`DAC-1`..`DAC-10`):
- **Tâm (`TV1` — `tampt.23it@vku.udn.vn`):** Phụ trách `US-01` (`DAC-1`..`DAC-4`) | Review chéo cho Nghĩa.
- **Nguyên (`TV2` — `nguyennt2.23itb@vku.udn.vn`):** Phụ trách `US-02` (`DAC-5`..`DAC-7`) | Review chéo cho Tâm.
- **Trần Trung Nghĩa (`TV3` — `nghiatt.23itb@vku.udn.vn`):** Phụ trách `US-03` (`DAC-8`..`DAC-10`) | Review chéo cho Nguyên.
**D-034:** người dùng chốt dùng **MongoDB (`@nestjs/mongoose` + `mongoose`)** cho sàn mới (thay cho PostgreSQL), hỗ trợ nối chung **MongoDB Atlas Cloud** qua `MONGODB_URI` cho cả 3 máy (Tâm, Nguyên, Nghĩa) hoặc chạy `mongo:7` qua `docker-compose.yml`. Nhánh `feat/dac-5-public-catalog` của Nguyên (`TV2`) đã có code cho `DAC-5, 6, 7` và đang chờ nối MongoDB / kiểm thử thực tế trước khi chốt `Done`.

## Vị trí Scrum hiện tại

Đã hoàn tất **Bước 3: Sprint Planning** và thiết kế kỹ thuật bằng **Spec Kit**. Hiện đang ở **đầu Bước 4: Thực thi Sprint 1 (Sprint Execution / Implementation & Daily Scrum)**. Nhóm có thể bắt đầu triển khai code theo `specs/001-sprint1-catalog-ai-harness/tasks.md` (dùng `speckit-implement` hoặc làm từ Phase 1 & Phase 2 `T001`–`T008`).

## Quyết định nghiệp vụ đã có để tham khảo

- Giỏ chung, một lần đặt tạo đơn riêng từng shop; shop hết hàng không chặn đơn của shop khác.
- COD chỉ demo, cổng thanh toán sandbox, không thu tiền thật. Sandbox thất bại giữ đơn chờ thanh toán để retry; đơn trả trước chỉ được shop xử lý sau thanh toán thành công.
- Phí vận chuyển demo theo mô hình tính riêng từng shop rồi cộng, nhưng **bảng giá cụ thể được hoãn**.
- Buyer chỉ hủy trước khi shop xác nhận; shop tự chuyển đơn mình sang Đang giao; buyer bấm Đã nhận hoặc hệ thống tự hoàn tất sau 3 ngày Đang giao.
- Đơn hoàn tất từ buyer hoặc tự động đều cho buyer đánh giá. Mỗi dòng đơn một review, được sửa một lần; trả hàng sau hoàn tất vẫn giữ quyền đánh giá. Luồng hoàn tiền chi tiết ngoài phạm vi đề cương hiện tại.
- Nhà cung cấp chatbot chưa được chốt.

## Nguồn đọc theo thứ tự

1. `docs/scrum/NEW_MARKETPLACE_START_2026-11-15.md` — bước hiện tại cho sàn mới.
2. `docs/scrum/AI_SCRUM_MASTER.md` — cách AI hỗ trợ Scrum.
3. `_bmad-output/brief-dacn2-marketplace/brief-dacn2-marketplace.md` — Product Brief.
4. `docs/product/DECISIONS.md` — D-023…D-025 là quyết định bối cảnh mới nhất; quyết định cũ giữ để truy vết.
5. `docs/product/PRODUCT_BACKLOG.md` — một Product Backlog chính; các cột hiện trạng từ nguyên mẫu **không** phải tiến độ sàn mới.
6. `DE_CUONG_CHI_TIET_DACN2.md` — đề cương người dùng nói đã duyệt; tệp repo chưa chắc là đúng bản GVHD duyệt.
7. `docs/product/START_FROM_ZERO_2026-11-10.md` — quy trình phối hợp **4 bộ Kit** trong repo: toàn bộ 31 skill chọn lọc của **PO/BA (`dacn2-po`, `dacn2-ba`)**, **PM Skills**, **BA-Kit**, **BMad**, và **Spec Kit** đã được đồng bộ vào `.agents/skills/` để Antigravity tự động nhận diện.
8. `docs/product/ORDER_TO_REVIEW_BA.md` và `docs/product/AI_HARNESS_AND_CATALOG_BA.md` — đặc tả BA theo chuẩn BA-Kit (`ba-business-rules` + `ba-writing`).

Các tệp `docs/product/PB-02_REFINEMENT_2026-11-15.md`, `PB-03_REFINEMENT_2026-11-15.md`, `PB-04_REFINEMENT_2026-11-15.md` được viết **trước D-023**; chỉ dùng story/AC làm gợi ý, không suy demo cũ là Increment của sàn mới.

## Cách tiếp tục

Trước tiên xác nhận người dùng muốn app Android trước hay cả Android/iPhone, hoặc nếu người dùng muốn hoãn thì ghi mở và tiếp tục các việc độc lập. Sau đó rà Product Goal với đề cương và nhu cầu mới; cập nhật backlog cho sản phẩm mới, phân biệt website/app và phần API dùng chung. Không dựng code/sprint mới chỉ vì có nguyên mẫu. Khi nhóm cung cấp năng lực và chọn story ở Sprint Planning mới hỗ trợ chia việc.
