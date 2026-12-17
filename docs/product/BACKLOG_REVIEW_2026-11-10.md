# Rà Product Backlog — 10/11/2026

Đây là nhận định PO dựa trên hồ sơ hiện có, chưa phải nghiệm thu hoặc cam kết sprint của nhóm. Nguồn: [backlog](PRODUCT_BACKLOG.md), [quyết định](DECISIONS.md), [hiện trạng](CURRENT_STATE.md), [kế hoạch Scrum](../scrum/SPRINT_PLAN.md).

## Kết luận ưu tiên

- **PB-01 vẫn là cổng quyết định**, nhưng nên tách thành các quyết định nhỏ để không chặn mọi việc: xác nhận hạn nộp/bản đề cương, phạm vi skincare, yêu cầu chatbot dữ liệu shop và phương án model. AR đã được xác nhận là mở rộng (D-005), provider chatbot vẫn mở (D-006). Không lặp lại mục tiêu Sprint 1 “chốt OpenAI” như kết quả đã đạt.
- **PB-02 → PB-03 → PB-04 → PB-05** là đường găng cho demo có review hợp lệ và phân tích ABSA. PB-02 có thể chia thành lát cắt catalog ghi tối thiểu; PB-03 cần quyết định nghiệp vụ đơn thử nghiệm; PB-04 phụ thuộc trạng thái đơn; PB-05 có thể rà giao diện và bằng chứng song song, nhưng nghiệm thu luồng cuối cần PB-04.
- **PB-06 và PB-13 nên có đầu việc chuẩn bị ngay**: kiểm kê bằng chứng đánh giá model, baseline, tập test độc lập, tuyển/ghi nhận người thử và hướng dẫn demo. Chúng không cần chờ toàn bộ PB-02–05 mới bắt đầu.
- **PB-07/09** chờ làm rõ câu hỏi chatbot và provider trước khi cam kết tích hợp mới. Adapter Gemini hiện có chỉ là bằng chứng triển khai, không phải quyết định sản phẩm. **PB-08** cần chốt dữ liệu/định nghĩa nhãn sớm vì rủi ro đánh giá độc lập.
- **PB-14 skincare** vẫn cần quyết định phạm vi; **PB-15 AR** nằm ngoài MVP theo D-005.

## Backlog refinement đề xuất cho lượt kế tiếp

| Lát cắt | Đầu ra cần đạt trước khi vào sprint | Trạng thái |
|---|---|---|
| PB-02: chủ shop tạo/sửa/ẩn một sản phẩm và SKU của mình | AC về quyền shop, dữ liệu hợp lệ, lỗi và kiểm thử tích hợp | Cần BA làm rõ và đội ước lượng |
| PB-03: người mua đặt đơn thử nghiệm một SKU | Chốt trạng thái đơn, snapshot giá, tồn kho và hành vi khi yêu cầu trùng | Cần quyết định nghiệp vụ và BA |
| PB-04: người mua đánh giá dòng đơn đã hoàn tất | Chốt điều kiện review, sửa review và revision phân tích | Phụ thuộc PB-03 |

## Việc PO cần chốt với nhóm

1. Hạn nộp hiện hành và tệp đề cương trong repo có đúng bản đã duyệt không?
2. Skincare thuộc MVP, phần nghiên cứu bổ trợ hay phần mở rộng?
3. Chatbot có bắt buộc trả lời dữ liệu review riêng của shop nào, và câu hỏi tối thiểu là gì? Chọn provider sau khi rõ yêu cầu này.
4. Ai phụ trách/review các lát cắt PB-02–04, mỗi người còn bao nhiêu thời gian? 

Sau khi có câu trả lời, cập nhật `DECISIONS.md` và `PRODUCT_BACKLOG.md`, rồi lập Sprint Goal theo năng lực thực tế. Không đánh dấu sprint quá khứ đã hoàn thành chỉ vì ngày đã qua.
