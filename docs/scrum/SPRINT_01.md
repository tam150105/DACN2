# Sprint 1 — Chốt nền tảng và phạm vi MVP

Thời gian dự kiến: 12–18/10/2026. Đây là sprint đầu tiên áp dụng Scrum từ hiện trạng; không ghi các công việc trước ngày bắt đầu thành lịch sử sprint. Ngày 18/10 là mốc review dự kiến, chưa phải lịch họp đã được các thành viên xác nhận. Năng lực/giờ làm của ba sinh viên chưa được cung cấp nên khối lượng dưới đây là dự thảo để nhóm chọn và phân công.

## Mục tiêu

Có hồ sơ yêu cầu và thiết kế nhất quán với sản phẩm hiện có, xác định được luồng MVP và quyền truy xuất dữ liệu trước khi làm chatbot. Không phải hoàn thành toàn bộ đăng nhập, đơn hàng và chatbot trong tuần này.

## Sprint backlog và bảng theo dõi

| ID | Công việc | Tiêu chí nghiệm thu | Phụ trách | Trạng thái |
|---|---|---|---|---|
| S1-01 | Khảo sát nhu cầu người mua/người bán nhỏ | Có ghi nhận phản hồi thực tế, nhu cầu ưu tiên và liên kết bằng chứng được phép lưu; không tự tạo kết quả khảo sát | [ĐIỀN: sinh viên] | Cần làm — cần nhóm tiếp cận người dùng |
| S1-02 | Chốt MVP và ưu tiên backlog | Xác định chức năng bắt buộc, bổ trợ, chưa làm; xác nhận với nhóm và GVHD nếu cần | [ĐIỀN: đầu mối sản phẩm] | Chờ kiểm tra — có bản dự thảo MVP.md |
| S1-03 | Đặc tả yêu cầu và use case | Có ba vai trò, luồng chính/ngoại lệ và tiêu chí nghiệm thu cho mua hàng, review, AI và chatbot | [ĐIỀN: sinh viên] | Chờ kiểm tra — có USE_CASES.md, chưa nghiệm thu |
| S1-04 | Rà thiết kế MongoDB | Đối chiếu 8 collection hiện có, quan hệ, index, snapshot đơn hàng, quyền sở hữu shop và revision review; ghi rõ phần nghiệp vụ chưa cài | [ĐIỀN: sinh viên] | Chờ kiểm tra — có MONGODB_API_AUDIT.md, chưa triển khai các gap |
| S1-05 | Đặc tả API và wireframe | Có hợp đồng API dự kiến, lỗi, quyền truy cập; wireframe người mua/chủ shop/chatbot, gắn với use case | [ĐIỀN: sinh viên] | Chờ review — có WIREFRAMES.md, AUTH.md và hợp đồng API; chưa OpenAPI machine-readable toàn bộ |
| S1-06 | Sửa tổng hợp review trái chiều | Size/form 4 khen/4 chê vẫn có trong điểm cần lưu ý; không che chê khi khen nhiều hơn; có kiểm thử | Codex hỗ trợ; [ĐIỀN: người nghiệm thu] | Chờ kiểm tra — mã và kiểm thử đã bổ sung |
| S1-07 | Công cụ tìm catalog cho chatbot | Lọc ngân sách trên cùng SKU, shop/SKU active; kiểm tra đối số và giới hạn kết quả | Codex hỗ trợ; [ĐIỀN: người nghiệm thu] | Chờ review — unit và HTTP/MongoDB demo đạt; shop suspended chưa có fixture tích hợp |
| S1-08 | Công cụ tra giá/tồn SKU | Dữ liệu thực và thời điểm; nhiều SKU yêu cầu chọn; 400/404 hợp lệ | Codex hỗ trợ; [ĐIỀN: người nghiệm thu] | Chờ review — unit và HTTP/MongoDB demo đạt |
| S1-09 | Hợp đồng tool OpenAI | Allowlist, luồng gọi, quyền và các tình huống nghiệm thu | Codex hỗ trợ; [ĐIỀN: người nghiệm thu] | Chờ kiểm tra — có CHATBOT_DESIGN.md; chưa tích hợp API |

Năm task đầu tương ứng nhóm khảo sát/thiết kế của backlog tổng 50 task. S1-06 là lỗi bổ sung phát hiện trong lúc rà sản phẩm, không tính thành phần đã hoàn thành của năm task nền tảng. Task lớn phải tách tiếp trước khi nhận làm; chưa gán story point hay tốc độ nhóm khi chưa có dữ liệu.

## Hiện trạng đầu sprint

- Có BamiBERT đã train, model card và kết quả test công khai; cần baseline và test thực tế gán nhãn riêng.
- Có 8 schema MongoDB, API đọc catalog/review, dashboard demo, giao diện sản phẩm và tổng hợp AI.
- Có 41 review demo đã được phân tích trong phiên chạy trước; không coi chúng là test chuẩn đánh giá model.
- Chưa có API xác thực, checkout, ghi/sửa review hay chatbot thật. Trạng thái dịch vụ đang chạy phải kiểm tra riêng, không suy ra từ mã nguồn.

