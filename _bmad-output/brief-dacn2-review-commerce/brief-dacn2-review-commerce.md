---
title: DACN2 — hỗ trợ mua sắm và xử lý đánh giá
status: draft
created: 2026-11-10
updated: 2026-11-10
---

# Product brief — bản đầu bằng BMad + PM Skills

## Ý tưởng và người dùng

Đồ án thương mại điện tử mini cho thời trang và làm đẹp phục vụ **người mua** và **chủ shop nhỏ**. Người dùng xác nhận hai vấn đề: chủ shop khó đọc/xử lý nhiều đánh giá; người mua muốn mua sắm thuận tiện khi phải lướt nhiều đánh giá. Đây là phát biểu của người đề xuất sản phẩm, chưa phải kết quả phỏng vấn người dùng cuối.

## Tầm nhìn đề xuất

Giúp người mua hiểu nhanh phản hồi đáng tin về sản phẩm và giúp chủ shop nhận ra điều khách hàng đang khen, chê để xử lý kịp thời.

## Kết quả đầu tiên cần kiểm chứng

Trên một tập sản phẩm/review thử nghiệm, người mua xem được phân tích theo khía cạnh kèm review gốc; chủ shop thấy các lời chê theo khía cạnh, kể cả trong review nhiều sao, và mở được nguồn để kiểm tra. Đo tính đúng của lọc/tổng hợp trước; thời gian tiết kiệm hoặc sự thuận tiện chỉ đánh giá khi có phép thử phù hợp.

## Giả định rủi ro theo PM Skills

| Loại | Giả định | Mức tin cậy | Cách thử |
|---|---|---|---|
| Giá trị | Người mua muốn xem tổng hợp theo khía cạnh trước khi đọc review gốc | Thấp | Thử tác vụ trên prototype với người dùng khi có thể; trước mắt kiểm tra thông tin có thể truy vết |
| Giá trị | Chủ shop sẽ dùng danh sách lời chê theo khía cạnh để quyết định xử lý | Thấp | Thử tình huống xử lý; ghi rõ khi chỉ có demo nội bộ |
| Khả dụng | Người dùng hiểu nhãn khía cạnh/cảm xúc và trạng thái chưa phân tích | Thấp | Kiểm thử giao diện, quan sát lỗi hiểu nhầm |
| Khả thi | ABSA đủ chính xác trên review thuộc hai ngành | Chưa xác định | Đánh giá trên tập gán nhãn độc lập, báo theo ngành/khía cạnh |
| Đạo đức | Cờ spam/nghi vấn không bị hiểu là kết luận đánh giá giả | Trung bình | Kiểm tra câu chữ UI, quy trình người rà và trường hợp sai |
| Nhóm | Có đủ thời gian hoàn thành luồng đầu cuối theo hạn nộp | Chưa xác định | Xác nhận số người, giờ khả dụng, bản đề cương và hạn hiện hành |

## Ràng buộc

Đề cương DACN2 đã được duyệt theo xác nhận của người dùng. Tệp trong repo và hạn 30/11 cần đối chiếu với bản chính thức. AR là mở rộng; skincare và provider chatbot chưa chốt. Mã hiện có là nguồn đối chiếu triển khai, không phải bằng chứng nhu cầu hay nghiệm thu.

## Câu hỏi chuyển sang PO/BA

1. Người mua cần quyết định gì từ review: chất lượng, size, kích ứng, độ tin cậy hay yếu tố khác?
2. Chủ shop muốn xử lý việc gì đầu tiên sau khi thấy phân tích?
3. Các nghĩa vụ của đề cương đã duyệt cần được giữ ở mức nào trong bản demo bảo vệ?

Bản brief này là đầu vào để Sofia chia initiative/epic; BA-Kit làm rõ story và AC sau khi phạm vi được chốt. Spec Kit chỉ bắt đầu với một lát cắt đã rõ yêu cầu.
