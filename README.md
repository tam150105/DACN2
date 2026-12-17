# DACN2 — Pipeline dữ liệu AI

## Theo dõi Scrum

Xem [kế hoạch 7 sprint đến 30/11](docs/scrum/SPRINT_PLAN.md) và [thiết kế chatbot OpenAI + MongoDB](docs/CHATBOT_DESIGN.md).

Sprint đầu tiên áp dụng từ hiện trạng dự án: [Sprint 1 — 12–18/10/2026](docs/scrum/SPRINT_01.md).
Xem [dự thảo MVP và quyền dữ liệu chatbot](docs/scrum/MVP.md). Phân công và nghiệm thu cần nhóm xác nhận; tài liệu không dựng lại lịch sử sprint trước đó.

## Backend thương mại điện tử MongoDB

Đã dựng nền NestJS + Mongoose với 8 collection, index, seed demo và API đọc catalog.
Xem [hướng dẫn backend](backend/README.md) và [thiết kế CSDL](docs/MONGODB_DESIGN.md).
Backend cổng 3000 tách riêng Review Lab cổng 8000; đã có API đọc review,
đã có đăng nhập/đăng xuất, phiên MongoDB và dashboard theo quyền shop; chưa triển khai checkout hay API ghi review. Xem [hướng dẫn tài khoản](docs/AUTH.md) và [wireframe](docs/scrum/WIREFRAMES.md).

## Giao diện cửa hàng

Đã có cửa hàng Mây tại `http://127.0.0.1:5173/store.html`: danh sách từ MongoDB qua API,
lọc/tìm sản phẩm, chọn SKU và giỏ hàng thử nghiệm trên trình duyệt.
Xem [hướng dẫn frontend](frontend/README.md). Chạy `pnpm dev --port 5173 --strictPort`
trong frontend và `pnpm start` trong backend. Review Lab vẫn ở trang `/index.html`.

Chi tiết sản phẩm có phần đánh giá bên dưới; dashboard review demo tại `/seller.html`.
Dashboard `seller.html` yêu cầu đăng nhập chủ shop và chỉ đọc review thuộc shop đó. Trang tài khoản tại `/account.html`. API demo cũ chỉ mở khi `ENABLE_DEMO_DASHBOARD=true` và dùng database demo.

## Trang thử model Review Lab

React + FastAPI để nhập review/nạp CSV, xem phân tích ABSA, kiểm tra nhãn và xuất phản hồi. Xem [hướng dẫn chạy Review Lab](review_lab/README.md). Sau khi cài/build, chạy `Start_Review_Lab.cmd` và mở http://127.0.0.1:8000. Tự nhận checkpoint trong `models/bamibert` hoặc `bamibert_source_sqrt_capped`; không train lại. Phản hồi chưa xuất chỉ lưu trong phiên trang.

## Luồng train chính đã rút gọn

Chỉ chạy 3 notebook trong [notebooks/train_only](notebooks/train_only/README.md): chuẩn bị dữ liệu → train **BamiBERT** → đánh giá/xuất model. Không cần chạy bộ 12 notebook bên dưới. Mặc định train thật trên GPU, batch hiệu dụng 16, early stopping và checkpoint tốt nhất theo validation. Dùng văn bản thô, không tách từ; checkpoint BamiBERT lưu riêng trong `runs/bamibert/`. Các phần PhoBERT bên dưới là luồng cũ để tham khảo.

## Bộ quy trình notebook mới (12 bước)

Xem [hướng dẫn workflow](notebooks/workflow/README.md). Bắt đầu bằng
`notebooks/workflow/01_Protocol_and_Environment.ipynb`, sau đó notebook 02 để chuẩn bị dữ liệu.
Bộ này gồm baseline TF-IDF/SVM/BiLSTM, fine-tune PhoBERT lần 1, dữ liệu thật gán tay,
fine-tune lần 2 từ checkpoint lần 1, so sánh trước/sau và phân tích lỗi.
Các notebook độc lập trên Colab, dùng chung snapshot/checkpoint trên Drive.
Chưa chạy huấn luyện thật bộ này; mặc định smoke để kiểm tra luồng.
Tạo lại sau khi sửa module: `python create_workflow_notebooks.py`.

