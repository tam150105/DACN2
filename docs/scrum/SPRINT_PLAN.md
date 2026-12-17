# Kế hoạch Scrum từ hiện trạng — 12/10 đến 30/11/2026

Kế hoạch gồm 7 sprint, mỗi sprint một tuần; 30/11 dành bàn giao. Mốc hạn 30/11 lấy từ kế hoạch hiện tại, cần đối chiếu lịch chính thức của học phần. Đây là dự báo phạm vi, chưa phải cam kết năng lực của ba thành viên. Không ghi lại công việc đã làm trước 12/10 như kết quả một sprint mới.

Product Goal: người bán nhỏ quản lý catalog, đơn và review; BamiBERT phân tích khía cạnh có bằng chứng; chatbot OpenAI trả lời dựa trên dữ liệu backend được cấp quyền truy xuất.

## Lộ trình và đầu ra có thể trình diễn

| Sprint | Thời gian | Mục tiêu | Backlog ưu tiên và đầu ra nghiệm thu |
|---|---|---|---|
| 1 | 12–18/10 | Chốt MVP, hợp đồng dữ liệu và công cụ đọc cho chatbot | Khảo sát thật; use case; rà MongoDB/API; wireframe; tìm catalog theo ngân sách; tra giá/tồn kho SKU; kiểm thử các công cụ. Chốt OpenAI là nhà cung cấp. |
| 2 | 19–25/10 | Danh tính và quyền sở hữu | Đăng nhập/đăng xuất; mật khẩu băm; phiên xác thực; guard vai trò/ownership; quản lý catalog/SKU; thay dashboard demo bằng dữ liệu shop đã đăng nhập; kiểm thử truy cập chéo. |
| 3 | 26/10–01/11 | Mua hàng thử nghiệm và review hợp lệ | MongoDB replica set cho transaction; checkout idempotent; chống bán vượt tồn; snapshot giá; trạng thái đơn; tạo/sửa review đúng dòng đơn đã nhận; revision/rating cache; thử hai yêu cầu mua đồng thời. |
| 4 | 02–08/11 | Hoàn thiện và chứng minh ABSA | Worker có retry/giới hạn; thống nhất version dashboard/tổng hợp; phân tích lỗi; baseline so sánh; tập review thật gán tay độc lập; đo chất lượng và thời gian suy luận; hoàn thiện hiển thị bằng chứng. Chỉ train lại khi phân tích lỗi cho thấy cần. |
| 5 | 09–15/11 | Chatbot OpenAI dùng dữ liệu ứng dụng | Responses API + function calling; giao diện/hội thoại; tra catalog, SKU, FAQ/chính sách, bộ sưu tập; hỏi dịp/phong cách/ngân sách; dữ liệu shop theo ownership nếu đủ năng lực; timeout, quota, test câu hỏi thiếu SKU/không có hàng/prompt injection. |
| 6 | 16–22/11 | Review nghi vấn và hỗ trợ chủ shop | Chốt nhãn spam/nghi vấn; dữ liệu gán nhãn có nguồn; baseline và đánh giá riêng; gắn cờ để người bán rà; bản nháp phản hồi AI có duyệt; tránh kết luận “giả” chỉ từ cảm xúc. Nếu chưa đủ dữ liệu huấn luyện, công bố rõ phương pháp luật/baseline và giới hạn. |
| 7 | 23–29/11 | Kiểm thử toàn hệ thống và bảo vệ | Kiểm thử luồng đầy đủ; sửa lỗi ưu tiên cao; người dùng thử; backup/khôi phục và hướng dẫn chạy; báo cáo, slide, video/kịch bản demo; kiểm tra đóng góp và luyện câu hỏi hội đồng. Không thêm mô hình lớn mới. |

30/11: kiểm tra gói nộp, bản mã/model/cấu hình mẫu và bàn giao theo yêu cầu giảng viên. Viết báo cáo và lưu bằng chứng mỗi sprint, không dồn hết sang sprint 7.

## Thứ tự triển khai trong Sprint 1

