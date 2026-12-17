# Mây — Skin Lab local

Bản thử độc lập với BamiBERT và MongoDB. Không train trong ứng dụng, không gọi API suy luận ngoài. Ứng dụng không chủ động lưu ảnh/mask ra đĩa; dữ liệu phiên được xóa bằng nút xóa ảnh. Model được cache trong RAM, không chứa ảnh người dùng. Streamlit có thể quản lý upload tạm theo runtime.

## Ba model mặc định

| Model | Đầu ra | Nguồn |
|---|---|---|
| DINOv3 ViT-B/16 đa tác vụ + TTA | 3 mức mụn và số nốt ước lượng từ mật độ | https://github.com/Merligus/acne-detection |
| U-Net FFHQ-Wrinkle, stage 2 | Mask nhị phân và ảnh phủ màu hồng vùng nếp nhăn | https://github.com/labhai/ffhq-wrinkle-dataset |
| Acne-LDS, checkpoint fold 0 | 4 mức Hayashi, phân phối dự đoán và nhánh ước lượng số lượng 1–65 | https://github.com/openface-io/acne-lds |

Không cần train lại. CSWinUNETR chưa tích hợp vì chưa có checkpoint chính thức. Ba classifier cũ vẫn nằm trong danh sách tùy chọn, không chọn mặc định.

**Giới hạn:** Acne-LDS không có lớp không mụn; ảnh da sạch vẫn có thể bị ép vào mức nhẹ. Nhánh đếm không khoanh từng nốt. U-Net không đo độ sâu, tuổi da hay sức khỏe da; có thể nhầm texture, tóc và bóng. Chưa tái đánh giá benchmark tác giả trên dữ liệu người dùng. Bản này chưa tự tư vấn điều trị hoặc mỹ phẩm từ kết quả.

## Chạy bản đã cài trên máy

Mở `E:/Code/DACN2/Start_Skin_Lab.cmd`, sau đó http://127.0.0.1:8502/.

### Truy cập bằng điện thoại trong mạng nội bộ

Mở `E:/Code/DACN2/Start_Skin_Lab_LAN.cmd` (thay cho bản localhost). Máy tính hiện có IP
`192.168.1.13`, điện thoại cùng mạng mở `http://192.168.1.13:8502/`.
Đã thêm rule Windows Firewall `DACN2-SkinLab-LAN-8502`: TCP 8502, local IP 192.168.1.13,
chỉ remote subnet 192.168.1.0/24 trên Ethernet; không đổi loại mạng hoặc tắt firewall.
`Enable_Skin_Lab_LAN.cmd` có thể chạy bằng Run as administrator để tạo lại rule nếu cần.
IP thay đổi thì cần cập nhật IP/rule tương ứng. Không chạy hai launcher cùng cổng.

HTTP qua IP không bật được `getUserMedia` live camera trên điện thoại. Giao diện sẽ ẩn nút
Bật camera và hướng dẫn **Chụp bằng điện thoại → Dùng ảnh này để phân tích → Phân tích ảnh**.
Input `capture="user"` đề nghị mở camera trước; hành vi chọn camera tùy trình duyệt.
Landmark nhận diện trên ảnh vừa chụp, sau đó ảnh/landmark gửi về máy tính trong LAN để chạy model.
Camera live với lưới liên tục cần HTTPS đáng tin cậy; bản LAN hiện tại không dựng public tunnel.
Ảnh truyền từ điện thoại tới máy tính trong mạng nội bộ, không qua API ảnh bên ngoài.

Tắt quyền truy cập khi không dùng: dừng launcher LAN hoặc chạy PowerShell quản trị
`Disable-NetFirewallRule -Name DACN2-SkinLab-LAN-8502`.
Launcher dùng `.venv-skin`, bind loopback, tắt telemetry, giới hạn upload 10 MB. Môi trường này dùng PyTorch 2.6 CPU riêng; môi trường BamiBERT không thay đổi. Có thể dừng bằng Ctrl+C ở terminal chạy server.

