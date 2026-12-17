# Khởi đầu sản phẩm DACN2 — bản discovery 10/11/2026

Trạng thái: bản nháp PO để nhóm kiểm chứng, chưa phải quyết định thay đề cương đã duyệt. Dự án được nhìn từ đầu theo nhu cầu người dùng; mã và tài liệu cũ là bằng chứng hiện trạng để đối chiếu sau. Nguồn xác nhận: trả lời trực tiếp của người dùng ngày 10/11/2026; ràng buộc: `DE_CUONG_CHI_TIET_DACN2.md` đã được duyệt theo D-004.

## Người dùng trọng tâm

1. **Người mua** sản phẩm thời trang và làm đẹp: cần chọn hàng thuận tiện khi có nhiều đánh giá cần đọc.
2. **Chủ shop nhỏ**: cần hiểu và xử lý nhiều đánh giá mà không phải đọc từng nhận xét thủ công.

Chưa có khảo sát/phỏng vấn trong lượt này để xác nhận mức độ phổ biến, tần suất, thời gian bị mất hoặc thứ tự ưu tiên giữa hai nhóm. Persona chi tiết phải dựa trên dữ liệu thực tế.

## Problem Statement — giả thuyết cần kiểm chứng

Khi số lượng đánh giá tăng, chủ shop khó nhận ra khía cạnh khách khen/chê và chọn phản hồi cần xử lý; người mua tốn công đọc nhiều đánh giá để quyết định sản phẩm có phù hợp. Dự án cần kiểm chứng hai vấn đề này với người dùng, xác định tình huống cụ thể và cách họ đang giải quyết hiện nay.

## Product Vision — bản nháp

Một nơi mua sắm thời trang và làm đẹp giúp người mua nhanh hiểu sản phẩm qua đánh giá có căn cứ, đồng thời giúp chủ shop nhìn rõ phản hồi theo khía cạnh và xử lý các vấn đề đáng chú ý.

## Product Goal đầu tiên — đề xuất PO

Kiểm chứng được một luồng đầu cuối: người mua tìm/chọn sản phẩm, hoàn tất đơn thử nghiệm và để lại đánh giá hợp lệ; chủ shop xem được tổng hợp khía cạnh kèm đánh giá gốc để quyết định việc cần xử lý. Mức độ tiện lợi và độ hữu ích của tổng hợp cần đánh giá bằng thử nghiệm thực tế, chưa đặt chỉ số cải thiện khi chưa có baseline.

## Ranh giới đã biết

- Đề cương đã duyệt vẫn là ràng buộc; không tự bỏ spam/nghi vấn, chatbot dữ liệu shop, quản trị và các nghĩa vụ đánh giá. Nếu phạm vi cần đổi, nhóm trao đổi GVHD và ghi quyết định.
- AR đã được người dùng xác nhận là mở rộng. Skincare và nhà cung cấp chatbot còn mở.
- Mã nguồn hiện có không tự chứng minh nhu cầu người dùng hoặc nghiệm thu.

## Discovery tiếp theo

1. Phỏng vấn hoặc ghi nhận ít nhất một người mua và một chủ shop về lần gần nhất họ dùng đánh giá để quyết định; lưu nguồn và ngày, không tạo câu trả lời giả.
2. Với người mua: họ cần biết điều gì trước khi mua, đọc bao nhiêu đánh giá, yếu tố nào làm họ tin hoặc nghi ngờ?
3. Với chủ shop: họ nhận bao nhiêu đánh giá, đang phân loại và xử lý ra sao, điều gì thường bị bỏ sót?
4. Đối chiếu bản đề cương đã duyệt với phạm vi thực tế; chốt skincare, câu hỏi tối thiểu của chatbot và hạn nộp hiện hành.
5. Từ bằng chứng trên, sửa Product Goal nếu cần rồi tách journey, opportunity và backlog. Dùng `PRODUCT_BACKLOG.md` làm backlog chung, không tạo bảng cạnh tranh.
