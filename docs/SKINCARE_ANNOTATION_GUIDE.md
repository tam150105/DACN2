# Bộ khía cạnh skincare đã chốt

Phiên bản thiết kế: skincare-v1. Ngày chốt: 21/10/2026. Danh sách được người dùng chấp thuận; hướng dẫn cần kiểm tra trên pilot trước khi gán diện rộng. Chưa có model đã train các đầu mới.

## Danh sách 8 khía cạnh

| Khía cạnh | Mã | Loại | Phạm vi |
|---|---|---|---|
| Kết cấu và cảm giác khi thoa | skincare_texture | Mới | Đặc/lỏng, tán, thấm, nhờn rít, bết, vón; không dùng cho kết cấu bề mặt da |
| Hiệu quả sử dụng | skincare_effectiveness | Mới | Kết quả do reviewer nhận xét như cấp ẩm, làm sạch, kiềm dầu, cải thiện vấn đề da; không suy từ quảng cáo |
| Độ phù hợp với da | skin_suitability | Mới | Nhận xét sản phẩm hợp/không hợp bản thân hoặc loại da; không tự suy chỉ từ loại da |
| Phản ứng trên da | skin_reaction | Mới | Phản ứng/dung nạp khi dùng do reviewer kể: rát, ngứa, châm chích, nổi mẩn, không gây kích ứng |
| Mùi hương | smell | Dùng chung | Mùi sản phẩm và cảm nhận về mùi |
| Giá cả | price | Dùng chung | Đắt/rẻ, đáng tiền, ưu đãi; không tự suy từ giá số |
| Đóng gói | packing | Dùng chung | Chất lượng đóng hàng, chống sốc, bảo vệ hàng; không tự coi thiết kế vòi bơm/chai là packing |
| Giao hàng | shipping | Dùng chung | Tốc độ, quá trình và kết quả giao nhận; giao thiếu/sai xét theo nội dung, không tự xác định lỗi của hãng vận chuyển |

13 đầu cũ giữ thứ tự; khi triển khai v2, append theo thứ tự: skincare_texture, skincare_effectiveness, skin_suitability, skin_reaction. Tổng 17 đầu. Các đầu thời trang và son không có giám sát trên mẫu skincare để -100, không tự điền not_mentioned.

`skincare_overall` đã được thay khỏi đề xuất. `lipstick_texture` và `general_product` vẫn là đầu cũ; không dùng chúng thay thế các đầu skincare mới.

## Quy tắc nhãn

Giữ lớp model hiện tại: 0 not_mentioned; 1 negative; 2 neutral; 3 positive. -100 là chưa gán/không có giám sát, không phải lớp sentiment.

Lưu ý nhãn nguồn có mã KHÁC: source 0 positive, 1 negative, 2 neutral. Không copy nguyên cột label vào vector model. Hướng dẫn này chưa cho phép sử dụng nhãn nguồn như gold.

- not_mentioned: người gán đã đọc và khía cạnh không có bằng chứng explicit hoặc implicit đủ rõ.
- neutral: khía cạnh có đề cập nhưng không có thái độ rõ; không đồng nhất với vắng mặt.
- positive/negative: có đánh giá tích cực/tiêu cực đối với chính khía cạnh.
- mixed hoặc không phân xử được: lưu reason/evidence, dùng -100 ở đầu tương ứng cho MVP; không ép neutral.
- Một review có thể gán nhiều khía cạnh nếu có bằng chứng riêng, không suy cảm xúc từ số sao, điểm nguồn hoặc đầu khác.

## Ví dụ hướng dẫn (tự soạn, không phải review/gold mới)

| Nội dung | Cách xử lý |
|---|---|
| Thấm nhanh nhưng dùng một tháng không thấy cải thiện | texture positive; effectiveness negative |
| Mình da dầu | Lưu loại da ở metadata; không đủ bằng chứng suitability |
| Da dầu như mình dùng rất hợp | suitability positive |
| Không hợp da mình vì bôi bị rát | suitability negative và reaction negative, vì cả hai ý đều được diễn đạt |
| Bôi thấy rát | reaction negative; không tự thêm suitability nếu không có nhận xét hợp/không hợp rõ |
| Dùng không bị kích ứng | reaction positive; không tự thêm effectiveness positive |
| Kem dạng gel | texture neutral; không tự coi gel là tốt |
| Không có mùi | smell neutral nếu chỉ mô tả; positive nếu nói rõ thích/đánh giá tốt việc không mùi |
| Chưa dùng nên chưa biết hiệu quả | effectiveness neutral cho thái độ chưa thể đánh giá; metadata usage_status=not_used; không dùng như bằng chứng sản phẩm hiệu quả hoặc không hiệu quả |
| Sản phẩm tốt lắm | Giữ nhận xét chung ở metadata; không tự gán hiệu quả hay suitability khi không có ngữ cảnh hỗ trợ |
| Giao chậm nhưng bọc chống sốc rất kỹ | shipping negative; packing positive |
| Vòi bơm bị kẹt | Lưu vấn đề dụng cụ/bao bì sản phẩm để rà taxonomy; không ép packing vận chuyển |

Các câu có ngữ cảnh dài cần xét toàn review; bảng trên không phải bộ luật keyword tự gán nhãn.

## Điều kiện áp dụng

Pilot 300–500 review có gán độc lập và phân xử để kiểm tra ranh giới các đầu, đặc biệt texture/effectiveness, suitability/reaction, packing/shipping. Ghi version nếu sửa định nghĩa. Giữ loss mask cho các ca chưa chắc chắn.

Hiệu quả và phản ứng là trải nghiệm được người dùng kể, không xác nhận công dụng, chẩn đoán hoặc nguyên nhân y khoa. Nhãn phụ công dụng (dưỡng ẩm/làm sạch/kiềm dầu...) và loại da có thể lưu metadata; chưa thêm đầu model trong phiên bản này.
