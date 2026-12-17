# Pipeline BamiBERT 17 khía cạnh — 23/10/2026

## Đã triển khai

`ai/train_absa.py` nhận taxonomy tường minh qua `aspects`. Mặc định vẫn là 13 đầu cũ để notebook cũ tiếp tục chạy. Không sửa ASPECT_NAMES toàn cục.

- Model xuất tensor `[batch, số khía cạnh, 4]`.
- Warm start copy từng khối bốn lớp của classifier theo tên khía cạnh, giữ encoder/tokenizer, chỉ để các đầu mới khởi tạo ngẫu nhiên. Từ chối mất đầu cũ, đổi thứ tự ý nghĩa lớp hoặc sai kích thước trọng số.
- `align_records(rows, source_aspects, target_aspects)` ánh xạ vector theo tên; đầu chưa được gán giữ -100. Không tự suy taxonomy từ số chiều hay biến unknown thành không đề cập.
- Train, class weights theo nguồn, loss mask, lưu/đọc lại checkpoint và inference dùng đúng taxonomy. Output warm start phải nằm riêng ngoài checkpoint nguồn.
- Metrics có từng ngành, từng khía cạnh và từng nguồn; skincare được tính riêng. Điểm chọn checkpoint là trung bình các ngành có nhãn. Không lấy trung bình chung để kết luận các nguồn cũ vẫn tốt.
- Loader đọc cả checkpoint cũ và mới. Inference skincare từ chối checkpoint chỉ mới khởi tạo, chưa huấn luyện bốn đầu mới.
- Workflow freeze/train/error analysis hỗ trợ snapshot 13 hoặc 17 đầu tường minh. Snapshot mới giữ 780 skincare development trong train; 750 validation và 750 test skincare được tuyển riêng, không chia lại development làm test.

## Checkpoint khởi tạo thực tế

Thư mục: `models/bamibert_skincare_17_initialized_20261023/`.

- Encoder/tokenizer sao chép nguyên byte từ `bamibert_source_sqrt_capped`.
- Giữ 13 đầu: fabric, fashion_style, fashion_design, size_fit, price, service_combined, general_product, lipstick_colour, lipstick_texture, smell, staying_power, shipping, packing.
- Thêm: skincare_texture, skincare_effectiveness, skin_suitability, skin_reaction.
- Đây là **khởi tạo, chưa train**. Không đưa vào backend phục vụ khách hoặc báo F1 của skincare.
- `initialization_report.json` ghi SHA nguồn, kiểm tra tám văn bản thật, sai số logits cũ, kết quả argmax, kiểm tra save/reload và xác nhận checkpoint nguồn không đổi. Không diễn giải kiểm tra này như chất lượng dự đoán skincare.

Tạo lại ở thư mục mới bằng:

```powershell
python -m ai.initialize_skincare_checkpoint --output models/bamibert_skincare_17_initialized_new_run
```

Script từ chối ghi đè thư mục đã có, không tải model mạng, không chạy optimizer.

## Trước khi train chính thức

1. Chốt giao thức validation/test và nguồn đánh giá chưa bị dùng phát triển. 780 câu hiện tại là development; tám câu đợt 2 còn cách ly nội dung. Không biến development thành test xác nhận theo sản phẩm mới.
2. Tạo snapshot train/validation có taxonomy 17 đầu và manifest nguồn. Với review cũ, gọi align_records bằng danh sách 13 đầu đã chốt; với review skincare, dùng vector 17 đầu đã chuẩn hóa. Không tự nạp tất cả development vào train.
3. Gọi `train_model(..., aspects=taxonomy['aspects'], init_checkpoint='bamibert_source_sqrt_capped', evaluate_test=False, ...)` ở output mới sau khi snapshot được duyệt. Có thể nạp checkpoint khởi tạo 17 đầu để tái sử dụng chính xác phần khởi tạo mới.
4. Giữ lấy mẫu cân bằng theo nguồn, trộn review cũ, theo dõi từng nguồn/đầu/lớp để phát hiện quên. Không lấy số lượng skincare thô làm tỷ lệ học.
5. Kiểm tra trên validation rồi mới mở test theo giao thức đã chốt. Checkpoint khởi tạo không chứng minh mô hình mới tốt hơn.

## Kiểm thử

`tests/test_training.py` và `tests/test_skincare_training.py` kiểm tra tương thích cũ, copy theo tên ngay cả khi đổi vị trí đầu, lớp/chiều không hợp lệ, mask gradient, metric skincare và nguồn, smoke train 17 đầu bằng encoder giả nhỏ, nạp lại checkpoint và không đọc test khi fit. Smoke test này không train BamiBERT thật trên 780 review.