## Quy trình làm việc

Trước nhận task: có mô tả, tiêu chí nghiệm thu, đầu vào và một sinh viên phụ trách. Trong ngày nhóm cập nhật việc giúp đạt mục tiêu, vướng mắc và bước tiếp theo. Không tự điền nhật ký cho thành viên hoặc coi im lặng là đã hoàn thành.

Hoàn thành: đáp ứng tiêu chí nghiệm thu, được một thành viên khác kiểm tra, có bằng chứng phù hợp và cập nhật tài liệu. Task tài liệu cần được nhóm rà; task code cần kiểm thử liên quan và build. Không đóng task khảo sát khi chỉ có mẫu câu hỏi. Codex hỗ trợ quy trình và thực thi được giao, không thay nhóm xác nhận khảo sát/đóng góp.

Review dự kiến: trình bày nhu cầu thu được, phạm vi MVP, use case, thiết kế MongoDB, API/wireframe và sửa lỗi ABSA. Retrospective: ghi điều làm tốt, vướng mắc và một thay đổi cho sprint sau; chỉ ghi khi thực sự diễn ra.

## Nhật ký thực tế

12/10/2026: kiểm tra bản xác thực: `pnpm test` đạt 24/24; `pnpm test:integration` đạt 11/11 tính cả subtest (6 catalog, 1 suite auth với 4 subtest). Có kiểm tra hết hạn trước TTL cleanup, user disabled, shop suspended và truy cập chéo shop. Frontend `pnpm build` đạt; mở account.html, kiểm tra chuyển form và sửa bố cục màn hình hẹp, lưu artifacts/ui/account-login.png. Chưa submit tài khoản người dùng qua trình duyệt; test auth dùng DB riêng tự dọn. Chạy db:init thành công với 9 collection, giữ nguyên dữ liệu demo. Nhóm còn review/khảo sát thực tế và chưa nghiệm thu toàn sprint.

12/10/2026: bổ sung wireframe người mua, tài khoản, seller và chatbot. Chuẩn bị sớm nền Sprint 2 theo yêu cầu tiếp tục: đăng ký/login/logout/me, phiên MongoDB thứ 9 (sessions), mở shop, dashboard đọc theo ownership, trang account.html. Chưa coi Sprint 1/2 hoàn thành; catalog CRUD, checkout, admin và vòng gọi OpenAI vẫn chưa triển khai. Chi tiết quyền/API và giới hạn trong ../AUTH.md.

12/10/2026: Docker MongoDB healthy, ping=1, database dacn2_demo có 2 sản phẩm và 41 review. Khởi động backend NestJS ở 127.0.0.1:3000. Chạy `pnpm test:integration`: 6/6 test HTTP đạt, gồm ping MongoDB; SKU nhiều lựa chọn; giá/tồn đối chiếu product detail; aggregation lọc ngành/ngân sách/tồn trên cùng SKU; tìm literal; đối số sai/400 và không tồn tại/404. Test chỉ đọc, không thay dữ liệu. Chưa tạo fixture shop suspended/SKU inactive trong MongoDB thật; các điều kiện này hiện được kiểm tra bằng unit test/cấu trúc pipeline. Chưa nối OpenAI.

12/10/2026: chọn OpenAI theo trả lời của người dùng; lập SPRINT_PLAN.md gồm 7 sprint tuần. Thêm CatalogToolsService, hai endpoint search/availability và schema/dispatcher function calling allowlist. `pnpm test` trong backend build đạt, 19/19 kiểm thử đạt (5 kiểm thử mới cho công cụ/dispatcher; model MongoDB được mock). Docker compose ps báo không có pipe dockerDesktopLinuxEngine, nên chưa kiểm thử truy vấn aggregation/HTTP với MongoDB thật trong lượt này. Chưa gọi OpenAI, chưa thêm API key; S1-07/08 tiếp tục Đang làm để chờ kiểm thử tích hợp và nghiệm thu.

12/10/2026: tạo hồ sơ sprint và dự thảo phạm vi. Bổ sung logic nhận diện phản hồi trái chiều cùng kiểm thử. `node --test test/ai-takeaways.test.mjs` trong frontend đạt 3/3, bao gồm trường hợp 4 khen/4 chê và trường hợp tích cực nhiều hơn nhưng vẫn có tiêu cực. Task S1-06 chờ nghiệm thu giao diện; không coi sprint đã hoàn tất.

12/10/2026: đọc tài liệu chính thức Shopee/Shopify và MongoDB, đối chiếu mã nguồn để viết 20 use case cùng báo cáo rà 8 collection/API. S1-03/04 chuyển Chờ kiểm tra; S1-05 còn OpenAPI/wireframe. Đây là khảo sát tài liệu công khai, không đóng S1-01 khảo sát người dùng thật. Không sửa schema, dữ liệu, cấu hình Docker hay mở endpoint ghi trong lần rà này.
