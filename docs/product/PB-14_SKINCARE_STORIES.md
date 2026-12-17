# PB-14 — User stories skincare trên cửa hàng

Ngày soạn: 15/11/2026. Trạng thái: **dự thảo BA, chưa nhận sprint/ nghiệm thu**. Nguồn: [D-008](DECISIONS.md), [MVP Scrum](../scrum/MVP.md), [8 khía cạnh skincare-v1](../SKINCARE_ANNOTATION_GUIDE.md), [quy tắc PB-14](PB-14_SKINCARE_RULES.md). Truy vết UC-10/12/13, PB-05/06/14; DoD theo [SPRINT_PLAN](../scrum/SPRINT_PLAN.md). Mỗi story cần owner, reviewer và ước lượng từ nhóm trước planning.

## US-SK-01 — Người mua xem tổng hợp skincare trên trang sản phẩm

Là khách/người mua, tôi muốn xem số review đã phân tích và cảm xúc theo tám khía cạnh skincare trên trang sản phẩm, để biết người dùng phản ánh điều gì trước khi chọn hàng. Luồng: mở sản phẩm skincare active → đọc review và tổng hợp → đối chiếu số liệu với review gốc. Phụ thuộc: định danh skincare; analysis 17 đầu đã được đánh giá; SK-BR-01…04, 07.

**AC1 — Có kết quả:** Given sản phẩm skincare active có review published và analysis hợp lệ cùng revision/model/taxonomy, When mở trang sản phẩm, Then thấy `analyzed/total`, thời điểm/model và các khía cạnh có đề cập trong đúng 8 mã skincare-v1, mỗi khía cạnh có số positive/neutral/negative cộng bằng số lượt đề cập.

**AC2 — Phản hồi trái chiều:** Given một khía cạnh có cả positive và negative, When xem tổng hợp, Then cả hai số được giữ và điểm cần lưu ý vẫn hiển thị, kể cả positive nhiều hơn negative.

**AC3 — Không có bằng chứng:** Given chưa có review hoặc chưa có analysis hợp lệ, When mở trang sản phẩm, Then thấy `0/0` hoặc coverage thực và trạng thái chờ/lỗi tương ứng; không thấy kết luận “không có phản hồi tiêu cực” dựa trên `0` review đã phân tích.

**AC4 — Bản cũ và demo:** Given review đã sửa hoặc analysis thuộc model/taxonomy cũ, When tính tổng hợp, Then bản cũ không đóng góp; review demo được ghi số lượng/nhãn riêng và không được gọi là mua hàng thật.

**AC5 — Dịch vụ ngoại tuyến:** Given có cache hợp lệ nhưng FastAPI không sẵn sàng, When mở trang, Then thấy cache với nhãn đã lưu và độ phủ; nếu không có cache thì thấy trạng thái chưa có kết quả, không bịa dự đoán.

## US-SK-02 — Chủ shop xem tổng hợp skincare trên dashboard

Là chủ shop, tôi muốn xem tổng hợp tám khía cạnh cho sản phẩm skincare của shop mình, để nhận diện vấn đề cần kiểm tra và mở review liên quan. Luồng: đăng nhập → chọn sản phẩm skincare thuộc shop → xem coverage/khía cạnh → mở review làm căn cứ. Phụ thuộc: auth/ownership; nguồn tổng hợp nhất quán với US-SK-01; SK-BR-01…06.

**AC1 — Sản phẩm thuộc shop:** Given chủ shop đăng nhập và chọn sản phẩm skincare của mình có analysis hợp lệ, When mở dashboard, Then thấy tên sản phẩm, `analyzed/total`, tám nhãn theo skincare-v1 (chỉ hiện khía cạnh có đề cập) và số positive/neutral/negative cùng model/taxonomy được dùng.

**AC2 — Truy vết review:** Given một khía cạnh có lượt negative, When chủ shop chọn khía cạnh đó, Then thấy các review published thuộc sản phẩm/shop góp vào số đếm, nội dung gốc và trạng thái demo; review của shop khác không xuất hiện. Cách dẫn từ tổng hợp tới review là yêu cầu dự thảo cần nhóm xác nhận ở Q3.

**AC3 — Trạng thái thiếu:** Given review skincare chưa phân tích, lỗi hoặc model offline, When mở dashboard, Then thấy coverage và trạng thái tương ứng; không trình bày `0` negative như kết luận sản phẩm an toàn hoặc không có phàn nàn.

**AC4 — Quyền:** Given người chưa đăng nhập hoặc tài khoản không sở hữu shop/sản phẩm, When gọi API dashboard bằng productId hay shopId bất kỳ, Then backend từ chối/không trả dữ liệu riêng; không chỉ ẩn UI.

**AC5 — Bộ lọc:** Given chủ shop đổi sản phẩm hoặc bộ lọc review, When dashboard tải lại, Then nhãn sản phẩm và tổng hợp thể hiện rõ phạm vi dữ liệu đang tính; bộ lọc sao của danh sách không âm thầm thay denominator của tổng hợp. Bộ lọc thời gian/cả shop chờ chốt.

## US-SK-03 — Hệ thống gắn đúng phiên bản phân tích skincare

