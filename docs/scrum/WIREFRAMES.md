# Wireframe MVP — bản rà Sprint 1

Wireframe dưới đây thể hiện nội dung và luồng, không phải bằng chứng mọi chức năng đã cài. Hướng giao diện Mây: nền trắng, tím #6846ac, lilac #f1edf8, chữ #292637, đường phân cách #eae7ef, Be Vietnam Pro/Segoe UI. Nội dung canh trái, phân cấp theo thao tác mua hàng và đọc review; bố cục thu về một cột trên mobile.

## Người mua: catalog và chi tiết (UC-02/03/04/10/12)

```text
Mây      Khám phá / Thời trang / Làm đẹp    Tài khoản | Kênh bán | Giỏ
Giới thiệu cửa hàng
Ngành + còn hàng     Tìm tên sản phẩm        Sắp xếp
                     [Ảnh + tên + giá từ] [Ảnh + tên + giá từ]

Chi tiết sản phẩm (dialog)
[Ảnh]   Tên / mô tả / giá
        Màu [..] Size [..]   Hướng dẫn size (dự kiến)
        Tồn SKU + số lượng + Thêm giỏ
Đánh giá: điểm trung bình + phân bố 1–5 sao
AI: độ phủ / khen / cần lưu ý / khía cạnh / phiên bản
Bộ lọc sao → danh sách review → phân trang
```

Đã có catalog, biến thể, giỏ local, review và tổng hợp ABSA. Checkout chưa cài; chưa hiển thị thao tác thanh toán thật. Không suy ra tín nhiệm AI từ số sao. Luôn phân biệt review demo và review người dùng.

## Tài khoản và mở shop (UC-01/07)

```text
Mây                      Về cửa hàng | Kênh người bán
[Giới thiệu ngắn]          Chào bạn trở lại / Tạo tài khoản
                          Tên (khi đăng ký)
                          Email
                          Mật khẩu
                          [Đăng nhập / Tạo tài khoản]
                          Chuyển đăng ký ↔ đăng nhập
                          Lỗi ngay dưới form

Đã đăng nhập: Xin chào, tên + vai trò
[Khám phá sản phẩm] [Kênh người bán nếu seller]
Nếu chưa seller: tên shop + slug + [Tạo shop]
[Đăng xuất]
```

Đã cài account.html. Trạng thái đang tải, lỗi kết nối, lỗi thông tin, xử lý form và thành công tách rõ. Không yêu cầu người dùng chọn quyền admin. Shop mới rỗng không tự nhận dữ liệu demo.

## Chủ shop: review (UC-13/14/16/19)

```text
Mây     Kênh người bán                 Tài khoản | Xem cửa hàng
Menu shop          Đánh giá của shop             [Làm mới]
- Sản phẩm         Tổng review | Điểm TB | Chưa phản hồi
- Đơn (dự kiến)    Sản phẩm [..]  Số sao [..]
- Đánh giá         Review + phân loại + ABSA từng khía cạnh
                   [Xem bằng chứng] (dự kiến)
                   [Soạn phản hồi AI] → sửa → duyệt (dự kiến)
                   [Review nghi vấn] + lý do (dự kiến)
```

Đã cài dashboard đọc theo phiên/ownership; menu quản lý catalog/đơn, phản hồi, spam và AI draft chưa cài. Chưa đăng nhập hiện liên kết đăng nhập; buyer chưa mở shop hiện liên kết tài khoản; API vẫn kiểm tra quyền độc lập giao diện. Session hết hạn hiện lỗi và liên kết tài khoản để đăng nhập lại.

## Chatbot (UC-17/18 — dự kiến Sprint 5)

```text
Nút Tư vấn → panel hội thoại
Xin chào, bạn đang tìm sản phẩm cho dịp nào?
Gợi ý: Giá & tồn kho | Tìm theo ngân sách | Bộ sưu tập
[Tin nhắn người dùng]
[Bot hỏi thêm dịp / phong cách / ngân sách / màu / size]
[Thẻ sản phẩm từ catalog: tên + SKU + giá + xem chi tiết]
Thời điểm tra giá/tồn; nói rõ nếu thiếu nguồn
Ô nhập + [Gửi]     Đang xử lý / thử lại nếu lỗi
```

API OpenAI qua backend, dùng allowlist tools. Chưa có vòng gọi OpenAI hay widget chatbot. Xu hướng thời trang mới cần nguồn cập nhật/ngày; không đặt nhãn “mốt hiện tại” cho kết quả catalog đơn thuần. Hỏi dữ liệu riêng của shop chỉ khi có phiên và ownership.

## Nhóm cần review

Kiểm tra tên mục, vị trí AI dưới tổng hợp sao, mức rõ của dữ liệu demo, thao tác đăng nhập/mở shop, khả năng đọc mobile và những màn còn thiếu theo nhu cầu khảo sát. Không đóng S1-01 khảo sát chỉ vì đã có wireframe này. Chưa tạo tệp OpenAPI machine-readable đầy đủ.
