# Frontend DACN2

React + Vite, hai trang riêng:

- `/store.html`: cửa hàng Mây, đọc sản phẩm thực tế từ backend MongoDB.
- `/index.html`: Review Lab hiện có, phân tích BamiBERT qua FastAPI.
- `/seller.html`: dashboard review demo của Shop DACN2 Demo, chỉ đọc dữ liệu mồi/sinh.

## Chạy cửa hàng

1. Bật Docker Desktop, trong `E:\Code\DACN2\backend` chạy `docker compose up -d --wait`.
2. Nếu CSDL chưa khởi tạo, chạy `pnpm run db:init` và `pnpm run db:seed` trong backend.
3. Chạy `pnpm start` trong backend (cổng 3000).
4. Trong terminal khác:

```powershell
cd E:\Code\DACN2\frontend
pnpm install --frozen-lockfile
pnpm dev --port 5173 --strictPort
```

Mở http://127.0.0.1:5173/store.html.
Vite proxy `/api/catalog` và `/api/demo` tới NestJS cổng 3000; các `/api` khác tới Review Lab cổng 8000.
Nếu dùng Review Lab qua Vite, cần chạy FastAPI riêng. Cửa hàng không phụ thuộc model AI.

## Phạm vi

Danh sách sản phẩm từ API, tìm tên, lọc ngành/còn hàng, sắp xếp giá, xem chi tiết,
chọn phân loại, số lượng và giỏ hàng localStorage. Giá dùng VND; tổ hợp SKU không được bán
hoặc hết tồn kho không thêm vào giỏ được. Tải lại trang giữ giỏ theo ID sản phẩm/biến thể;
giá/tồn kho lấy từ API, không lưu giá vào localStorage. Giá vẫn có thể thay đổi sau lần tải.

Chi tiết sản phẩm có danh sách đánh giá, điểm trung bình, phân bố/lọc sao và phân trang.
Dashboard demo có thống kê review, lọc theo sản phẩm/số sao, trạng thái phản hồi và AI.
Backend cần `ENABLE_DEMO_DASHBOARD=true`; endpoint này không hoạt động ngoài database
`dacn2_demo`, chỉ đọc review seed/synthetic của shop demo cố định. Không thay thế xác thực chủ shop.

Chưa có đặt hàng, thanh toán, tài khoản, giỏ đồng bộ MongoDB, tạo review hoặc phản hồi review.
Giỏ thử nghiệm chỉ trên thiết bị; không có nút thanh toán giả thành công.
Sản phẩm demo chưa có ảnh dùng SVG tự tạo và ghi rõ “Ảnh minh họa”. Không tự tạo rating,
lượt bán, khuyến mãi hay kết quả AI. Backend không hoạt động thì hiển thị lỗi và nút Thử lại.

`pnpm build` xuất cả hai trang vào `dist/`. Deploy production cần reverse proxy
cho các API tương ứng; Vite proxy chỉ hoạt động khi chạy dev.
