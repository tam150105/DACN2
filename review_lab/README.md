# Review Lab — thử model ABSA

Ứng dụng React + FastAPI chạy tại máy. Dùng checkpoint BamiBERT đã train; không huấn luyện và không gọi OpenAI API. Dữ liệu review được gửi đến API tại máy. Phản hồi chỉ nằm trong bộ nhớ trang cho đến khi xuất JSON/CSV; tải lại trang sẽ mất phản hồi chưa xuất.

## 1. Đặt model

Trên Drive mở `MyDrive/DACN2_ABSA_TRAIN/exports`, tải ZIP do ô cuối notebook 03 tạo. Giải nén nội dung vào `E:/Code/DACN2/models/bamibert`:

```
models/bamibert/
  config.json
  classifier.pt
  encoder/       (config.json và trọng số encoder)
  tokenizer/     (các file tokenizer)
  model_card.json (nếu có)
```

`config.json` ngoài cùng là cấu hình huấn luyện có `aspects`, `classes`, `max_length`, `model`, `word_segmenter`; khác `encoder/config.json`. Nếu ZIP có thêm một thư mục bao ngoài, dùng chính thư mục chứa `classifier.pt`. Không dùng model smoke. Có thể trỏ trực tiếp vào thư mục run có `best_checkpoint.json` hoặc thư mục `checkpoints/epoch_...`.

Nếu model đặt chỗ khác, khai báo trước khi chạy server trong cùng terminal PowerShell:

Ứng dụng cũng tự nhận thư mục `E:/Code/DACN2/bamibert_source_sqrt_capped` nếu chưa có `models/bamibert`. Biến môi trường `ABSA_MODEL_DIR` luôn được ưu tiên nếu khai báo.

```powershell
$env:ABSA_MODEL_DIR = 'E:\duong-dan\thu-muc-checkpoint'
```

Model chưa có vẫn mở được giao diện, nhập review, chuẩn bị CSV; nút phân tích chỉ bật khi API nạp model thật thành công. Không có kết quả dự đoán giả thay thế.

## 2. Cài và build

Từ thư mục gốc `E:/Code/DACN2`, nên dùng Python 3.11/3.12 và virtual environment. Nếu môi trường đã có PyTorch phù hợp thì giữ lại; nếu chưa có, cài PyTorch theo CPU/CUDA của máy trước.

```powershell
python -m pip install -r review_lab/requirements.txt
cd frontend
npm install
npm run build
cd ..
python -m uvicorn review_lab.api:app --host 127.0.0.1 --port 8000
```

Mở **http://127.0.0.1:8000**. Khởi động lại server sau khi đặt/thay model. CPU cũng suy luận được; CSV 100 review có thể chậm. API chỉ bind loopback cho thử nghiệm cá nhân; chưa có xác thực cho triển khai công khai.

Sau khi cài và build lần đầu, có thể nhấp đúp `E:/Code/DACN2/Start_Review_Lab.cmd` để mở lại server. Giữ cửa sổ terminal đó mở khi thử model; đóng cửa sổ hoặc Ctrl+C sẽ dừng server, không xóa model. Sau khi thấy startup hoàn tất, mở lại URL trên hoặc bấm F5 ở tab cũ.

Khi sửa frontend: giữ FastAPI trên port 8000, chạy `npm run dev` trong `frontend`, mở URL Vite in ra. Vite proxy `/api` sang FastAPI. OpenAPI ở **http://127.0.0.1:8000/docs**.

## 3. Dùng thử

- Chọn thời trang hoặc son môi, nhập review; câu mẫu chỉ là văn bản đầu vào, kết quả vẫn từ model thật.
- CSV UTF-8 cần cột `text`, có thể thêm `industry` (`fashion`/`beauty`); nếu thiếu ngành, dùng ngành chọn lúc nạp. Tối đa 100 review/file 2 MB và 5.000 ký tự/review. Có nút tải CSV mẫu, hỗ trợ dấu phẩy, xuống dòng, dấu ngoặc kép trong trường CSV.
- Kết quả tách khía cạnh/cảm xúc; bật **Hiện cả Không đề cập** để phát hiện khía cạnh bị bỏ sót. Độ dài lấy từ checkpoint, cảnh báo khi review bị cắt. Xác suất softmax chưa hiệu chuẩn, không phải độ chính xác.
- Nhấn **Đúng** hoặc chọn nhãn mới cho từng khía cạnh; ghi chú nếu cần. Xuất JSON/CSV chỉ lấy nhãn đã kiểm tra, kèm dự đoán gốc, model ID, token count, cảnh báo cắt và ghi chú. Nhãn không tự động ghi vào tập train/test.
- Feedback có `annotation_status=single_reviewer_needs_adjudication`: cần người thứ hai đối chiếu/hòa giải trước khi làm gold test. Các review test công khai đã dùng đánh giá không đưa ngược vào train.

Không có phát hiện spam, không có chức năng toàn sàn. Phạm vi làm đẹp của model hiện chủ yếu son môi. Giao diện dùng font Google Fonts nếu có mạng, font hệ thống nếu ngoại tuyến; nội dung review không gửi đến dịch vụ font.

## 4. Kiểm tra

```powershell
python -m unittest tests.test_review_lab -v
```

Bộ kiểm thử API dùng predictor giả **chỉ trong test** để kiểm tra hợp đồng, giới hạn đầu vào và tình huống thiếu model. Kiểm thử này không đo chất lượng hoặc thay thế chạy checkpoint thực tế.