Là người xem tổng hợp, tôi muốn cả trang sản phẩm và dashboard dùng cùng kết quả skincare hợp lệ, để không thấy hai bộ số mâu thuẫn. Luồng: review published → worker phân tích → lưu version/revision/taxonomy → hai bề mặt đọc cùng phép tổng hợp. Phụ thuộc PB-06, checkpoint đã train/đánh giá; SK-BR-01…04, 06.

**AC1 — Đúng taxonomy:** Given model skincare đã được chọn để phục vụ và có 17 đầu với tám đầu áp dụng cho skincare, When worker lưu analysis, Then bản ghi giữ model ID, revision và taxonomy version mới; không gắn `absa-13-v1` cho đầu skincare mới.

**AC2 — Revision:** Given review đổi nội dung sau analysis, When hai trang tải lại, Then analysis của revision trước không được đếm và review hiện pending tới khi revision mới hoàn tất.

**AC3 — Nhất quán:** Given cùng sản phẩm, cùng tập review và cùng model/taxonomy, When so số liệu trang sản phẩm với dashboard, Then coverage và từng số đếm của tám khía cạnh bằng nhau; không chọn analysis “mới nhất” khác version ở một bề mặt.

**AC4 — Không có model hợp lệ:** Given chỉ có checkpoint 17 đầu khởi tạo hoặc model không công bố tám đầu skincare, When chạy luồng, Then không đánh dấu analysis skincare completed/đạt nghiệm thu; UI báo chưa có kết quả hợp lệ.

## Quyền và dữ liệu

| Dữ liệu/hành động | Khách/người mua | Chủ shop sở hữu | Shop khác/admin |
|---|---|---|---|
| Tổng hợp/review published trên trang sản phẩm active | Đọc công khai, demo có nhãn | Đọc | Đọc theo quy tắc công khai |
| Dashboard và review riêng của shop | Không | Đọc qua phiên và ownership | Shop khác bị chặn; quyền admin cần đặc tả riêng |
| Tạo/sửa analysis, taxonomy/model | Không | Không qua giao diện | Worker/quy trình triển khai được kiểm soát; admin chưa có quyền mặc định |

## Đối chiếu hiện thực ngày 15/11/2026 (đọc tĩnh, chưa chạy test)

| Phần | Đã thấy trong mã | Còn thiếu để đạt AC |
|---|---|---|
| Trang sản phẩm | `ProductReviews` gắn `ProductAi`; `/api/catalog/products/:id/ai-summary` trả coverage, pending/failed, demoCount và số đếm; UI có điểm khen/chê, offline/cache | `product-ai.jsx` thiếu nhãn 4 khía cạnh mới; backend cố định `absa-13-v1`; chưa có model skincare đã train/đánh giá. Cần sửa thông báo “chưa ghi nhận tiêu cực” khi `analyzed=0` |
| Dashboard | `/api/seller/reviews` kiểm ownership; UI có danh sách review, rating và trạng thái analysis | Chưa có tổng hợp 8 khía cạnh/coverage theo sản phẩm, chưa có drill-down theo khía cạnh, chưa bảo đảm cùng model/taxonomy với trang sản phẩm |
| Dịch vụ AI | Worker gọi FastAPI và lưu revision/model; checkpoint 17 đầu đã khởi tạo | `review_lab/api.py` công bố 13 nhãn; worker/summary cố định taxonomy 13 đầu; checkpoint 17 đầu khởi tạo chưa train, không đủ bằng chứng phục vụ skincare |

Nguồn mã: [ProductAi UI](../../frontend/src/store/product-ai.jsx), [review UI](../../frontend/src/store/reviews.jsx), [seller UI](../../frontend/src/store/seller.jsx), [service](../../backend/src/analytics/product-ai.service.ts), [review API](../../backend/src/review/review.controller.ts), [FastAPI](../../review_lab/api.py), [checkpoint](../BAMIBERT_SKINCARE_17_HEADS.md). “Đã thấy” chỉ xác nhận có mã, không xác nhận chạy/được nghiệm thu.

## DoD và câu hỏi còn mở

DoD: AC được kiểm thử ở API và UI với review published, demo, pending, failed, offline, sửa revision và truy cập chéo shop; build/test liên quan đạt; reviewer khác rà; bằng chứng model/dataset/taxonomy/version/metrics độc lập được lưu; cập nhật hướng dẫn và Scrum. Chưa có ngưỡng F1/latency được chốt nên không bịa ngưỡng. Đề xuất BA chuyển cho PO xếp lại PB-14 cùng PB-06, không tự đóng item.

Các câu hỏi chờ nhóm chốt: định danh sản phẩm skincare; phạm vi dashboard theo một sản phẩm hay toàn shop; drill-down review và bộ lọc thời gian có bắt buộc trong MVP; bộ gold/ngưỡng chất lượng ai duyệt. Xem [quy tắc](PB-14_SKINCARE_RULES.md). Bước rà tiếp: BA validation kiểm AC với fixture, BA consistency đối chiếu API/UI/taxonomy và test-gen lập ca kiểm thử theo năm dòng bảng quyết định.
