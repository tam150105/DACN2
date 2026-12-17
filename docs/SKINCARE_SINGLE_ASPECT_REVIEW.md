# R15: lượt rà một khía cạnh — 01/11/2026

Mẫu phát triển trước đã được trợ lý đọc: 397 ô, 355 ô rõ, 83 bất đồng với R15. Đây không phải bộ gold độc lập; không dùng tỷ lệ đồng ý làm độ chính xác trên toàn bộ review.

Thay đổi cách rà:

1. Mỗi yêu cầu chỉ chứa một khía cạnh, nhưng luôn giữ toàn văn review.
2. Kèm hướng dẫn ranh giới tám khía cạnh và tối đa bốn ví dụ đã rà cùng khía cạnh, ưu tiên các lỗi trước. Ví dụ vẫn mang nguồn assistant-audited, không giả là nhãn người xác nhận.
3. Không hiện dự đoán R15 trong yêu cầu đọc mới để giảm việc sao chép nhãn teacher. Kết quả R15 được giữ riêng để đối chiếu sau.
4. Chọn 160 review mới, 20 cho mỗi khía cạnh; ưu tiên đủ bốn lớp teacher khi có mẫu. Không trùng ID hoặc hash văn bản với toàn bộ mẫu 397, không dùng lại review giữa các khía cạnh, bỏ review bị tokenizer cắt khỏi lượt đọc này (các review đó vẫn ở hàng đợi riêng).
5. Không tự loại nội dung dựa trên model: content flag chỉ đưa vào hàng đợi; nhãn còn khó vẫn uncertain/-100.

Nhóm bất đồng trong báo cáo dùng để tổ chức việc rà, không phải nguyên nhân lỗi đã được chứng minh bằng thí nghiệm. Phân biệt thiếu bằng chứng khía cạnh, mô tả/chưa biết so với cảm xúc, hiệu quả cụ thể, phản ứng/dung nạp, phù hợp da, kết cấu, mùi, giá, bảo vệ hàng và giao hàng.

Đầu ra tạo ở Drive: `annotation/skincare35000_20261101/r15_single_aspect_next160_v1` gồm `error_cases_83.jsonl`, `single_aspect_requests_160.jsonl`, tám file theo khía cạnh, `GUIDELINE.md`, `summary.json`.

File requests mới là nhiệm vụ đọc, chưa phải dự đoán mới. R15 chưa được cập nhật trọng số. Cần đọc/gán lô mới và rà độc lập một phần trước khi tuyên bố chất lượng tăng. Không train, không sửa validation/test, không thay model web trong bước chuẩn bị này.

