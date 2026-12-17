# Thiết kế MongoDB cho DACN2

Đây là thiết kế của dự án, không phải schema nội bộ Shopee. Phạm vi: ba vai trò,
shop nhỏ, thời trang và làm đẹp (AI làm đẹp hiện chỉ được huấn luyện trên son môi).

## Collection và quan hệ

Cập nhật 12/10/2026: có 9 collection, bổ sung `sessions` cho xác thực; xem [thiết kế phiên và quyền](AUTH.md). Các collection chatbot/bộ sưu tập/import vẫn là kế hoạch.

| Collection | Khóa/quan hệ | Dữ liệu nhúng |
|---|---|---|
| users | email duy nhất | roles, tối đa 10 địa chỉ |
| shops | ownerId → users; một shop/chủ trong MVP; slug duy nhất | thông tin shop |
| categories | parentId → categories, slug duy nhất | ngành |
| products | shopId → shops; categoryId → categories | thuộc tính, ảnh, tối đa 3 nhóm phân loại, 200 SKU |
| carts | userId → users duy nhất | tối đa 100 dòng productId + variantId + quantity |
| orders | buyerId → users; shopId → shops; orderNumber duy nhất | bản chụp dòng hàng, địa chỉ, thanh toán giả lập, lịch sử trạng thái |
| reviews | buyerId/productId/shopId/orderId; orderItemId và variantId là ID document con | nội dung, ảnh, phản hồi đã duyệt, provenance, revision |
| reviewAnalyses | reviewId → reviews | kết quả ABSA, spam tùy chọn, modelVersion, trạng thái xử lý |

`_id` dùng ObjectId. Không dùng email/tên hiển thị làm khóa liên kết. Giá VND và số lượng
là số nguyên an toàn, không âm. Không lưu giá sau voucher làm giá gốc. MVP chưa có voucher.
Không dùng TTL cho giỏ hàng/người dùng để tránh vô tình xóa dữ liệu nghiệp vụ.

## Sản phẩm và SKU

Một sản phẩm có danh sách `optionGroups`, mỗi nhóm có `key`, tên hiển thị và các lựa chọn.
Mỗi `variants[]` có `_id`, `sku`, `options`, `price`, `stock`, `active`, ảnh tùy chọn.
SKU duy nhất **trong sản phẩm**; định danh toàn hệ thống là `(productId, variantId)`.
Mỗi tổ hợp phân loại chỉ xuất hiện một lần. Không bắt buộc tạo đủ tích Descartes màu × size.
Sản phẩm không phân loại có đúng một SKU với `options={}`. Dùng `active=false` khi ngừng bán
SKU đã có đơn hàng, không tái sử dụng ID cũ.

Giỏ hàng không lưu giá đáng tin cậy: checkout phải đọc giá, trạng thái và tồn kho từ backend.
Các schema phải được ghi qua `document.validate()/save()` để chạy kiểm tra tổ hợp, tổng tiền.
Không cập nhật tùy ý bằng `updateOne/findOneAndUpdate`: update validators không thay thế được
document middleware. Cập nhật tồn kho nguyên tử là ngoại lệ cần service riêng kiểm soát.

## Đơn hàng và tồn kho — hợp đồng nghiệp vụ tiếp theo

- Một order thuộc một shop. Giỏ nhiều shop tách thành nhiều order.
- Backend xác minh chủ shop/sản phẩm/biến thể; lấy giá hiện tại và tạo snapshot tên, SKU,
  options, đơn giá, số lượng, lineTotal. Client không được tự gửi tổng tiền để lưu trực tiếp.
- Snapshot giữ nguyên dù catalog hoặc địa chỉ tài khoản thay đổi. Trạng thái/thanh toán
  được cập nhật bằng service, không sửa snapshot đơn đã chốt.
- Trừ tồn kho bằng conditional update trên **cùng phần tử SKU**: `$elemMatch` chứa `_id`,
  `active=true`, `stock >= quantity`, kết hợp `$inc`. Phải kiểm tra matchedCount.
