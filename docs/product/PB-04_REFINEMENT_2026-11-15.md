# PB-04 — Người mua đánh giá đơn đã hoàn tất

Ngày 15/11/2026. **Bản chuẩn bị refinement**, chưa được nhóm ước lượng hay chọn vào sprint. Truy vết: PB-04, UC-10/11, D-009/010/011/020 và `ORDER_TO_REVIEW_BA.md`.

## Mục tiêu người dùng

Người đã mua có thể đánh giá từng dòng sản phẩm sau khi đơn hoàn tất; chủ shop và người xem thấy đánh giá có nguồn gốc từ giao dịch. Dữ liệu này mới là đầu vào chính cho phân tích đánh giá của sàn.

## Hiện trạng đã đọc

- `backend/src/review/review.controller.ts` đang có GET đọc review công khai và review của chủ shop; chưa có POST/PATCH gửi hoặc sửa review trong controller này.
- `backend/src/review/review.schema.ts` có schema review; mã/schema không chứng minh luồng người mua viết đánh giá đã hoạt động.
- PB-03 chưa có demo tạo mã đơn/xem lại sau tải trang theo xác nhận người dùng 15/11. Vì vậy chưa có bằng chứng luồng **đơn hoàn tất → review mua hàng** đầu cuối.

## Story đề xuất để nhóm xem và ước lượng

**US-PB04-01.** Là người mua có đơn đã hoàn tất, tôi muốn đánh giá một dòng sản phẩm trong đơn để chia sẻ trải nghiệm mua thật.

**Nghiệm thu tối thiểu:**

1. **Given** đơn của tôi đã hoàn tất do tôi xác nhận hoặc tự hoàn tất sau 3 ngày Đang giao; **When** tôi đánh giá một dòng chưa có review; **Then** đúng một review được lưu, gắn với buyer/đơn/dòng/SKU/shop từ backend.
2. **Given** đơn chưa hoàn tất hoặc không thuộc tôi; **When** tôi gửi review; **Then** hệ thống từ chối và không tạo dữ liệu đánh giá.
3. **Given** tôi gửi hai yêu cầu tạo review cho cùng dòng; **When** chúng đến gần nhau; **Then** chỉ một review được tạo.
4. **Given** review đã lưu nhưng AI chưa phân tích; **When** tôi xem review; **Then** review vẫn hiển thị và trạng thái AI không bị trình bày như đã có kết quả.

Quyền sửa một lần, revision và tái phân tích nằm trong **story tiếp theo**, không gộp vào story đầu nếu nhóm thấy quá lớn. Bộ quy tắc đầy đủ ở `ORDER_TO_REVIEW_BA.md`.

## Điều kiện trước Sprint Planning

Nhóm xác nhận có mã/nhánh/demo gửi review ngoài workspace không; ước lượng story trên; xác định PB-03 cần đạt lát cắt nào để tạo đơn hoàn tất làm dữ liệu thử. Có thể chuẩn bị API/kiểm thử quyền trước, nhưng không nghiệm thu luồng mua–đánh giá khi chưa có đơn thật.
