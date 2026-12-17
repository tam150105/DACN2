# Nháp gán nhãn review 41–300

Ngày: 21/10/2026. Người dùng yêu cầu trợ lý điền phần còn lại rồi tự xem/sửa sau. 40 review đầu thuộc phần người dùng đã làm theo ảnh cung cấp, không nằm trong bản nháp này.

## Kết quả

- 260 review, từ SKIN-P0041 đến SKIN-P0300; 8 nhãn/review, tổng 2.080 ô.
- 56 review có ít nhất một nhãn `uncertain` để phân xử.
- Mỗi review có gợi ý bằng chứng/ý chính và ghi chú giải thích. Gợi ý có thể rút gọn/diễn giải; cần đối chiếu nguyên văn, không mặc định là trích dẫn chính xác.
- Tất cả `reviewed=false`, `reviewer=""`, `label_origin=ai_draft`. Chưa phải gold, chưa đưa vào train.
- Trợ lý đọc nội dung review; không lấy sao hoặc nhãn ABSA nguồn làm nhãn mới, không gọi API bên ngoài.

Nguồn quyết định nhãn: `data/processed/skincare_pilot_v1/ai_draft_remaining260_rows.json`. Chạy `node ai/build_skincare_web_draft.mjs` để xác minh ID/mã và tạo payload cho web cùng bản lưu `data/processed/skincare_pilot_v1/ai_draft_remaining260.json`.

## Nạp vào trang

Trang `/annotate.html` tự nạp nháp vào các review 41–300 còn hoàn toàn trống khi tải lại. Review có bất kỳ nhãn, ghi chú, bằng chứng, reviewer hoặc trạng thái đã xác nhận đều được giữ nguyên, kể cả đang điền dở. Không ghi đè 40 câu đầu và không tự tăng bộ đếm xác nhận.

Trước lần nạp đầu, trang giữ bản sao trạng thái cũ trong localStorage với khóa `may-annotations:before-ai-draft:<dataset_id>`. Bản sao này cũng chỉ thuộc trình duyệt hiện tại. Dùng Xuất JSON để có bản lưu thành file; tiếp tục dùng đúng trình duyệt đã làm 40 câu trước.

Nhãn xanh lam là nháp AI; vàng là cần phân xử. Bộ lọc Nháp AI và Cần phân xử giúp rà. Mở Ghi chú & bằng chứng để đọc lý do. Chỉ sau khi người dùng sửa/đọc và bấm Enter, review mới được tính đã xác nhận. JSON/CSV giữ nguồn AI và trạng thái duyệt.

## Ưu tiên rà dữ liệu

- Review có nội dung rác/quảng cáo/sao chép: 58, 95, 110, 135, 158, 211, 212, 229, 245, 256, 298. Đây là danh sách cần kiểm tra, chưa tự loại mẫu khỏi pilot. Không lấy từ khóa giá/giao nhận trong quảng cáo đồ điện hay review đồ ăn để gán cho mỹ phẩm.
- Review so sánh nhiều sản phẩm/SKU hoặc kể trải nghiệm của người khác: đặc biệt 43, 57, 87, 118, 184, 220, 224, 232. Rà đối tượng trước khi train.
- Thiếu quà, chính sách, hàng giả, hạn sử dụng, dung lượng và thiết kế chai không tự trở thành hiệu quả/packing/shipping. Các ghi chú ngoài phạm vi được giữ để quyết định bổ sung taxonomy sau.
- Ý trái chiều trong cùng đầu được giữ uncertain, không mặc định neutral. Khi chuyển sang model sau này, uncertain phải được phân xử hoặc mask; chưa có thay đổi pipeline train trong tác vụ này.

## Kiểm tra kỹ thuật

`node --test test/annotation.test.mjs` trong frontend kiểm tra bảo toàn nhãn người dùng (cả xác nhận và đang điền), nạp lặp không ghi đè, nguồn AI qua vòng lưu/xuất, và đủ đúng 260 review với 8 nhãn hợp lệ. Build bằng pnpm. Kiểm tra cấu trúc không phải đánh giá độ chính xác nhãn.