## Chạy trên Google Colab (khuyến nghị)

### Train chung cả ba dataset

Upload `notebooks/02_Train_Combined_ABSA_PhoBERT.ipynb` vào Colab.
Chọn GPU trong Runtime → Change runtime type. Chạy từng ô; notebook tự tải cả ba nguồn,
chuẩn hóa, bảo vệ validation/test và lưu checkpoint vào Drive.
Mặc định `SMOKE=True` để kiểm tra ít mẫu; đổi `SMOKE=False` rồi chạy lại ô train khi smoke thành công.
Một encoder PhoBERT chung với loss mask và lấy mẫu cân đối ba nguồn.
Giữ hai nhãn style/design riêng đến khi đối chiếu hướng dẫn; không tự tách nhãn dịch vụ.
Public test sau loại trùng chưa thay thế test thật gán tay; gần trùng vẫn cần audit.
Tạo lại notebook sau khi sửa module: `python create_training_notebook.py`.

Mở https://colab.research.google.com/ → File → Upload notebook và chọn
`notebooks/01_FashionReviews_Data_Preparation.ipynb`, sau đó Run all.
Notebook độc lập, CPU đủ cho chuẩn bị dữ liệu; hỗ trợ lưu Drive hoặc tải kết quả ZIP.
Chưa thực hiện huấn luyện PhoBERT. Tạo lại notebook từ pipeline bằng `python create_colab_notebook.py`.

Python 3.10+; bước chuẩn bị hiện chỉ dùng thư viện chuẩn, không cần cài gói.
Chạy từ thư mục dự án:

```powershell
python -m ai.prepare_fashion all
python -m unittest discover -s tests -v
```

Nguồn: https://huggingface.co/datasets/vinhplaykennen/FashionReviews
Pipeline lưu revision của nguồn và SHA-256 từng CSV trong `data/raw/fashionreviews/manifest.json`.
Kiểm tra giấy phép và nguồn từng mẫu trước khi phát hành hoặc dùng dữ liệu chính thức.

Kết quả trong `data/processed/fashionreviews/`:
- `train.jsonl`: văn bản, nhãn gốc, nhãn chuẩn hóa, nguồn, dấu provenance chưa xác minh.
- `report.json`: số mẫu, phân bố nhãn, checksum, số trùng/lỗi/xung đột.
- `invalid_rows.jsonl`, `label_conflicts.jsonl`: mẫu cần kiểm tra.

Giữ riêng `not_mentioned` với `neutral`. Giữ `service_combined` và `style_appearance`
vì nhãn gốc gộp nhiều khía cạnh; không tự tạo nhãn giao hàng/đóng gói/màu sắc riêng.
Dataset này không cung cấp nhãn spam.

Do dữ liệu có tăng cường nhưng chưa rõ nguồn từng mẫu, toàn bộ nguồn bổ sung chỉ dùng
cho train; pipeline không tạo validation/test từ nguồn này. Review trùng theo văn bản
chuẩn hóa được giữ một bản; nhóm có nhãn mâu thuẫn bị loại khỏi train.
Hiện chưa phát hiện gần trùng hoặc truy vết quan hệ mẫu gốc–mẫu tăng cường.
Phải kiểm tra các quan hệ này và đối chiếu Vi-CloABSA trước khi đánh giá chính thức.

Khi có tập validation/test gán tay (JSONL, mỗi dòng có `text`), loại trùng bằng:

```powershell
python -m ai.prepare_fashion prepare --exclude data/gold/validation.jsonl --exclude data/gold/test.jsonl
```

Bước tiếp theo: chuẩn hóa Vi-CloABSA và bộ son môi theo schema tương thích,
chốt tập validation/test độc lập, chạy baseline và fine-tune PhoBERT.
Notebook 01 chỉ chuẩn bị dữ liệu. Notebook 02 đã có mã huấn luyện và suy luận thử;
chưa chạy fine-tune thật trên Colab hoặc tích hợp mô hình vào API của app.
