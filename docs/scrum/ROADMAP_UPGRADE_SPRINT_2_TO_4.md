# Kiến Trúc Nâng Tầm & Lộ Trình Sprint 2 → 4 (DACN2 Intelligent Marketplace)

**Ngày chốt:** 18/11/2026 (Phiên thiết kế `/grill-me` căn cứ Thông báo `93SE/TB-KHMT` Khoa KHMT VKU & `DE_CUONG_CHI_TIET_DACN2.md`)  
**Quyết định liên quan:** `D-036` → `D-040` tại [DECISIONS.md](../product/DECISIONS.md).

---

## 1. Bốn Mũi Nhọn Khoa Học & Công Nghệ ("Vũ Khí Bảo Vệ Đồ Án")

| Định hướng Khoa KHMT (`93SE/TB-KHMT`) | Mô-đun triển khai trên sàn DACN2 | Công nghệ & Toán học cốt lõi |
|---|---|---|
| **1. Nhận dạng đối tượng & Trích chọn đặc trưng (Computer Vision)** | **Tìm kiếm Hình ảnh 2 bước kiểu Shopee / Google Lens (`Visual Search`)** | `YOLOv8n` tự khoanh cắt món hàng bỏ nền nhiễu → `CLIP` trích vector 512 chiều → `MongoDB Atlas Hybrid Vector Search` (`$vectorSearch` HNSW + lọc ngành/giá). |
| **2. Xử lý ngôn ngữ tự nhiên & Mô hình ngôn ngữ lớn (NLP & LLM)** | **Trái tim Đa nhiệm `BamiBERT` + `AI Harness 7 Lớp`** | 1 lượt chạy `BamiBERT` giải quyết đồng thời: (a) ABSA 17 khía cạnh, (b) Vector `768 chiều` bắt seeding trùng ý, (c) kiểm tra khen rỗng/lệch sao, (d) `Spam Probe Head` học trên `ViSpamReviews v2`. |
| **3. Các bài toán tối ưu hóa & Xác suất thống kê** | **Chấm điểm Uy tín Quốc tế + Tối ưu Nhập kho theo Cảm xúc** | • Điểm Sao Thực: **Bayesian Shrinkage + Exponential Time-Decay** (Trustpilot/Amazon).<br/>• Biểu đồ Radar 17 khía cạnh: **`Wilson Score Lower Bound`** ($95\%$).<br/>• Kho SKU: Dự báo `Days-to-Stockout` & lượng nhập tối ưu từ `Sales Velocity` + $\Delta\text{Sentiment}$. |
| **4. Công nghệ phần mềm thông minh & AI trong TMĐT** | **Vòng lặp Tự chữa lành + `Actionable Seller Agent` + Logistics `Goong Map`** | • **Khiên nhắc chọn đúng Size/Loại da** ngay lúc khách bấm SKU + **`AI Listing Doctor`** sửa mô tả 1 chạm.<br/>• **`Actionable Seller Agent`** sinh **Thẻ Đề xuất Hành động** chờ Chủ shop phê duyệt.<br/>• **`Goong.io` (`vehicle=bike`)** + **`VNPay Sandbox` (`HMAC-SHA512`)**. |

---

## 2. Công Thức Toán Học Chuẩn Quốc Tế (Dùng cho Chương 2 & Chương 4 Báo Cáo)

1. **Trọng số Tin cậy từng đánh giá ($c_i \in [0, 1]$ — Học máy trên `ViSpamReviews v2` + `BamiBERT`):**
   $$c_i = 1 - \hat{p}_{\text{spam}, i}$$
2. **Điểm Sao Thực Chống Thao Túng (`Trustpilot / Amazon Formula`):**
   $$R_{\text{Trust}} = \frac{C \cdot m + \sum_{i=1}^{n} R_i \cdot w_i \cdot c_i}{C + \sum_{i=1}^{n} w_i \cdot c_i}, \quad w_i = e^{-\lambda (t_{\text{now}} - t_i)}$$
3. **Điểm từng cạnh trên Biểu đồ Radar 17 Khía cạnh (`Wilson Score Lower Bound`, $z = 1.96$):**
   $$\text{Score}_{\text{Wilson}, k} = \frac{\hat{p}_k + \frac{z^2}{2v_k} - z\sqrt{\frac{\hat{p}_k(1-\hat{p}_k)}{v_k} + \frac{z^2}{4v_k^2}}}{1 + \frac{z^2}{v_k}}, \quad v_k = \sum_{i \in M_k} c_i$$
4. **Phí vận chuyển 2 kênh chuẩn Shopee + `Goong Map` (`D-039`):**
   - **Tiêu chuẩn toàn quốc (`SPX Express` — Bảng 63 Tỉnh / 3 Miền):** `0–1.000g` đầu: Nội tỉnh `18.000đ`, Nội miền `22.000đ`, Liên miền `27.000đ`; mỗi `500g` tiếp theo cộng `+2.500đ` (Nội tỉnh/miền) hoặc `+5.000đ` (Liên miền); hỗ trợ quy đổi thể tích $\frac{D \times R \times C}{6000}$.
   - **Hỏa tốc 2 Giờ nội thành (`SPX Instant` — Đo km xe máy `Goong Distance Matrix` khi $\le 25\text{ km}$ cùng Tỉnh):** `2 km` đầu `16.000đ` + `4.000đ / km` tiếp theo.