1. Chọn Chụp camera hoặc Tải ảnh.
2. Giữ tùy chọn bỏ tự cắt mặt ở trạng thái **tắt**, trừ khi ảnh đã cắt sát mặt. Xem vùng crop thực tế trước khi phân tích.
3. Giữ hai model mặc định rồi nhấn Phân tích ảnh bằng model đã chọn.
4. Xem overlay/mask U-Net và bảng Acne-LDS. Có thể xuất JSON **không chứa ảnh**.
5. Chụp lại/xóa ảnh để xóa ảnh, mask và kết quả của phiên.

Lần đầu nạp model chậm hơn các lần sau. Thử nghiệm CPU ban đầu trên ảnh công khai: U-Net ~27 giây, Acne-LDS ~24 giây, gồm thời gian nạp; không phải cam kết tốc độ.

## Thiết lập lại từ đầu (tất cả đường dẫn trong ổ E)

### DINOv3 đa tác vụ — Merligus/acne-detection

Đã thêm checkpoint đầy đủ của tác giả, commit `0d7cc9d1316f6364105860ae519e2de00f7a81b6`.
Chạy thêm lệnh sau trong môi trường Skin Lab (Transformers 5.8.1 như checkpoint; không đổi môi trường BamiBERT):

```powershell
.venv-skin/Scripts/python -m skin_lab.setup_dinov3
```

Toàn bộ source, checkpoint gốc (~1,03 GB), safetensors (~345 MB), cấu hình và SHA256 nằm trong
`E:/Code/DACN2/models/skin_lab/research/dinov3-acne/`.
Không cần token Hugging Face: dựng backbone từ cấu hình và nạp toàn bộ trọng số local với strict state dict.
Checkpoint chỉ đọc bằng `weights_only=True`; app chỉ đọc safetensors. Hash khóa bản tải đã kiểm tra, không phải chữ ký của tác giả.

Đầu vào crop mặt rồi letterbox 512px, LANCZOS, nền đen; processor lấy nguyên cấu hình checkpoint.
TTA gồm ảnh gốc, lật ngang, xoay ±5°; trung bình xác suất softmax và tổng mật độ của bốn lượt.
Ba lớp theo dữ liệu tác giả: nhẹ (0–5 nốt), vừa (6–20), nặng (từ 21). Lớp nhẹ gồm cả ảnh không mụn;
không có lớp da sạch riêng. Nhánh mật độ cho số nốt ước lượng, không phải mask/box từng tổn thương.
Không hiển thị heatmap như bản đồ tổn thương đã kiểm chứng.

Bản công khai lưu epoch 5, step 2400; README dùng chung link cho nhiều run nên chưa xác nhận được
run tương ứng. Không gắn số accuracy 88,24% của một thí nghiệm trong README cho checkpoint này.
Repo không có LICENSE rõ ràng ở commit đã khóa; giữ dưới dạng thử nghiệm nghiên cứu.
Nguồn: https://github.com/Merligus/acne-detection

Smoke test trên ảnh công khai MediaPipe, CPU: nạp model/import lần đầu ~62 giây,
suy luận bốn lượt ~6 giây; phụ thuộc máy và cache. Kết quả thô tại
`artifacts/skin_lab/dinov3-smoke.json`; ảnh không có nhãn nên không dùng để đo accuracy.

### Hai baseline trước đó

```powershell
cd E:/Code/DACN2
python -m venv .venv-skin
.venv-skin/Scripts/python -m pip install --cache-dir models/skin_lab/.cache/pip torch==2.6.0+cpu torchvision==0.21.0+cpu --index-url https://download.pytorch.org/whl/cpu
.venv-skin/Scripts/python -m pip install --cache-dir models/skin_lab/.cache/pip -r skin_lab/requirements.txt
.venv-skin/Scripts/python -m skin_lab.setup_research
```

`setup_research` tải source khóa commit và checkpoint từ Google Drive do tác giả liên kết, gồm archive FFHQ ~877 MB, checkpoint Acne-LDS fold 0 và BiSeNet tách mặt. Không tải bộ dữ liệu train. Checkpoint PyTorch chỉ được đọc với `weights_only=True` trên torch>=2.6, trích tensor và lưu thành safetensors. Không bật `weights_only=False` nếu gặp lỗi. Ứng dụng chỉ nạp safetensors với strict state dict.