- Nhiều SKU hoặc tạo order cùng lúc cần MongoDB transaction (replica set/Atlas), retry
  xung đột và idempotency key để tránh đơn/trừ kho lặp. Compose hiện là standalone,
  đủ cho catalog/seed; phải nâng sang replica set trước triển khai checkout transaction.
- Hủy đơn hoàn tồn kho đúng một lần bằng chuyển trạng thái có điều kiện trong transaction.
  Quy trình trạng thái: pending → confirmed → shipping → completed; hủy theo quy tắc cho phép.
- Rating summary là cache tổng hợp từ review `published`; không cho client tự sửa.

**Chưa có checkout API trong đợt này**. Các quy tắc trên không được bảo đảm chỉ bằng schema.

## Review, import và dữ liệu AI

Review trên sàn phải có order và dòng hàng. Khi tạo review, service cần kiểm tra:
người đăng là buyer của order; order completed; dòng hàng có đúng productId/variantId;
shopId/industry lấy từ dữ liệu đã xác minh. Unique `(orderId, orderItemId)` chặn đánh giá
lặp cả khi review bị ẩn. Không cho client tự nhận `provenance` hoặc xác nhận đã mua.

`provenance`: user (người dùng), imported (dữ liệu shop nạp), seed, synthetic.
Schema `reviews` hiện dành cho review có giao dịch, **không tạo order giả cho CSV độc lập**.
Import CSV chưa có giao dịch tiếp tục ở Review Lab; tương lai có API phân tích độc lập
và vùng lưu dữ liệu import riêng nếu cần. Tách kết quả thử nghiệm khỏi rating thật.

`revision` tăng khi sửa nội dung. Worker ghi kết quả kèm `reviewRevision`, `modelVersion`,
`taxonomyVersion`; dashboard chỉ dùng kết quả completed của revision hiện tại.
Unique index các trường này giúp ghi kết quả idempotent. Khi sửa review, không dùng lại
kết quả cũ; retry trên cùng document, không tạo bản trùng. Revision cũ được giữ để truy vết.
Danh sách analysis không nhúng vào review để tránh tăng document không giới hạn.

ABSA giữ nguyên 13 tên khía cạnh đang train. Fashion có 7 đầu ra; beauty có 7 (price chung).
Mỗi đầu ra gồm sentiment `not_mentioned/negative/neutral/positive` và probability [0,1].
Probability là điểm model chưa hiệu chỉnh, không cam kết độ tin cậy thực tế. `-100` là
mask nhãn huấn luyện, không phải nhãn dự đoán để lưu vào DB. Completed phải có đủ đầu ra.
`tokenCount=0` khi pending; sau inference cập nhật tokenCount và truncated thực tế.

Spam và priorityScore để trống cho đến khi có thuật toán thật. Gắn cờ nghi vấn không có
nghĩa xác nhận review giả. Gợi ý phản hồi AI chưa duyệt không ghi vào sellerReply công khai.
Không dùng phản hồi tự gán của model làm ground truth.

## Trạng thái triển khai

Đã có: 8 schema, validation, index, khởi tạo DB, seed minh bạch, API catalog chỉ đọc, health,
tests offline, worker ABSA nền gọi model thật, API tổng hợp AI và dashboard review demo.
Chưa có: xác thực/phân quyền, API ghi catalog, checkout transaction,
API review đủ điều kiện, Redis worker, dashboard người bán đã xác thực, chatbot.
Không mở API ghi dữ liệu nhạy cảm trước khi có xác thực/phân quyền.

Đã bổ sung API đọc review công khai của sản phẩm active (chỉ published) và dashboard demo
chỉ đọc seed/synthetic của shop cố định, có cờ ENABLE_DEMO_DASHBOARD và giới hạn database
dacn2_demo. Đây chưa phải dashboard đã xác thực chủ shop; chưa có API tạo/phản hồi review.
Summary hiển thị số review demo riêng, không cập nhật ratingSummary thật từ dữ liệu mồi.

Rà ngày 12/10/2026: xem [use case](scrum/USE_CASES.md) và [MongoDB/API audit](scrum/MONGODB_API_AUDIT.md).
Các API ghi, transaction và công cụ chatbot trong báo cáo là hợp đồng dự thảo, chưa triển khai.
