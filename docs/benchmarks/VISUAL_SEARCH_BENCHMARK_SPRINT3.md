# Benchmark Thực Nghiệm Visual Search 2 Bước — Sprint 3 (`DAC-24`)

- **Ngày đo:** `2026-11-21`
- **Pipeline (`D-041`):** `YOLOv8n` (`conf >= 0.25`, lọc nhãn TMĐT hợp lệ + Smart Fallback) → `openai/clip-vit-base-patch32` (`512d` L2-normalized) → `MongoDB Atlas $vectorSearch` (`cosine`).
- **Model Version:** `yolov8n+clip-vit-base-patch32`
- **Tập chỉ mục (Gallery):** `38` sản phẩm `ACTIVE` (ảnh chính `images[0]` lưu trên Cloudflare R2 `cuoiki`).
- **Tập truy vấn kiểm thử (Unseen Query):** `30` ảnh góc chụp phụ (`images[1]`, hoàn toàn chưa xuất hiện trong gallery) phủ đủ 3 ngành `FASHION`, `LIPSTICK`, `SKINCARE`.

---

## 1. Tổng Hợp Độ Chính Xác Truy Xuất (`Top-K Recall` & `MRR`)

| Chế độ truy vấn | Số ảnh test | Top-1 Recall | Top-3 Recall | Top-5 Recall | MRR |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Toàn sàn (Không lọc ngành)** | 30 | **23.3%** | **53.3%** | **60.0%** | `0.4041` |
| **Hybrid Pre-filter theo Ngành (`D-042`)** | 30 | **23.3%** | **53.3%** | **76.7%** | `0.4375` |

---

## 2. Phân Tích Theo Từng Ngành Hàng

| Ngành hàng | Số ảnh test | Global Top-1 | Global Top-5 | Hybrid (Lọc ngành) Top-1 | Hybrid (Lọc ngành) Top-5 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `FASHION` | 10 | 50.0% | 90.0% | **50.0%** | **90.0%** |
| `LIPSTICK` | 8 | 12.5% | 62.5% | **12.5%** | **87.5%** |
| `SKINCARE` | 12 | 8.3% | 33.3% | **8.3%** | **58.3%** |

---

## 3. Tỷ Lệ Phân Bổ `YOLOv8n` vs `Smart Fallback` & Độ Trễ Suy Luận (CPU)

| Chỉ số vận hành | Giá trị thực đo |
| :--- | :--- |
| Số ảnh dùng `YOLO_BBOX` (khoanh vùng vật thể) | `21/30` (`70.0%`) |
| Số ảnh dùng `FULL_IMAGE_FALLBACK` (mỹ phẩm/son/tuýp) | `9/30` (`30.0%`) |
| Độ trễ trung bình (`Mean Latency`) | **`184.7 ms / ảnh`** |
| Độ trễ trung vị (`P50 Latency`) | **`184.2 ms / ảnh`** |
| Độ trễ phân vị 95 (`P95 Latency`) | **`202.3 ms / ảnh`** |

---

## 4. Chi Tiết Từng Ảnh Truy Vấn Kiểm Thử

