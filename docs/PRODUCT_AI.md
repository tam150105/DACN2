# Tổng hợp đánh giá sản phẩm bằng BamiBERT

## Thêm review để thử giao diện

Chạy `pnpm db:seed-reviews` trong `backend` để thêm 40 review tự tạo: 20 áo thun và 20 son môi, đủ mức 1–5 sao và nhiều khía cạnh. Script chỉ chạy với `dacn2_demo`, dùng ID cố định và `$setOnInsert` nên chạy lại không tạo trùng hoặc ghi đè dữ liệu cũ. Có các tài khoản và đơn hàng giả lập tương ứng để giữ quan hệ dữ liệu hợp lệ; không phát sinh giao dịch, gửi email hay trừ tồn kho. Review mang `provenance: synthetic` và hiển thị nhãn “Dữ liệu sinh”/“Đơn mua demo”. Các review này chỉ dùng thử giao diện và inference, không dùng làm test chuẩn hay số liệu đánh giá độ chính xác model.

Sau khi thêm, worker xử lý tối đa 5 review mỗi lượt 30 giây. Giữ backend và FastAPI hoạt động để phần AI cập nhật đủ 41 review (bao gồm review mồi ban đầu).

Luồng: review đã xuất bản trong MongoDB → worker NestJS → FastAPI `/api/analyze` → `reviewAnalyses` → API tổng hợp → khối AI dưới bảng sao.

Khởi động API model từ thư mục gốc:

```powershell
python -m uvicorn review_lab.api:app --host 127.0.0.1 --port 8000
```

Trong `backend/.env`, đặt `ABSA_API_URL=http://127.0.0.1:8000` và `ABSA_AUTO_ANALYZE=true`, rồi chạy `pnpm start`. File `.env.example` để worker tắt mặc định; môi trường local hiện đã bật. Worker chạy lúc khởi động và mỗi 30 giây, tối đa 5 review mỗi lượt, không chạy chồng trong cùng tiến trình, tối đa 3 lần thử cho một revision/model. Đây là worker MVP một tiến trình; cần queue/lease khi triển khai nhiều replica. Review sửa nội dung phải tăng `revision`. Sau khi sửa lỗi model có thể đặt lại `attempts` của bản ghi failed qua công cụ quản trị để thử lại.

GET `/api/catalog/products/:id/ai-summary` chỉ đọc cache, không kích hoạt inference. Giao diện tải lại mỗi 30 giây khi mở chi tiết. Tổng hợp dùng toàn bộ review published của sản phẩm, độc lập bộ lọc sao và phân trang. Chỉ dùng kết quả cùng phiên bản model, cùng revision và taxonomy `absa-13-v1`; bỏ review hidden và kết quả cũ. Khi model offline, có thể đọc cache phiên bản gần nhất và hiển thị trạng thái offline rõ ràng.

Mỗi khía cạnh đếm positive/neutral/negative, bỏ not_mentioned. Một review có thể được đếm ở nhiều khía cạnh. “Điểm được khen” chọn khía cạnh có số positive lớn hơn cả hai nhóm còn lại. “Điểm cần lưu ý” giữ mọi khía cạnh có negative > 0, ghi số lượt tiêu cực trên tổng lượt đề cập và nhãn phản hồi trái chiều khi có cả positive. Không bỏ qua trường hợp khen/chê bằng nhau hoặc khen nhiều hơn. Các câu tổng hợp là mẫu thống kê từ dự đoán ABSA, không phải văn bản do LLM sinh, không sử dụng số sao để suy ra cảm xúc và không phát hiện spam. Xác suất model chưa được hiệu chuẩn nên không trình bày thành tỷ lệ đáng tin cậy.

API trả độ phủ analyzed/total, pending/failed, số review demo đã phân tích, số review bị cắt, phiên bản model và thời điểm cập nhật. Không trả danh tính người mua hay đường dẫn checkpoint. Tất cả dữ liệu hiện được xử lý trên máy cục bộ.

Kiểm tra: `pnpm test` trong backend, `pnpm run build` trong frontend. Review demo “Vải mềm, mặc hơi rộng nhưng giá hợp lý.” đã chạy qua model thật; kết quả được lưu trong MongoDB và hiển thị tại chi tiết áo thun cotton. Sản phẩm son môi chưa có review nên không tạo kết quả giả.