1. Nhóm rà phạm vi/use case và tiếp cận người mua/người bán thật (S1-01 đến S1-04).
2. Hoàn thiện API/wireframe (S1-05), sửa lỗi tổng hợp trái chiều (S1-06).
3. S1-07: công cụ tìm catalog công khai theo ngành/ngân sách/tồn kho, giới hạn đầu vào, chỉ shop và SKU hoạt động.
4. S1-08: công cụ tra giá/tồn kho theo productId + variantId, trả thời điểm kiểm tra, yêu cầu chọn biến thể nếu chưa rõ.
5. S1-09: hợp đồng tool OpenAI và bộ tình huống nghiệm thu. Chưa đưa truy vấn đơn hàng riêng vào công cụ công khai.

S1-07/08 có mã, kiểm thử đơn vị và 6/6 test HTTP với MongoDB Docker demo đạt ngày 12/10; chờ nhóm review trước khi đóng. Chưa có fixture tích hợp shop suspended/SKU inactive. S1-09 có tài liệu thiết kế và contract/dispatcher, chưa có vòng gọi OpenAI thật. Không cần train lại BamiBERT để thực hiện sprint này.

## Vận hành nhóm

Tiến độ 12/10: đã chuẩn bị sớm phần đăng nhập/phiên/ownership và trang tài khoản thuộc Sprint 2 theo yêu cầu tiếp tục triển khai. S1-05 có wireframe chờ review. Không vì code trước kế hoạch mà tự đóng Sprint 1 hoặc coi khảo sát/nhóm đã nghiệm thu. Xem ../AUTH.md; quản lý catalog ghi, checkout và OpenAI chưa làm.

Nhóm chỉ định một người ưu tiên backlog/trao đổi GVHD; mỗi task có một người chịu trách nhiệm và một người review. Có thể chia đầu mối backend/CSDL, frontend, AI/đánh giá nhưng cùng chịu trách nhiệm sản phẩm; tên và giờ khả dụng cần điền tại Sprint Planning. Codex hỗ trợ Scrum Master: làm rõ mục tiêu, tách task, theo dõi vướng mắc và bằng chứng; không thay nhóm xác nhận khảo sát, tham dự hay đóng góp.

Mỗi ngày cập nhật ngắn tiến độ hướng tới Sprint Goal, vướng mắc và bước kế tiếp. Cuối tuần review sản phẩm chạy được và retrospective dựa trên sự kiện thật. Bảng trạng thái: Cần làm → Đang làm → Chờ review → Hoàn thành; task bị chặn ghi rõ lý do. Không gán velocity/story point giả khi chưa có dữ liệu năng lực.

Definition of Done: đạt tiêu chí nghiệm thu; kiểm thử liên quan/build đạt; một thành viên khác rà; cập nhật hướng dẫn và bằng chứng; không lộ bí mật/dữ liệu riêng. Task cần MongoDB/API thật chỉ được coi xong khi kiểm thử tương ứng đã chạy. Đánh giá model phải tách dữ liệu demo với dữ liệu có nhãn chuẩn.

## Kiểm soát phạm vi

Luồng cốt lõi ưu tiên: đăng nhập → catalog → đơn thử nghiệm → review hợp lệ → ABSA → dashboard, cùng chatbot công khai dùng dữ liệu thật. Spam/nghi vấn và bản nháp phản hồi vẫn thuộc đề tài, cần báo cáo tiến độ và giới hạn trung thực. AR, selfie, size model riêng, tích hợp thanh toán/vận chuyển thật là mở rộng. Tìm xu hướng thời trang hiện tại từ web là mở rộng chatbot; chỉ làm khi có nguồn/ngày và kiểm thử, không suy ra “mốt tháng 10” từ catalog đơn thuần.

Nếu trễ, nhóm/GVHD quyết định điều chỉnh phạm vi; không âm thầm bỏ mục đề cương hay đánh dấu xong. Cuối sprint cập nhật dự báo theo số task thực sự nghiệm thu.
