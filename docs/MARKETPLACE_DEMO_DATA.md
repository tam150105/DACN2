# Dữ liệu demo nhiều shop

Đã bổ sung ngày 12/10/2026 trong MongoDB Docker, database `dacn2_demo`.
Các shop/thương hiệu và sản phẩm đều giả lập, không phải dữ liệu thu thập từ cửa hàng thật.

| Shop mới | Nhóm | Sản phẩm | SKU |
|---|---|---:|---:|
| Mây Basics | Thời trang cơ bản | 8 | 48 |
| An Nhiên Office | Thời trang công sở | 8 | 48 |
| Phố Streetwear | Thời trang đường phố | 8 | 48 |
| Nắng Lip Studio | Son môi | 8 | 24 |
| Petal Beauty | Son môi | 8 | 24 |
| Tổng mới | | 40 | 192 |

Mỗi shop có một user owner riêng, email `example.invalid`, password ngẫu nhiên không công bố và không có mật khẩu demo dùng chung.
Không thay đổi quyền sở hữu shop của tài khoản người dùng hiện có. Các shop mới chọn Gemini cho chức năng chatbot theo shop.
Sản phẩm có `shopId`, category, mô tả, thuộc tính phong cách/dịp sử dụng/mùa, phân loại và giá/tồn kho theo SKU.
Khoảng giá từ 99.000 đến 659.000 VND; một số SKU stock 0, một sản phẩm hết hàng toàn bộ để thử lọc.
Tên shop/sản phẩm mới có tiền tố `[DEMO]`. `images` rỗng để dùng hình minh họa có sẵn của frontend; chưa có ảnh chụp thật.
Không tạo review, đơn hàng hoặc điểm sao giả cho các sản phẩm mới. Hai sản phẩm và review demo cũ được giữ nguyên.

Chạy lại bằng:

```powershell
cd E:\Code\DACN2\backend
pnpm db:seed-marketplace
```

Script chỉ chấp nhận database `dacn2_demo`, kiểm tra toàn bộ document trước khi ghi, phát hiện ID/email/slug xung đột.
ID ổn định và `$setOnInsert` giúp chạy lại không tạo trùng hoặc đặt lại giá/tồn kho/cài đặt đã sửa.
Nếu đã sửa tên/slug/ownerId của fixture, script dừng thay vì ghi đè. Không có thao tác xóa dữ liệu.

Mở `/store.html` và tải lại để thấy catalog mở rộng. Giao diện hiện chưa có trang shop riêng hoặc hiển thị tên shop trên thẻ sản phẩm.