---

## 3. Lộ Trình 3 Sprint Cuốn Chiếu (18/11 – 29/11/2026)

### Sprint 2 (18/11 – 21/11): Giao Dịch Đa Shop, `Goong Map`, `VNPay Sandbox` & Đánh Giá Nối `BamiBERT / TrustScore`
- **Mục tiêu:** Khơi thông dòng chảy đơn hàng thật → đánh giá thật → điểm uy tín thật trên toàn sàn.
- **Phân bổ 10 Tasks cân bằng (`DAC-11` → `DAC-20`):**
  1. **Nền móng (`DAC-11` — 4h):** 4 Mongoose Schemas (`carts`, `checkout_sessions`, `orders`, `reviews`), từ điển 63 Tỉnh – 3 Miền & hợp đồng OpenAPI Sprint 2.
  2. **Nhánh Tâm (`TV1` — 18h: `DAC-12, DAC-13, DAC-14`):** Backend Giỏ hàng + Tính cước Shopee 2 kênh & `Goong Distance Matrix` (`DAC-12`) · Checkout tách đơn + `VNPay Sandbox` (`HMAC-SHA512`, retry `D-021`, khóa `D-022`) & máy trạng thái đơn (`DAC-13`) · Giao diện Web Chủ shop `/seller` quản lý & duyệt đơn (`DAC-14`).
  3. **Nhánh Nguyên (`TV2` — 18h: `DAC-15, DAC-16, DAC-17`):** Web Buyer Giỏ hàng & Checkout chọn địa chỉ `Goong Autocomplete/GPS` (`DAC-15`) · Web Buyer Theo dõi đơn có Bản đồ `Goong Polyline` + Form Viết/Sửa đánh giá 1 lần (`DAC-16`) · Đồng bộ luồng Giỏ hàng, Checkout GPS, Đơn mua & Đánh giá lên App Mobile Android/iOS Expo (`DAC-17`).
  4. **Nhánh Nghĩa (`TV3` — 16h: `DAC-18, DAC-19, DAC-20`):** FastAPI `BamiBERT` Đa nhiệm + `Spam Probe Head` + Vector `768d` đo trùng ý tính trọng số $c_i$ (`DAC-18`) · Backend NestJS `/api/v1/reviews` kiểm tra đơn `COMPLETED`, khóa `editCount <= 1` & tính công thức `Trustpilot Bayesian Time-Decay` + `Wilson Score 95%` (`DAC-19`) · Component Web `ProductTrustRadarCard` hiển thị Huy hiệu `AI Trust Score`, Biểu đồ Radar 17 khía cạnh & Tab lọc bình luận Nghi vấn (`DAC-20`).

### Sprint 3 (22/11 – 25/11): `Visual Search` 2 Bước, Bàn Cân Đối Đầu & Khiên Cảnh Báo Chọn SKU
- **Mục tiêu:** Đột phá trải nghiệm mua sắm thông minh đa phương thức trên cả Website & App Android/iOS.
- **Hạng mục chính:**
  1. Pipeline **`YOLOv8n` khoanh cắt vật thể → `CLIP` Vector 512d → `MongoDB Atlas Hybrid Vector Search`** (hỗ trợ cả tải ảnh + gõ kèm điều kiện chữ/giá).
  2. **Bàn cân AI Đối đầu Sản phẩm (2–3 mẫu):** Vẽ biểu đồ Radar chồng lớp 17 khía cạnh + so sánh `AI Trust Score` + tóm tắt tư vấn từ `AI Harness`.
  3. **Khiên nhắc chọn đúng Size / Loại da (`Smart Fit/Skin Shield`):** Tự động cảnh báo ngay dưới nút chọn biến thể SKU dựa trên phân tích lỗi thực tế từ người mua trước.

### Sprint 4 (26/11 – 29/11): Tối Ưu Nhập Kho, `AI Listing Doctor`, `Actionable Seller Agent` & Kiểm Toán CSV/Admin
- **Mục tiêu:** Khép kín vòng lặp vận hành thông minh cho Chủ shop & Quản trị viên trước hạn nộp `30/11`.
- **Hạng mục chính:**
  1. **Bài toán Tối ưu Nhập kho theo Cảm xúc:** Dự báo `Days-to-Stockout` và đề xuất số lượng nhập hàng tối ưu / cắt lỗ theo từng SKU.
  2. **`AI Listing Doctor` & `Actionable Seller Agent`:** Tự phát hiện điểm nghẽn mô tả/bảng size, sinh **Thẻ Đề xuất Hành động (`Action Proposal Cards`)** (cập nhật mô tả, tung khuyến mãi xả tồn, gom duyệt nháp trả lời review khẩn cấp) thực thi 1 chạm.
  3. **Phòng Kiểm toán CSV Độc lập (`/audit-csv`) & Trang Admin (`/admin`):** Tải file CSV ngoài sàn xuất báo cáo khám bệnh sản phẩm (phục vụ khảo sát 3–5 chủ shop thật viết Chương 7) + Admin kiểm duyệt đánh giá nghi vấn.