Source và trọng số tại `models/skin_lab/research/` (gitignored). `source.json` lưu revision/hash của source và các chỉnh sửa offline; `checkpoints.json` lưu SHA256, kích thước và ID nguồn trọng số. Hai ResNet upstream được bỏ tự tải ImageNet vì đã nạp toàn bộ checkpoint. Không thay trọng số mô hình.

## Tiền xử lý và cách quy đổi

- Ảnh từ camera mới: gửi landmark MediaPipe của frame chụp theo tọa độ chuẩn hóa (không mang lưới), lấy bounding box của 468 điểm mặt cùng lề nhỏ để giữ trán/cằm. Không kéo giãn, không che nền bằng oval và chưa xoay/căn chỉnh FFHQ. Điểm hết hạn hơn 400ms chặn chụp; backend kiểm tra hình dạng, tọa độ hữu hạn và biên ảnh. Ảnh tải theo luồng cũ hoặc ảnh camera cũ không có landmark vẫn dùng OpenCV Haar; chế độ tự cắt giữ nguyên.
- Các vùng trán/quanh mắt tính từ landmark rồi quy đổi sang tọa độ crop. Chỉ phóng to overlay U-Net có sẵn, không chạy classifier toàn mặt lên từng mảnh và không tạo điểm 0–100. Cần kiểm chứng tiền xử lý mới trên dữ liệu có nhãn trước khi kết luận cải thiện độ chính xác.
- BiSeNet face-parsing chạy 512px với ImageNet normalization; giữ skin/nose (nhãn 1 và 10) theo `face_masking.py` của tác giả FFHQ.
- Texture map Gaussian 21×21, sigma=5, theo phương trình trong paper; mask nền; U-Net nhận masked RGB + texture ở 1024px, normalization theo inference upstream. Chỉ hiển thị dự đoán trong vùng da đã tách.
- Acne-LDS resize 224px, mean/std theo `AcneTransformsTorch(train=False)`. Gom 13 lớp về 4 mức, trung bình với nhánh đếm theo `predict.py`, chuẩn hóa lại phần epsilon để tổng xác suất bằng 1. Không dùng softmax thêm lần nữa.
- Giữ checkpoint fold 0 cố định. Chỉ số 84,11 ± 1,94% của bài báo là kết quả cross-validation của tác giả, không phải số đo của checkpoint này trên người dùng Mây.

## Nguồn và giấy phép

- FFHQ-Wrinkle: paper ICPR 2024; dữ liệu CC BY-NC-SA 4.0, giới hạn phi thương mại. Code U-Net có ghi nguồn Pytorch-UNet GPLv3. Giữ nguyên header/License.txt trong source tải về; rà lại giấy phép nếu phân phối hoặc thương mại hóa.
- Acne-LDS: code MIT (LICENSE kèm source); dữ liệu ACNE04 có điều kiện sử dụng học thuật. Không mặc định giấy phép code đồng nghĩa giấy phép mọi dữ liệu/trọng số.
- BiSeNet: https://github.com/zllrunning/face-parsing.PyTorch (MIT source), pretrained CelebAMask-HQ. Chỉ dùng nghiên cứu ở bản này.
- Ba classifier cũ: dima806/skin_types_image_detection (Apache-2.0), imfarzanansari/skintelligent-wrinkles và skintelligent-acne (MIT theo model card). `skin_lab.download` chỉ phục vụ ba model cũ; cần tải riêng nếu muốn so sánh.

## Kiểm tra

```powershell
.venv-skin/Scripts/python -m unittest tests.test_skin_lab tests.test_skin_research tests.test_skin_dinov3 -v
node --test skin_lab/camera_component/geometry.test.mjs
```

Đã kiểm tra inference thật hai checkpoint với ảnh công khai MediaPipe `portrait.jpg` (không phải người dùng, không gán nhãn). Overlay/mask thử ở `artifacts/skin_lab/`. Đây là smoke test, không phải đo Dice/accuracy. Kiểm tra giao diện qua tải ảnh local; camera vật lý cần người dùng cấp quyền và thử riêng.

### Camera và hiệu ứng quét

