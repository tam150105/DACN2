# Quy tắc phân xử lô train tập trung — 26/10/2026

Phạm vi: shipping của son và skin_reaction của skincare. Bổ sung cụ thể cho `SKINCARE_ANNOTATION_GUIDE.md`; áp dụng vào delta train riêng, không sửa benchmark đã dùng so sánh. Chưa phải guideline đã được nhiều người kiểm chứng.

## Shipping

- Đã nhận hàng, giao đủ/đúng sản phẩm: neutral (2) khi chỉ mô tả và không có cảm xúc khác về giao nhận. Không gán positive vì lời khen son, giá hoặc đóng gói ở câu khác.
- Nhanh, sớm hơn dự kiến, hài lòng rõ về giao nhận: positive (3).
- Giao thiếu/sai, than chờ lâu, phàn nàn thái độ giao: negative (1). Hoàn/bù hàng và quà tặng không tự xóa sự cố giao nhận; đánh giá việc xử lý dịch vụ là khía cạnh khác.
- Nêu số ngày mà không có đánh giá: neutral; không tự áp ngưỡng 7/15 ngày là chậm.
- Phàn nàn nhẹ như hơi lâu đi kèm chấp nhận rõ (không sao/tạm chấp nhận) có thể neutral theo toàn ngữ cảnh. Lời chê mạnh vẫn negative dù có giải thích do dịch. Không quyết bằng từ khóa nhưng.
- Hai đánh giá trái cực rõ cùng phạm vi, như giao nhanh nhưng người giao thô lỗ hoặc chậm nhưng shipper dễ thương: ghi mixed, mask -100 nếu không phân xử được. Không tự lấy trung bình thành neutral.
- Đóng gói sơ sài, chờ shop phản hồi, son lâu trôi không tự tạo nhãn shipping. Nhắc chuyện shop khác không được gán cho shop hiện tại.
- Văn mẫu quảng cáo, lạc ngành hoặc không đủ ngữ cảnh: tách để rà chất lượng, không biến thành absence.

## Phản ứng trên da

- Sau dùng có rát/xót/châm chích/ngứa/nổi mụn/mẩn/cay mắt được kể: negative (1). Lúc đầu bị nhưng sau quen vẫn ghi nhận phản ứng đã xảy ra, thêm ghi chú thời điểm; hiệu quả tốt không phủ định sự kiện đó.
- Sau dùng không bị/không thấy dị ứng, kích ứng, tác dụng phụ, nổi mụn được kể rõ: positive (3), nghĩa reviewer kể dung nạp, không xác nhận an toàn y khoa.
- Chưa dùng/chưa biết có kích ứng hoặc hy vọng không dị ứng: neutral (2) vì có nhắc khía cạnh nhưng chưa có quan sát. Không suy có phản ứng hoặc tự gán positive từ chữ không.
- Chỉ tuyên bố lành tính/an toàn, không lo kích ứng mà không có quan sát rõ: neutral (2), kèm claim_only. Phân biệt với câu đã dùng không bị gì.
- Da dầu mụn có sẵn, phục hồi da kích ứng, trị mụn có hiệu quả: không tự suy phản ứng do sản phẩm (0 nếu không có bằng chứng riêng).
- Nhờn, rít, bí/nặng mặt, lớp màu hoặc vón: texture/finish; không tự suy kích ứng. Nhưng có nổi mụn/rát/ngứa sau dùng thì vẫn reaction negative.
- Phản ứng với hàng từng dùng hoặc mẫu tặng khác: không chuyển nhãn sang sản phẩm đang đánh giá nếu chưa xác định đúng đối tượng. Không rõ đối tượng/phủ định/diễn đạt: -100.

## Giữ đúng quy trình đánh giá

Chỉ rà các câu train được tuyển trong snapshot hiện có. Không thêm câu validation hoặc bản diễn đạt lại vào train. Metric validation cũ giữ nguyên cho lịch sử. Nếu tạo phiên bản nhãn evaluation mới, phải chấm lại cả hai checkpoint và báo thay đổi giao thức. Test chưa được dùng để chọn quy tắc. Mọi quyết định hiện tại là assistant-reviewed, chưa phải independent human gold.
