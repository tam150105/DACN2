# PB-02 — Chủ shop quản lý sản phẩm/SKU

> **Lưu ý D-023:** tài liệu này từng đối chiếu nguyên mẫu test model. Web demo lưu SKU không phải bằng chứng PB-02 của **sàn mới** đã triển khai. Dùng story/AC làm gợi ý, để nhóm ước lượng lại từ đầu.

Ngày 15/11/2026. **Bản chuẩn bị refinement**, chưa được nhóm ước lượng, chưa thuộc Sprint Backlog và chưa xác nhận hoàn thành. Truy vết: PB-02, UC-03/07/08, GAP-01/03.

## Vì sao làm mục này trước

Người mua chỉ đặt được đơn thật trong demo nếu mỗi shop có SKU đang bán, giá và tồn kho do shop đó quản lý. PB-02 tạo dữ liệu đầu vào cho PB-03 (đặt đơn) và PB-04 (đánh giá sau mua).

## Hiện trạng đã đọc

- **Người dùng báo 15/11:** nhóm đã chạy được trên web dưới dạng **demo**; sau khi tạo/sửa SKU rồi tải lại trang, dữ liệu vẫn còn. Đây là quan sát do người dùng xác nhận, chưa có đường dẫn/nhánh hoặc kiểm thử quyền chéo shop để đối chiếu với workspace hiện tại; không ghi là nghiệm thu PB-02.
- **Người dùng xác nhận 15/11:** nhóm **chưa thử** trường hợp shop B xem/sửa sản phẩm shop A. Ghi là kiểm thử còn thiếu, không suy ra có hoặc không có lỗ hổng.
- `backend/src/catalog/seller-products.controller.ts` đã có luồng liệt kê, tạo và cập nhật sản phẩm, kiểm tra `ownedShop`, danh mục, biến thể, giá/tồn và `version`; mã này **chưa được đăng ký** trong `backend/src/app.module.ts`, nên không thể coi API ghi đang hoạt động.
- `backend/src/catalog/catalog.controller.ts` có đường đọc catalog công khai. `frontend/src/store/seller.jsx` có trang review người bán; chưa thấy màn hình quản lý sản phẩm trong tệp này.
- Có unit test cho một trường hợp `productInput` tại `backend/test/cosmetic-references.test.cjs`; chưa thấy bằng chứng kiểm thử HTTP tạo/sửa sản phẩm qua API đăng ký và phân quyền chéo shop trong các tệp đã rà.
- Có thể nhóm có mã/nhánh hoặc kết quả kiểm thử khác. Cần người phụ trách đối chiếu trong buổi refinement.

## Story đề xuất để nhóm xem và ước lượng (cập nhật theo D-026, D-027, D-035 cho sàn mới)

**US-PB02-01.** Là chủ shop trên Website sàn mới, tôi muốn thiết lập thông tin gian hàng (kèm chính sách/khuyến mãi đang áp dụng) và tạo sản phẩm/SKU có giá bán công khai, tồn kho cùng trạng thái hiển thị (`ACTIVE` / `INACTIVE`), để sản phẩm đang bán xuất hiện trên Website và App điện thoại cho người mua, đồng thời làm nguồn dữ liệu chuẩn cho bộ AI Harness.

**Nghiệm thu tối thiểu:**

1. **Given** tôi là chủ shop có tài khoản hợp lệ; **When** tôi lưu sản phẩm/SKU hợp lệ (gồm giá bán, tồn kho) và chọn trạng thái đang bán (`ACTIVE`); **Then** sản phẩm lưu với `shopId` lấy từ phiên đăng nhập (không tin dữ liệu client gửi), và người mua trên Website/App xem được sản phẩm/SKU.
2. **Given** người mua (hoặc khách chưa đăng nhập / shop khác / công cụ AI phía khách) gọi API xem catalog hoặc chi tiết sản phẩm; **When** backend trả dữ liệu; **Then** các sản phẩm đang ẩn (`INACTIVE`) và dữ liệu quản trị nội bộ của shop **tuyệt đối không xuất hiện** trong phản hồi công khai; chỉ chủ shop sở hữu mới quản lý được sản phẩm ẩn và dữ liệu nội bộ của shop mình.
3. **Given** tôi là chủ shop cập nhật mục Chính sách & Khuyến mãi của shop; **When** lưu thành công; **Then** dữ liệu này gắn đúng `shopId` để RAG/Tool của AI Harness tra cứu chính xác (chống bịa khuyến mãi ảo như "áo đồng giá 1.000đ").
4. **Given** tôi không sở hữu shop hoặc sản phẩm; **When** tôi yêu cầu tạo/sửa sản phẩm hoặc chính sách của shop khác; **Then** backend từ chối và không thay đổi dữ liệu.
5. **Given** SKU có giá/tồn không hợp lệ hoặc tổ hợp phân loại trùng, hoặc cập nhật với `version` cũ; **When** tôi lưu; **Then** backend báo lỗi/xung đột rõ ràng, không tạo dữ liệu lỗi hay ghi đè.

**Ngoại lệ cần nhớ khi phát triển:** shop bị khóa, danh mục ngừng hoạt động, SKU ngừng bán, lỗi lưu DB. Mức xử lý từng ngoại lệ cần nhóm rà theo API và UI hiện có; không cần viết thêm hồ sơ dài trước khi ước lượng.

## Kết quả cần có ở buổi refinement

- Nhóm chỉ rõ mã/nhánh chạy bản demo có lưu SKU sau khi tải lại; kiểm tra dữ liệu đó thuộc đúng shop và không bị shop khác sửa.
- Nhóm mở API/màn hình hiện có và xác nhận phần nào thật sự chạy, phần nào chỉ có mã.
- Nhóm kiểm tra story và 4 tiêu chí trên có đúng sản phẩm demo cần làm trước không; tách nhỏ hơn nếu một story vượt sức sprint.
- Nhóm đưa ước lượng/phụ thuộc và đánh dấu **Sẵn sàng để Sprint Planning** hoặc **Cần làm rõ**, có lý do. Chưa gán người hay thời hạn trong bản này.

### Kịch bản quyền chéo shop để nhóm thử khi có hai tài khoản

1. Đăng nhập shop A, tạo một SKU và ghi lại mã sản phẩm; tải lại để xác nhận dữ liệu vẫn còn.
2. Đăng xuất, đăng nhập shop B. Kiểm tra danh sách sản phẩm của B không hiển thị SKU của A.
3. Dùng giao diện hoặc API của B yêu cầu sửa trực tiếp mã sản phẩm A; kết quả mong đợi là bị từ chối, giá/tồn của A không đổi.
4. Đăng nhập lại A, xác nhận SKU vẫn có giá/tồn ban đầu. Lưu bằng chứng màn hình hoặc phản hồi HTTP và nhánh mã đã chạy.