**Bản camera face mesh (theo tham khảo skin.chat):** component local trong camera_component dùng MediaPipe Face Landmarker 0.10.32. Tải assets một lần bằng `python -m skin_lab.setup_camera` sau khi cài package bằng pnpm ở frontend. Assets/model nằm trên E trong skin_lab/camera_component/assets; không lấy CDN khi sử dụng camera.

Camera chỉ mở khi nhấn Bật camera; dùng video, không microphone. Vẽ các landmark/viền mặt từ model thật, thêm điểm giữa các cạnh để hiển thị dày hơn. Hướng dẫn khoảng cách/căn giữa và góc đầu dựa trên hình học/matrix; ngưỡng thực nghiệm, không phải kiểm tra sống hay đo y khoa. Nút chụp mở khi giữ vị trí ổn định ~1,8 giây. Tự chụp là tùy chọn mặc định tắt. Ảnh và landmark gửi về Python local khi chụp; camera tắt khi chụp, đóng, rời tab hoặc component bị gỡ. Có nút toàn màn hình và tải ảnh thử landmark nếu camera bị chặn. Ảnh thử chỉ chuyển sang phân tích khi người dùng nhấn Dùng ảnh này để phân tích; phải tìm đúng một mặt.

Test hình học: `node --test skin_lab/camera_component/geometry.test.mjs`. Bản quét CSS bên dưới vẫn có chế độ minh họa riêng, không thay thế mesh nhận diện thật.

Chọn Chụp camera, bật và cho phép camera ở 127.0.0.1, chụp một ảnh rồi bấm Phân tích bên dưới. MediaPipe theo dõi landmark liên tục trong preview; sau chụp, Python tìm mặt/crop bằng OpenCV để đưa vào các model đã chọn. Chụp lại/xóa ảnh đặt lại upload và kết quả. Khi chuyển sang Tải ảnh, component camera được gỡ khỏi trang.

Sau chụp, camera tắt và khung chụp thu thành thanh xác nhận 116px với ảnh nhỏ và nút Chụp lại. Nếu đang toàn màn hình thì thoát để quay về vùng ảnh phân tích. Ảnh chính chỉ hiển thị trong vùng làm việc cạnh kết quả; giữ nguyên tỷ lệ, không có oval/lưới giả chồng lên ảnh crop. Tùy chọn model và crop đặt trong mục Tùy chọn phân tích.

Trong lúc từng model chạy, ảnh crop có một vệt sáng mảnh và tên model đang xử lý. Thanh tiến độ dựa trên số model thực sự đã xử lý (kể cả model lỗi), không phải phần trăm da đã được quét. Kết thúc xử lý thì hiệu ứng dừng, kết quả/lỗi được hiển thị riêng. Không chèn thời gian chờ giả. Có lựa chọn Xem thử hiệu ứng xử lý trong Tùy chọn phân tích: dùng hình minh họa nếu chưa có ảnh và không chạy model/API. Tôn trọng prefers-reduced-motion. Hiệu ứng không xác định vị trí tổn thương, không phải face mesh/AR.

1. Tải ảnh một khuôn mặt chính diện (JPEG/PNG/WebP ≤10 MB, ≤24 MP), không makeup/filter. Ảnh camera cũng là ảnh chụp đơn, không video inference.
2. App tự tìm đúng một mặt bằng OpenCV Haar. Nếu không tìm được, tự cắt ảnh bên ngoài, tải lại và chọn ảnh đã cắt. Hiển thị vùng crop để kiểm tra trước khi chạy.
3. Chọn model và chạy; xem mọi nhãn cùng xác suất gốc. Không đổi xác suất thành % độ chính xác hoặc điểm sức khỏe.
4. Thử ảnh khác ánh sáng/góc, ghi nhận lỗi; JSON chỉ chứa dự đoán và provenance, không kèm ảnh.

Không tự lưu ảnh/kết quả ra đĩa; Streamlit giữ dữ liệu phiên trong RAM và có thể quản lý upload tạm theo runtime. Nút xóa đặt lại phiên giao diện, không phải cam kết xóa an toàn bộ nhớ/ổ đĩa. Không bật public/share; ảnh gửi qua loopback đến Python local. Chưa có tập test độc lập để kết luận chất lượng cho Mây.
