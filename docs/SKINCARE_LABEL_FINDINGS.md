# Điều tra nhãn skincare — 20/10/2026

## Kết luận

Ánh xạ vận hành suy ra từ file: **0 = positive, 1 = negative, 2 = neutral**. Bằng chứng là quy tắc chuyển điểm khía cạnh trong nguồn: 4–5 → 0; 1–2 → 1; 3 → 2. Đây là kết luận đối chiếu dữ liệu, không phải trích dẫn label map ABSA chính thức.

## Cách kiểm tra và kết quả

Chạy lại `python -X utf8 -m ai.inspect_skincare_labels`. Script chỉ đọc bốn CSV đã tải, không sửa hoặc chia lại dữ liệu, không train.

1. Gộp các cặp (văn bản chuẩn hóa, khía cạnh, nhãn) duy nhất từ train/validation/test.
2. Nối với văn bản nguồn bằng NFC, casefold, gộp khoảng trắng và SHA256.
3. Đối chiếu `product_quality` với cột cùng tên, `service` với `seller_service`, `delivery` với `delivery_service`.
4. Loại cặp văn bản–khía cạnh có nhiều nhãn ABSA hoặc nhiều điểm nguồn để tránh nhân số đối chiếu do bình luận trùng.

**835.496 cặp văn bản–khía cạnh không mơ hồ khớp quy tắc chuyển điểm, 0 cặp lệch; 829 cặp bị loại vì mơ hồ.** 100% này là độ khớp chuyển mã điểm, KHÔNG phải độ chính xác sentiment hoặc chất lượng nhãn. Bình luận ngắn giống nhau vẫn có thể đến từ những review khác nhau; không nối theo review_id vì file ABSA không giữ id.

## Ai tạo nhãn?

Quan hệ xác định được: nhãn ABSA khớp phép đổi số từ điểm khía cạnh nguồn. Vì không có code sinh nhãn trong kho dữ liệu công khai đã kiểm tra, đây là bằng chứng rất mạnh về nhãn suy ra từ điểm; chưa chứng minh được chính xác chương trình hoặc quy trình tác giả đã dùng.

**Chưa xác minh ai tạo các điểm nguồn** (người mua, annotator, quy tắc, AI hay hỗn hợp), cũng chưa có bằng chứng về gán nhãn thủ công độc lập và phân xử bất đồng. Không gọi bộ này là gold ABSA gán tay.

Đã kiểm tra README và danh sách file dataset ở revision `70d04676fc37c58da644d1b6e9c3885777c59bee`. README chỉ mô tả cấu trúc pipeline. Kho model cùng tác giả `DucAnh204/vietnamese-phobert-sentiment-absa` revision `c8d88a6c9de98fac9a6780cc5219e240a757c0e3` có checkpoint ABSA và label map nhánh rating, nhưng không có file label map ABSA hoặc code tạo nhãn trong danh sách file. Không tải/giải tuần tự checkpoint hoặc tokenizer pickle để suy nhãn.

Nguồn công khai:
- https://huggingface.co/datasets/DucAnh204/vietnamese-skincare-reviews/blob/main/README.md
- https://huggingface.co/DucAnh204/vietnamese-phobert-sentiment-absa/tree/main

## Khía cạnh không nhắc đến

Không có mã not_mentioned riêng trong ba giá trị hiện tại. Nhiều cặp có điểm/nhãn dù văn bản không thể hiện cảm xúc với khía cạnh đó. Ví dụ lấy nguyên văn từ bộ mẫu phân tầng:

| Văn bản | Khía cạnh | Nhãn hiện tại | Nhận định kiểm tra |
|---|---|---:|---|
| Sản phẩm sử dụng da dầu rất ổn | product_quality | 0 | Tích cực về trải nghiệm sản phẩm, hợp nội dung |
| Lợi ích:tẩy cũng được. bản thân đã sử dụng nhiều sản phẩm của Cỏ mềm nên rất ưng. Sẽ mua dùng thường xuyên | service | 0 | Không thấy đánh giá dịch vụ rõ ràng trong văn bản |
| Không có quà tặng như trên ảnh. | product_quality | 2 | Khiếu nại quà tặng, không phải nhận xét trung lập rõ ràng về chất lượng |
| Chưa đánh giá về chất lượng nhưng mà hàng giao siêu lâu chắc, khi nhận về hộp bị móp và băng keo lỏng lẻo huhu | delivery | 2 | Nội dung có phàn nàn giao hàng dù điểm nguồn dẫn tới neutral |

Không suy rằng TẤT CẢ khía cạnh vắng mặt đều bị đặt positive, cũng không dùng keyword để xác nhận vắng mặt trên toàn corpus. Kết luận có bằng chứng: bộ dữ liệu không tách vắng mặt thành một lớp riêng; tồn tại mẫu gán positive cho khía cạnh không có bằng chứng văn bản. Neutral theo điểm 3 không đồng nghĩa not_mentioned.

Nguồn có giá trị 0 trong cột seller_service (178.601 dòng) và delivery_service (178.607 dòng), nhưng chưa có tài liệu giải thích 0 là missing hay loại khác. Không được tự ánh xạ các giá trị này sang một lớp sentiment.

## Hệ quả cho BamiBERT

- Mapping tham khảo khi có nhu cầu chuyển ba sentiment: source 0 → positive, 1 → negative, 2 → neutral. Không tự tích hợp khi chưa quyết định dùng dữ liệu.
- Không đổi source 0 thành not_mentioned của model hiện tại. Không coi thiếu dòng aspect trong train đã chọn mẫu là bằng chứng not_mentioned.
- Có thể dùng dữ liệu như ứng viên giám sát yếu sau khi kiểm tra provenance/giấy phép và lọc; không mặc định tốt hơn bộ hiện có.
- Cần tập gold gán tay từ văn bản để đo chất lượng thực, tách aspect detection với polarity, đặc biệt ca không nhắc đến/chưa dùng/nhiều cảm xúc.
- Không dùng cột điểm hoặc số sao làm đầu vào cho model đọc review khi đánh giá, vì chúng gần như trực tiếp sinh nhãn đích.

## Artifacts

- `artifacts/skincare_label_investigation.json`: bảng chéo đầy đủ, phép so khớp và mẫu.
- `artifacts/skincare_label_samples.csv`: 72 mẫu phân tầng (8 mỗi aspect/label, reservoir seed 42); UTF-8 có BOM để mở Excel. Việc chọn mẫu không phải kết quả gán lại 72 gold labels.

Các nhận định định tính ở trên chỉ dựa trên mẫu đã xem; chưa đánh giá độ chính xác toàn bộ corpus và không thay thế xác nhận tác giả.
