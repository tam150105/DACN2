# Rà backlog PB-02 → PB-04 trước Sprint Planning

> **Lưu ý D-023:** bảng rà dưới đây thuộc nguyên mẫu test model. Đối với sàn mới, không tính demo/mã này là Increment đã hoàn thành. Xem [khởi đầu sàn mới](../scrum/NEW_MARKETPLACE_START_2026-11-15.md).

Ngày 15/11/2026. Đây là bản chuẩn bị của AI PO dựa trên tệp hiện có, chưa phải buổi refinement của nhóm, chưa là ước lượng hay Sprint Backlog. Không sửa mã hoặc đánh dấu nghiệm thu.

| Mục | Giá trị cần có | Bằng chứng hiện tại | Kết luận chuẩn bị |
|---|---|---|---|
| **PB-02 — Shop quản lý sản phẩm/SKU** | Chủ shop tạo, cập nhật và ngừng bán hàng của mình; khách thấy catalog đúng | Người dùng báo 15/11 bản demo web tạo/sửa SKU và tải lại vẫn còn dữ liệu. Trong workspace, `seller-products.controller.ts` có GET/POST/PATCH nhưng `AppModule` chưa đăng ký controller; catalog đọc có đăng ký. | **Ưu tiên rà đầu tiên.** Nhóm chỉ rõ mã/nhánh demo, kiểm tra shop khác không thể sửa, catalog khách hiển thị đúng và ghi bằng chứng trước khi ước lượng phần thiếu. Demo chưa tự động là nghiệm thu. |
| **PB-03 — Đặt và theo dõi đơn** | Giỏ nhiều shop, một lần đặt tạo đơn theo shop; COD demo/sandbox; trạng thái và hủy đúng quyền | Người dùng xác nhận 15/11 chưa có demo tạo mã đơn/xem lại sau tải trang. `order.schema.ts` có schema, nhưng `AppModule` chưa có controller checkout/payment/order; giỏ frontend dùng `localStorage`. Quy tắc D-013…D-022 và story ở `ORDER_TO_REVIEW_BA.md`. | **Cần tách lát cắt và ước lượng.** Chưa nhận cả PB-03 như một task. Bảng phí demo được hoãn; checkout đầy đủ còn phụ thuộc giá, tổng thay đổi, thời hạn chờ và kiểm thử. |
| **PB-04 — Review từ đơn hợp lệ** | Buyer đánh giá đúng dòng đơn đã hoàn tất, sửa một lần, AI xử lý theo revision | `backend/src/review/review.controller.ts` hiện có GET đọc review sản phẩm/shop, chưa có POST/PATCH ghi/sửa; `ORDER_TO_REVIEW_BA.md` có điều kiện D-009/010/020 và AC. | **Phụ thuộc PB-03.** Có thể chuẩn bị hợp đồng API/kiểm thử quyền, nhưng chưa gọi là Increment review đầu cuối trước khi có đơn thật. |

## Đề xuất thứ tự cho buổi refinement nhóm

1. **PB-02:** mỗi người cho biết mã/nhánh mình có ngoài tệp đã rà; thử đường đi chủ shop tạo một sản phẩm/SKU rồi khách xem được. Ghi đúng phần chạy được, lỗi và bằng chứng.
2. **PB-03:** tách thành các lát cắt có thể kiểm thử: báo giá/nhóm giỏ theo shop; tạo đơn COD demo; người mua/shop theo dõi và chuyển trạng thái; sandbox retry. Nhóm ước lượng và nêu phụ thuộc; chưa đưa tất cả vào một sprint chỉ vì cùng PB-ID.
3. **PB-04:** chọn một story review từ đơn đã hoàn tất để chuẩn bị sau khi PB-03 có dữ liệu; kiểm tra nguồn review và quyền shop/buyer.

**Đầu ra mong đợi của buổi refinement:** trạng thái từng lát cắt (`Sẵn sàng để Planning` hoặc `Cần làm rõ`), bằng chứng mã/test, phụ thuộc, ước lượng do nhóm đưa ra. Chưa chia task hay gán thành viên trong tài liệu này; việc đó thuộc Sprint Planning khi nhóm chọn Sprint Goal và sức làm thực tế.

Story PB-02 và bốn tiêu chí nghiệm thu tối thiểu đã được chuẩn bị tại [PB-02 refinement](PB-02_REFINEMENT_2026-11-15.md); nhóm cần rà/ước lượng trước khi chọn vào sprint.

PB-03 đã được tách thành bốn lát cắt để nhóm xem và ước lượng tại [PB-03 refinement](PB-03_REFINEMENT_2026-11-15.md). Đây chưa phải Sprint Backlog.

PB-04 có một story gửi đánh giá tối thiểu và phần sửa tách sau tại [PB-04 refinement](PB-04_REFINEMENT_2026-11-15.md). Nhóm cần đối chiếu mã/nhánh và phụ thuộc PB-03.

**Ba thông tin nhóm cần mang tới:** (1) tệp/nhánh/đầu việc đã làm ngoài workspace này, (2) mỗi người có bao nhiêu giờ trong sprint tới, (3) sản phẩm nào đang được nhóm xem là ưu tiên nhất để demo. Không cần trả lời mọi câu hỏi BA còn mở ngay trong một buổi.
