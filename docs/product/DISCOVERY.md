# Phản hồi, giả định và câu hỏi cần làm rõ

Ngày: 01/11/2026. Dùng BA-Kit `ba-questioning` để phân loại điều có thể xác minh bằng bằng chứng với điều cần đánh đổi. Đã tra cứu local BA knowledge elicitation ELC-030 (MVP/priorities), ELC-023 (đối chiếu lời nói với hành vi). Đây là chuẩn bị làm rõ, chưa phải kết quả phỏng vấn hay workshop.

## Giả định đang mở

| ID | Giả định, không phải sự thật đã xác nhận | Rủi ro nếu sai / cách kiểm chứng | Liên quan |
|---|---|---|---|
| A01 | Tệp đề cương hiện có là đúng phiên bản đã duyệt (chưa xác minh). Việc đề cương đã duyệt được người dùng xác nhận 09/11 | Làm sai cam kết nếu tệp khác bản duyệt; đối chiếu phiên bản khi có | Q01, D-004, PB-01 |
| A02 | Hạn 30/11 và ba thành viên trong tài liệu còn đúng | Dự báo thiếu thực tế; hỏi deadline chính thức và năng lực hiện tại | Q01/05 |
| A03 | Luồng đầu cuối và seller insights mang giá trị cao hơn mở rộng model/AR trong tháng còn lại | Chọn sai vấn đề; nhóm xếp hạng mục tiêu và đối chiếu người bán thật | Q02, PB-03…08/14/15 |
| A04 | Mã workspace là nguồn hiện thực chính, chưa đủ việc ở nhánh khác | Đánh giá thiếu; yêu cầu bằng chứng/nhánh khác và nghiệm thu liên quan | Q04 |
| A05 | Có thể tiếp cận 3–5 người dùng thật và dữ liệu gold độc lập trong thời gian còn lại | Thiếu đánh giá; xác định người tuyển, người gán nhãn/reviewer, thời gian và đồng ý sử dụng | Q04/05, PB-06/13 |

Không tự mở holdout, train hoặc chạy notebook để kiểm chứng giả định. Mọi chỉ số thực nghiệm cần nguồn/cấu hình/ngày và giới hạn riêng.

## Năm câu hỏi ưu tiên cho người dùng

| ID | Câu hỏi | Loại / mục đích | Tác động nếu chưa trả lời |
|---|---|---|---|
| Q01 | Đã trả lời một phần: đề cương đã duyệt. Tệp trong repo có đúng bản duyệt và hạn 30/11/2026 còn chính thức không? | Bằng chứng; xác định ràng buộc | Chưa cam kết lịch hoặc baseline chính xác phiên bản; PD-01 |
| Q02 | Đã trả lời: AR là mở rộng, skincare thuộc MVP. Còn cần chốt skincare gồm những tác vụ/khía cạnh nào và tiêu chí nghiệm thu nào? | Làm rõ nghiệp vụ và đánh giá | PB-14 thuộc MVP; chưa có ngưỡng hay tập gold được xác nhận |
| Q03 | Đã trả lời phần provider: chưa quyết định. Chatbot cần trả lời những câu hỏi dữ liệu review/shop nào để được coi đạt? | Nghiệp vụ; xác định kết quả trước lựa chọn provider | Chưa đóng UC-18 hoặc chọn provider; PD-03 |
| Q04 | Có khảo sát, nghiệm thu sprint, baseline/test độc lập hoặc mã checkout/review ở nơi khác chưa? Nếu có, nguồn nào được dùng để đối chiếu? | Bằng chứng; chống kết luận thiếu từ workspace | Không coi thiếu trong repo là chưa làm tuyệt đối; PD-06 |
| Q05 | Ai là đầu mối chốt sản phẩm, ai làm/review từng mảng, và mỗi người còn bao nhiêu giờ/tuần đến hạn nộp? | Tổ chức; dự báo theo năng lực thật | Chưa phân công, ước lượng hoặc cam kết sprint thay nhóm |

Chỉ hỏi tiếp theo câu trả lời; không cần giải quyết mọi chi tiết trong một lượt. Nếu có chấp thuận mở rộng, hỏi phạm vi thay thế và tiêu chí đánh giá. Nếu đã có evidence, đọc lại trước khi chỉnh trạng thái. Nếu nói chatbot “đã chạy”, phân biệt demo catalog với số liệu shop có quyền và nguồn.

## Danh sách BA cần làm rõ ở lượt refinement sau

- Đơn: một shop mỗi checkout, trạng thái hợp lệ, điều kiện được review, hủy/hoàn kho, idempotency và COD/sandbox. Dùng UC-05/06/09/11 làm nguồn chung; chỉ bổ sung các quy tắc chưa được xác nhận.
- AI: định nghĩa spam/nghi vấn, metadata thiếu, ai quyết định gắn cờ/ẩn và cách lưu lý do; phân biệt phát hiện nội dung với xác minh gian lận.
- Seller Q&A: câu hỏi đích, khoảng thời gian/bộ lọc, timezone, review evidence, quyền và câu trả lời khi thiếu dữ liệu; không mặc định catalog tools đáp ứng.
- Đánh giá: nguồn gold và người gán/review, nhãn theo ngành, tập độc lập với tuning, baseline và ngưỡng cần GVHD thống nhất.
- CSV/admin/ưu tiên xử lý: mức tối thiểu đúng đề cương, quy tắc nguồn/quyền và người chịu trách nhiệm; không tự đổi yêu cầu thành mở rộng.

## Sổ phản hồi

**Chưa có phản hồi người dùng cuối được xác minh trong phiên PO này.** Không chuyển các câu hỏi khảo sát mẫu trong MVP thành kết quả khảo sát.

| ID | Ngày / nguồn / vai trò | Nội dung hoặc quan sát | Bằng chứng / diễn giải | Liên quan / xử lý |
|---|---|---|---|---|
| FB-001 | 01/11/2026 — người dùng, người giao việc trong chat | Yêu cầu AI PO theo sát mục tiêu, MVP, backlog, ưu tiên, phản hồi, quyết định; báo cáo trước, chưa sửa code | Yêu cầu trực tiếp đã xác nhận; không phải kết quả nghiên cứu người dùng cuối | D-001…003; đã tạo hồ sơ và báo cáo; phạm vi cụ thể còn Q01…05 |
| FB-002 | 09/11/2026 — người dùng, người giao việc trong chat | Đề cương đã duyệt; AR chỉ là mở rộng; chatbot chưa quyết định | Trả lời trực tiếp, xác minh ở mức lời người dùng; chưa có bản duyệt hoặc biên bản lựa chọn provider | D-004…006; Q01/02/03 được thu hẹp, PB-15 ngoài MVP |
| FB-003 | 15/11/2026 — người dùng, người giao việc trong chat | Skincare thuộc MVP | Trả lời trực tiếp; chưa nêu chức năng, nhãn, bộ đánh giá hoặc ngưỡng nghiệm thu | D-007; PB-14 thuộc MVP, Q02 còn phần tiêu chí |

Mẫu bản ghi tiếp: `ID; ngày; vai trò/nguồn; quan sát/nguyên văn được phép lưu; bằng chứng; diễn giải PO riêng; vấn đề; PB/UC; tác động/ưu tiên đề xuất; câu hỏi; quyết định; owner; kết quả kiểm tra lại`. Dùng mã người tham gia thay thông tin cá nhân không cần thiết. Không ghi câu trả lời hay đồng ý sử dụng khi chưa được cung cấp.