| # | Ngành | Sản phẩm mục tiêu | Chế độ Crop | Nhãn YOLO | Rank Toàn Sàn | Rank Lọc Ngành | Độ trễ (ms) |
| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| 1 | `FASHION` | Áo Sweater Nỉ Lông Cáo Teelab Alter Signature  | `YOLO_BBOX` | `umbrella` | #1 | **#1** | 193.0 |
| 2 | `FASHION` | Áo Polo Sweater Teelab Alter Semi Fleece Polo  | `FULL_IMAGE_FALLBACK` | `—` | #5 | **#5** | 179.9 |
| 3 | `FASHION` | Quần Jeans Form Rộng Teelab Alter Denim Pants  | `YOLO_BBOX` | `person` | #7 | **#7** | 174.7 |
| 4 | `FASHION` | Set Nỉ Teelab Alter Relaxed Fit Essentials FW2 | `FULL_IMAGE_FALLBACK` | `—` | #3 | **#3** | 185.6 |
| 5 | `FASHION` | Hoodie Zip Teelab Alter Fleece Splatter Raglan | `YOLO_BBOX` | `person` | #3 | **#3** | 185.9 |
| 6 | `FASHION` | Áo Nỉ Bông Teelab Alter Relaxed Fit Fleece Ess | `FULL_IMAGE_FALLBACK` | `—` | #2 | **#2** | 175.6 |
| 7 | `FASHION` | Balo Teelab Alter Striped Ti Star Backpack AC1 | `FULL_IMAGE_FALLBACK` | `—` | #1 | **#1** | 194.6 |
| 8 | `FASHION` | Balo Teelab Alter Racer Backpack AC077 | `YOLO_BBOX` | `suitcase` | #1 | **#1** | 176.0 |
| 9 | `FASHION` | Set Nỉ Teelab Alter Relaxed Fit Essentials FW2 | `YOLO_BBOX` | `person` | #1 | **#1** | 171.7 |
| 10 | `FASHION` | Túi giấy Teelab Alter Essentials Collection  | `FULL_IMAGE_FALLBACK` | `—` | #1 | **#1** | 187.9 |
| 11 | `SKINCARE` | Miếng dán lấy nhân mụn FOCALLURE chống thấm nư | `YOLO_BBOX` | `person` | #34 | **#9** | 167.3 |
| 12 | `LIPSTICK` | Bảng phấn mắt FOCALLURE 9.6g sắc tố cao dưỡng  | `YOLO_BBOX` | `person` | #2 | **#2** | 221.3 |
| 13 | `LIPSTICK` | Focallure Spring Glow Airy Wear Blush, nó mang | `YOLO_BBOX` | `person` | #1 | **#1** | 202.3 |
| 14 | `LIPSTICK` | Chai xịt khóa cố định lớp trang điểm FOCALLURE | `YOLO_BBOX` | `person` | #10 | **#5** | 197.4 |
| 15 | `LIPSTICK` | Bộ cọ trang điểm 6 món chính xác FOCALLURE | `YOLO_BBOX` | `book` | #3 | **#2** | 184.0 |
| 16 | `LIPSTICK` | Focallure Họa tiết mềm mại giống Mochi Highlig | `YOLO_BBOX` | `person` | #23 | **#7** | 196.4 |
| 17 | `LIPSTICK` | Phấn phủ FOCALLURE trang điểm nền 3 màu sắc tù | `FULL_IMAGE_FALLBACK` | `—` | #3 | **#3** | 184.5 |
| 18 | `LIPSTICK` | FOCALLURE Combo 3 sản phẩm: Phấn phủ làm sáng  | `YOLO_BBOX` | `person` | #6 | **#5** | 181.1 |
| 19 | `LIPSTICK` | Bút kẻ mắt dạng lỏng FOCALLURE 2 đầu trong 1 k | `YOLO_BBOX` | `person` | #5 | **#5** | 183.6 |
| 20 | `SKINCARE` | Miếng dán mụn FOCALLURE 2g tái tạo chăm sóc da | `YOLO_BBOX` | `person` | #34 | **#9** | 168.2 |
| 21 | `SKINCARE` | Kem dưỡng giảm mụn nhanh 8 giờ La Roche-Posay  | `FULL_IMAGE_FALLBACK` | `—` | #3 | **#3** | 184.5 |
| 22 | `SKINCARE` | Kem Giúp Phục Hồi Đa Năng & Dưỡng Ẩm La Roche- | `YOLO_BBOX` | `person` | #9 | **#5** | 190.3 |
| 23 | `SKINCARE` | Kem dưỡng giảm mụn nhanh 8 giờ La Roche-Posay  | `YOLO_BBOX` | `toothbrush` | #32 | **#11** | 173.4 |
| 24 | `SKINCARE` | Gel rửa mặt sạch sâu giảm mụn cho da dầu mụn n | `YOLO_BBOX` | `bottle` | #8 | **#5** | 180.6 |
| 25 | `SKINCARE` | [VB HO Hyalu] Bộ Kem Giúp Phục Hồi Đa Năng & D | `YOLO_BBOX` | `person` | #1 | **#1** | 186.5 |
| 26 | `SKINCARE` | Nước tẩy trang làm sạch dành cho da dầu nhạy c | `FULL_IMAGE_FALLBACK` | `—` | #2 | **#2** | 194.4 |
| 27 | `SKINCARE` | Kem Giúp Phục Hồi Đa Năng & Dưỡng Ẩm La Roche- | `YOLO_BBOX` | `person` | #10 | **#5** | 179.9 |
| 28 | `SKINCARE` | [FS] Bộ đôi sạch sâu giảm mụn nhanh sau 8H La  | `YOLO_BBOX` | `toothbrush` | #29 | **#8** | 176.8 |
| 29 | `SKINCARE` | [FS] Bộ đôi dưỡng ẩm giúp phục hồi Cicaplast B | `YOLO_BBOX` | `person` | #2 | **#2** | 178.2 |
| 30 | `SKINCARE` | Gel rửa mặt sạch sâu giảm mụn cho da dầu mụn n | `FULL_IMAGE_FALLBACK` | `—` | #7 | **#6** | 186.2 |
