# PB-03 — Người mua đặt và theo dõi đơn

Ngày 15/11/2026. **Bản chuẩn bị refinement**, chưa được nhóm ước lượng hay chọn vào sprint. Truy vết: PB-03, UC-04/05/06/09, D-013…D-022 và `ORDER_TO_REVIEW_BA.md`.

## Mục tiêu người dùng

Người mua chọn hàng từ nhiều shop trong một giỏ, đặt một lần và xem đơn riêng của từng shop. Mỗi chủ shop chỉ xử lý đơn của mình. Đây là nền để sau đó người mua đánh giá sản phẩm đã mua.

## Hiện trạng cần đối chiếu với nhóm

- **Người dùng xác nhận 15/11:** nhóm **chưa có demo đặt hàng** tạo mã đơn và xem lại được sau khi tải trang. Đây là thông tin hiện trạng từ nhóm, không suy ra mọi nhánh mã đều trống.
- `frontend/src/store/main.jsx` có giỏ lưu `localStorage`; giao diện ghi rõ chưa đặt hàng/thanh toán.
- `backend/src/order/order.schema.ts` có schema giỏ/đơn và trạng thái; `backend/src/app.module.ts` chưa đăng ký controller checkout/order/payment. Chưa có bằng chứng API đặt đơn hoạt động trong workspace đã rà.
- Người dùng đã xác nhận quy tắc chính: đơn riêng theo shop; shop hết hàng không chặn shop khác; COD demo/cổng sandbox; buyer hủy trước khi shop xác nhận; shop chỉ xử lý đơn trả trước sau thanh toán thành công; sandbox lỗi giữ đơn chờ thanh toán; đơn Đang giao tự hoàn tất sau 3 ngày. Bảng giá vận chuyển demo hoãn theo D-016.

## Tách thành các lát cắt để nhóm ước lượng

| Lát cắt | Kết quả quan sát được | Phụ thuộc |
|---|---|---|
| **PB03-A — Giỏ nhiều shop và báo giá** | Giỏ nhóm theo shop; backend kiểm tra lại SKU/giá/tồn, chỉ shop active; hiển thị sản phẩm và tổng theo shop. | PB-02 có SKU bán được; bảng phí demo cần chốt trước báo giá đầy đủ |
| **PB03-B — Tạo đơn COD demo** | Một lần đặt tạo đơn riêng cho shop còn hàng; shop hết hàng được báo lỗi riêng; không tạo trùng khi gửi lại; mỗi shop chỉ thấy đơn mình. | PB03-A; xử lý khi tổng thay đổi cần chốt |
| **PB03-C — Trạng thái và hủy đơn** | Buyer chỉ hủy trước shop xác nhận; shop xác nhận/chuyển Đang giao; buyer Đã nhận hoặc hệ thống tự hoàn tất sau 3 ngày; quyền đúng và có lịch sử. | PB03-B; chi tiết trạng thái trung gian còn cần nhóm thống nhất |
| **PB03-D — Thanh toán sandbox** | Đơn trả trước chờ thanh toán; sandbox thành công mới cho shop xử lý; thất bại giữ đơn để retry trên mã cũ. | PB03-B; nhà cung cấp sandbox, hạn chờ và xử lý callback cần thiết kế |

Các lát cắt này là **đề xuất chia nhỏ Product Backlog Item**, chưa phải task giao cho thành viên hoặc cam kết làm hết trong một sprint. PB03-A có thể chuẩn bị hợp đồng dữ liệu trước khi có bảng phí, nhưng không nghiệm thu checkout đầy đủ với tổng tiền chưa xác định.

## Việc cần nhóm trả lời ở refinement

1. Nhóm chưa có demo tạo đơn theo xác nhận 15/11; nếu có mã/nhánh đang làm chưa được tích hợp, chỉ rõ cho nhóm ở buổi refinement.
2. Nhóm ước lượng từng lát cắt A–D và nêu phụ thuộc thực tế. Lát nào đủ nhỏ để xem xét ở Sprint Planning?
3. Những quyết định còn mở ảnh hưởng lát cắt được chọn là gì? Không cần giải quyết toàn bộ PB-03 trước khi bắt đầu sprint khác.
