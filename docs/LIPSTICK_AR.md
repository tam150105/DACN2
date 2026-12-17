# Prototype thử màu son AR

Trong shop: mở sản phẩm son có màu được hỗ trợ → **Thử màu son AR** → chọn màu → **Bật camera** hoặc **Thử bằng ảnh** → so sánh ảnh gốc → **Về chi tiết sản phẩm**. Màu chọn trong AR được giữ lại ở phân loại sản phẩm, giá/tồn vẫn theo SKU catalog; thử màu không thêm vào giỏ hoặc đặt hàng.

Trang `http://127.0.0.1:5173/try-on.html` là phòng thử độc lập, không cần MongoDB, không đại diện sản phẩm hoặc hàng tồn thực tế.

## Xử lý

- Dùng `@mediapipe/tasks-vision` 0.10.32 và Face Landmarker đã có trong Skin Lab. Model/WASM phục vụ cục bộ từ `frontend/public/ar`; không gọi API AI hoặc CDN để xử lý ảnh.
- Detect tối đa hai mặt, chỉ tô khi có đúng một mặt. Contour môi ngoài và contour trong tạo mask với quy tắc `evenodd`, loại vùng trong miệng/răng. Kết hợp multiply/soft-light để giữ kết cấu ảnh.
- Camera xử lý bằng `detectForVideo` khoảng tối đa 10 lần/giây; canvas vẽ riêng theo animation frame. Khung camera và lớp tô cùng hệ tọa độ; lật gương toàn canvas, không lật riêng mask. Ảnh tĩnh dùng `detect` và không lật gương.
- Camera chỉ khởi động khi bấm nút, không lấy âm thanh; dừng track khi đóng phòng thử, quay lại chi tiết, rời trang/ẩn tab hoặc bấm tắt. Luồng mở camera quá 15 giây báo lỗi; nếu stream xuất hiện muộn sau timeout thì dừng ngay.
- Ảnh JPG/PNG/WebP tối đa 10 MB và 24 megapixel, đọc bằng object URL trên trình duyệt. Không upload, lưu ảnh hoặc kết quả vào backend. Object URL được thu hồi khi xóa/đóng.

## Phạm vi và giới hạn

Hiện nhận diện sản phẩm ngành beauty có từ “son” trong tên, SKU active và tên màu nằm trong bảng ánh xạ thử: Đỏ đất, Hồng đất, Cam đào, Đỏ, Hồng, Cam. Mã hex là minh họa, chưa phải swatch đã hiệu chuẩn theo hãng. SKU hết hàng có thể xem màu nhưng không được mua như còn hàng. Sản phẩm/màu chưa hỗ trợ không hiện nút AR.

Đây là mô phỏng màu, không đánh giá thành phần hay độ an toàn. Chưa mô phỏng chất son lì/bóng, chưa hiệu chỉnh ánh sáng/màu da, chưa kiểm thử đầy đủ góc nghiêng và vật che môi. Detect hiện chạy đồng bộ trên main thread, nên có thể chậm trên điện thoại yếu; nâng cấp worker khi có số đo hiệu năng.

Camera trực tiếp cần HTTPS hoặc localhost và quyền camera. Nếu trình duyệt tích hợp không cấp quyền, mở bằng Chrome/Edge hoặc dùng ảnh cục bộ; không cần tắt bảo mật trình duyệt.

## Kiểm tra

```powershell
cd E:\Code\DACN2\frontend
node --test test/*.test.mjs
pnpm.cmd build
```

Đã kiểm thử suy luận trên ảnh mẫu cục bộ, đổi màu và đi vào phòng thử từ catalog. Camera live chưa được xác nhận end-to-end trong trình duyệt tích hợp vì yêu cầu cấp quyền bị treo; đã thêm xử lý timeout và giải phóng stream đến muộn. Cần người dùng thử chuyển động thực tế trên Chrome/Edge.

Tài liệu API: [Google Face Landmarker for Web](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker/web_js). Model gốc và hash xem `frontend/public/ar/manifest.json`.
