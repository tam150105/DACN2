# Bài tập PO/BA từ phỏng vấn giả lập — 10/11/2026

**Loại nguồn: MÔ PHỎNG.** Hai nhân vật và lời đáp dưới đây do AI dựng để luyện phân tích. Không tính là khảo sát người dùng, không đưa vào số liệu thực nghiệm hoặc tuyên bố nhu cầu đã được xác nhận.

## Tình huống mô phỏng

- Người mua quần áo đọc nhiều đánh giá trái chiều về size, muốn thấy tóm tắt khen/chê và mở review gốc trước khi quyết định.
- Chủ shop thường xem đánh giá một sao trước; lời chê trong đánh giá ba–bốn sao có thể bị bỏ sót. Chủ shop muốn thấy xu hướng theo khía cạnh và kiểm tra review gốc.

## Giả thuyết PO

H1. Tổng hợp phản hồi theo khía cạnh, tách khen/chê và dẫn tới review gốc có thể giúp người mua tìm thông tin liên quan nhanh hơn.

H2. Dashboard hiển thị mọi phản hồi tiêu cực theo khía cạnh, kể cả review nhiều sao, có thể giúp chủ shop nhận ra vấn đề cần xử lý.

Cả hai chưa được người dùng thật kiểm chứng. Thử nghiệm kỹ thuật có thể xác nhận tính đúng của lọc, số đếm và nguồn review; chưa chứng minh mức tiết kiệm thời gian hay lợi ích thực tế.

## Story mẫu cho BA

### US-M01 — Người mua xem phản hồi theo khía cạnh

Là người mua, tôi muốn xem số lượng phản hồi tích cực/tiêu cực theo từng khía cạnh của sản phẩm và mở review gốc, để đánh giá sản phẩm có phù hợp nhu cầu của mình.

Tiêu chí nghiệm thu đề xuất:

1. **Given** sản phẩm có review đã phân tích, **When** người mua mở mục đánh giá, **Then** hệ thống hiển thị số lượng theo khía cạnh và cảm xúc cùng số review đã/chưa phân tích.
2. **Given** người mua chọn khía cạnh và cảm xúc, **When** danh sách được lọc, **Then** chỉ hiện review thuộc sản phẩm và điều kiện đã chọn; mỗi kết quả mở được văn bản review gốc.
3. **Given** không có review phù hợp, **When** áp dụng bộ lọc, **Then** giao diện thông báo không có kết quả, không suy diễn rằng sản phẩm không có vấn đề.

### US-S01 — Chủ shop xem lời chê theo khía cạnh

Là chủ shop, tôi muốn lọc các phản hồi tiêu cực theo khía cạnh, bao gồm review có điểm sao cao, để xem vấn đề nào cần kiểm tra trước.

Tiêu chí nghiệm thu đề xuất:

1. **Given** chủ shop đã đăng nhập, **When** mở dashboard, **Then** chỉ nhận dữ liệu review của shop mình; truy cập shop khác bị từ chối ở backend.
2. **Given** review bốn sao có lời chê về một khía cạnh, **When** lọc phản hồi tiêu cực của khía cạnh đó, **Then** review này vẫn có trong kết quả.
3. **Given** một kết quả tổng hợp, **When** chủ shop mở chi tiết, **Then** thấy review gốc, sản phẩm liên quan và trạng thái phân tích để kiểm tra kết luận.

## Liên kết backlog và bước kiểm tra

US-M01 là lát cắt đề xuất của PB-05 và phần hiển thị đánh giá sản phẩm; US-S01 là lát cắt PB-05. Cả hai dựa trên review hiện có để kiểm thử trước, còn luồng review hợp lệ phụ thuộc PB-03/04. BA cần đối chiếu tên khía cạnh, API, quyền và trạng thái worker trong mã hiện tại trước khi chuyển story sang “Sẵn sàng để planning”. Nhóm cần xác nhận phạm vi và ước lượng.
