# Dự thảo phạm vi MVP — chờ nhóm rà

> Cập nhật phạm vi 15/11/2026: người dùng xác nhận **skincare thuộc MVP** và **AR chỉ là phần mở rộng**. Skincare phải có phân tích đánh giá trên trang sản phẩm và tổng hợp trên dashboard chủ shop theo D-008; tám khía cạnh đã chốt trong [hướng dẫn nhãn skincare](../SKINCARE_ANNOTATION_GUIDE.md). AC chi tiết, dữ liệu gold và ngưỡng chất lượng còn cần làm rõ; xem [D-007, D-008 và PD-02](../product/DECISIONS.md). Các đoạn kế hoạch cũ bên dưới chưa phải bằng chứng skincare đã hoàn thành.

Tên đề tài giữ nguyên trong DE_CUONG_CHI_TIET_DACN2.md. Nền tảng thử nghiệm thời trang và làm đẹp, phục vụ người mua, người bán nhỏ và admin; xử lý dữ liệu MongoDB và lớp AI có API độc lập/import CSV.

## Phạm vi ưu tiên

1. Người dùng đăng nhập; backend kiểm tra vai trò và quyền sở hữu shop.
2. Catalog và biến thể sản phẩm: tên, ngành, giá VND, tồn kho, lựa chọn màu/size.
3. Giỏ hàng, đơn hàng thử nghiệm và cập nhật trạng thái; backend kiểm tra lại giá/tồn kho. Chưa tích hợp thanh toán thật hay vận chuyển thật.
4. Người mua đủ điều kiện đánh giá đúng dòng đơn; người bán xem và phản hồi review của shop mình.
5. BamiBERT phân tích theo khía cạnh, lưu đúng revision/model, tổng hợp khen/chê/trái chiều trên sản phẩm và dashboard. Không train lại chỉ để thêm chức năng chatbot.
6. Chatbot bản đầu: hướng dẫn sử dụng, hỏi giá và tồn kho theo biến thể. Bản sau: tư vấn catalog và hỏi đáp dữ liệu shop theo quyền.
7. Review spam/nghi vấn và gợi ý phản hồi vẫn thuộc backlog đề tài; phạm vi triển khai cụ thể phụ thuộc dữ liệu và thời gian, không tự bỏ khỏi đề cương. Phản hồi do AI soạn phải được chủ shop duyệt.

## Chưa đưa vào MVP

Thử đồ AR, phân tích selfie, model tư vấn size riêng và tích hợp vận hành Shopee/TikTok Shop. Thu thập review từ các nguồn đó là việc riêng, cần ghi nguồn và gán nhãn; không coi review demo là dữ liệu thật.

## Quyền dữ liệu cho chatbot

| Vai trò | Dữ liệu được dùng | Ràng buộc |
|---|---|---|
| Khách/người mua | Catalog active và nội dung hướng dẫn được duyệt | Giá/tồn kho lấy tại thời điểm truy vấn; chưa rõ SKU thì hỏi lại |
| Người mua đăng nhập | Đơn của chính mình nếu có triển khai use case | Backend lấy danh tính từ phiên xác thực, không tin userId do model/client tự khai |
| Chủ shop | Catalog, review, phân tích và thống kê thuộc shop mình | Backend xác định shop từ tài khoản và kiểm tra ownership |
| Admin | Chức năng quản trị được đặc tả riêng | Không mặc định đưa toàn bộ quyền admin cho chatbot |

Model ngôn ngữ chỉ nhận dữ liệu cần thiết từ công cụ backend được cho phép; không nhận URI MongoDB hoặc chạy truy vấn tùy ý do model sinh. Câu trả lời thiếu dữ liệu phải nói rõ, không bịa giá/tồn kho. Đã chọn OpenAI ngày 12/10/2026; API key chỉ đặt ở backend, chưa có khóa/ngân sách được xác nhận và chưa gọi API thật. Xem ../CHATBOT_DESIGN.md và SPRINT_PLAN.md.

## Câu hỏi khảo sát gợi ý — chưa phải kết quả khảo sát

- Người bán đang đọc bao nhiêu review và mất khoảng bao lâu để tìm vấn đề cần xử lý?
- Những khía cạnh nào ảnh hưởng quyết định cải thiện sản phẩm?
- Người mua thường cần hỏi gì trước khi đặt: size, giá, tồn kho, màu hay cách sử dụng?
- Với phần tổng hợp AI, người dùng cần xem bằng chứng review nào để tin và kiểm tra lại?
- Khi thử luồng hiện tại, người dùng gặp trở ngại ở đâu?

Ghi ngày, vai trò người tham gia, câu trả lời/ghi chú và sự đồng ý sử dụng thông tin. Không lưu thông tin cá nhân không cần thiết; chưa có số liệu thì để [ĐIỀN: kết quả khảo sát thực tế].

