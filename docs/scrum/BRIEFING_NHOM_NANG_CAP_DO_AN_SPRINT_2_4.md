# TÀI LIỆU CHIA SẺ NHÓM DACN2 (TÂM, NGUYÊN, NGHĨA)
## Biên Bản Phân Tích & Chốt Chiến Lược Nâng Tầm Đồ Án (Sprint 2 → Sprint 4)

- **Ngày lập:** 18/11/2026
- **Thành viên nhóm:**
  - **TV1 — Tâm (`tampt.23it@vku.udn.vn`)**
  - **TV2 — Nguyên (`nguyennt2.23itb@vku.udn.vn`)**
  - **TV3 — Trần Trung Nghĩa (`nghiatt.23itb@vku.udn.vn`)**
- **Căn cứ:** Thông báo `93SE/TB-KHMT` của Khoa Khoa học Máy tính (VKU) & Đề cương chi tiết `DE_CUONG_CHI_TIET_DACN2.md`.
- **Mục tiêu tài liệu:** Ghi lại đầy đủ toàn bộ quá trình thảo luận, phân tích từng phương án, ví dụ thực tế trên Web/App, công thức toán học chuẩn quốc tế và lộ trình nâng cấp đồ án từ lúc kết thúc Sprint 1 đến hạn nộp `30/11/2026` để cả 3 anh em nắm rõ 100% trước khi bắt tay vào Sprint 2.

---

## PHẦN 1: VẤN ĐỀ ĐẶT RA SAU SPRINT 1 — TẠI SAO CẦN NÂNG TẦM ĐỒ ÁN?

### 1.1. Trăn trở ban đầu
> *"Tôi đang cảm thấy đồ án của tôi hơi tầm thường nhỉ, chỉ mua bán... có ý tưởng nâng cấp gì ở các Sprint sau không?"*

### 1.2. Đánh giá thẳng thắn dưới góc nhìn Hội đồng Khoa KHMT (`93SE/TB-KHMT`)
Cảm giác này **cực kỳ đúng**: nếu chỉ dừng ở đăng hàng – giỏ hàng – đặt đơn thì Hội đồng Khoa KHMT (theo đúng thông báo **`93SE/TB-KHMT`**) sẽ chỉ thấy một web CRUD bán hàng bình thường. **Sprint 1 vừa rồi mới chỉ là móng nhà** để có dữ liệu thật.

Khi rà soát thông báo **`93SE/TB-KHMT`** của Khoa KHMT, các hướng đề tài được Khoa khuyến khích và đánh giá cao gồm:
1. **Các bài toán tối ưu hóa**
2. **Thị giác máy tính — Nhận dạng đối tượng & Các phương pháp trích chọn đặc trưng**
3. **Tối ưu hóa và công nghệ phần mềm thông minh**
4. **Xử lý ngôn ngữ tự nhiên (NLP) và mô hình ngôn ngữ lớn (LLM)**
5. **AI và thương mại điện tử**

Trong khi đó, kho mã nguồn của nhóm đang nắm sẵn **4 "vũ khí" AI rất nặng ký** nhưng chưa được nối thành một câu chuyện khép kín trên sàn mới:
1. **NLP chuyên sâu:** `BamiBERT 17 khía cạnh` đã huấn luyện trên hơn 138.000 review TMĐT tiếng Việt (`Thời trang`, `Son môi`, `Skincare`).
2. **Computer Vision:** Khả năng nhận diện vật thể & trích chọn đặc trưng ảnh.
3. **Agentic Software Engineering:** Bộ khung **AI Harness 7 lớp** + chống bịa đặt/Prompt Injection.
4. **Bài toán Tối ưu & Chống gian lận trong Đề cương:** Phát hiện review nghi vấn/seeding + thuật toán tối ưu cho chủ shop.

---

## PHẦN 2: ĐẶT LÊN BÀN CÂN 3 PHƯƠNG ÁN NÂNG CẤP & VÍ DỤ THỰC TẾ TRÊN WEB/APP

*(Lưu ý thống nhất đầu tiên của nhóm: **Bỏ hoàn toàn phần Thử màu son AR** vì tô môi trên camera dễ bị ảo khi thiếu sáng, không chất bằng AI phân tích dữ liệu thật).*

### 2.1. Phân tích 3 phương án ban đầu

1. **Phương án 1 — Chẩn đoán Da AI (`Skin Lab`) nối thẳng Đánh giá Thật + Trợ lý Chủ shop:**
   - *Ví dụ thực tế:* Khách tải ảnh mặt mộc lên → AI khoanh vùng mụn/nhạy cảm → Đối chiếu với kết quả `BamiBERT 17 khía cạnh` (đã lọc spam) để gợi ý đúng chai Serum không gây kích ứng (`skin_reaction` tích cực 94%).
   - *Hạn chế:* Chỉ phục vụ sâu cho ngành `Skincare`, chưa phủ đều sang `Thời trang` và `Son môi`.

2. **Phương án 2 — "Máy quét Uy tín Chống Seeding (`AI Trust Score`)" + Bàn cân Đối đầu 17 Khía cạnh + Kiểm toán CSV:**
   - *Ví dụ thực tế của Người mua (Bạn Minh tìm mua Áo thun / Mỹ phẩm):*
     - Minh tìm *"Áo thun cotton form rộng"*, thấy **Shop A (4.9★)** và **Shop B (4.7★)**. Ở sàn bình thường, Minh chắc chắn mua nhầm Shop A.
     - Trên Web/App của nhóm, cạnh số sao có **Huy hiệu Độ tin cậy Thực (`AI Trust Score`)**:
       - **Shop A (4.9★ nhưng Độ tin cậy chỉ `62%` — Cảnh báo vàng):** Bấm vào thấy AI bóc tách: *"35% đánh giá có câu chữ rập khuôn và được tạo dồn bất thường trong 10 phút; khách mua thật chê khía cạnh `Chất vải` mỏng nóng tới 30%"*.
       - **Shop B (4.7★ — Độ tin cậy `96%` Xác thực xanh):** *"`Chất vải` được khen dày mát 92%; chỉ bị trừ điểm sao vì đơn vị vận chuyển giao trễ"*.
     - Minh tích chọn cả 2 sản phẩm bấm **"Đặt lên bàn cân AI"** → Màn hình vẽ **Biểu đồ Radar đối đầu trực tiếp từng khía cạnh** (`Chất vải`, `Chuẩn size`, `Thiết kế`, `Giá`, `Giao hàng`) kèm kết luận ngắn gọn giúp Minh chốt đơn trong 10 giây.
   - *Ví dụ thực tế của Chủ shop ngoài đời (Anh Tuấn bán trên Shopee/TikTok):*
     - Vào mục **Phòng Kiểm toán Đánh giá (`/audit-csv`)**, kéo thả file `.csv` xuất từ shop thật lên → Nhận ngay **Báo cáo Khám bệnh Sản phẩm** (tỷ lệ seeding, biểu đồ Radar 17 khía cạnh, lỗi sản phẩm cần sửa với xưởng).

3. **Phương án 3 — Tìm hàng bằng Ảnh chụp màn hình (`Visual Search`) + Bàn cân AI cho Người mua:**
   - *Ví dụ thực tế của Người mua (Bạn Thảo):*
     - Thảo lướt Facebook/TikTok thấy ảnh một chiếc **Áo khoác cardigan** hoặc thỏi **Son kem đỏ đất** rất ưng nhưng không biết tên để tìm.
     - Thảo mở App điện thoại / Web → bấm biểu tượng **Ống kính Tìm bằng ảnh** trên thanh tìm kiếm → tải tấm ảnh chụp màn hình lên.
     - AI quét toàn sàn và trả về **Top 5 sản phẩm có kiểu dáng/màu sắc giống nhất** (93%, 89%...).
     - Ngay tại màn hình kết quả ảnh, Thảo bấm **"Nhờ AI chọn shop đáng mua nhất trong các mẫu giống ảnh này"** → `AI Harness` gom các shop đang bán mẫu đó, so sánh giá bán, khuyến mãi thật và điểm khen/chê `BamiBERT` để Thảo bấm mua luôn.

### 2.2. Quyết định Chiến lược (`D-036`): KẾT HỢP PHƯƠNG ÁN 2 + PHƯƠNG ÁN 3!
Sự kết hợp **Phương án 2 + Phương án 3** là lựa chọn hoàn hảo nhất vì:
1. **Phủ trọn cả 3 ngành hàng (`Thời trang`, `Son môi`, `Skincare`):** Khách chụp màn hình chiếc áo, thỏi son hay lọ serum đều tìm được ngay.
2. **Nối thành 1 mạch nghiệp vụ cực kỳ thuyết phục khi demo bảo vệ:**
   > *Thấy ảnh món đồ ưng ý trên mạng → Tải ảnh lên tìm ra 3–4 shop cùng bán mẫu đó → Bật **Bàn cân Radar 17 khía cạnh + Máy quét AI Trust Score** để vạch mặt shop seeding ảo và chốt mua ở shop uy tín nhất!*
3. **Trúng trọn 4 mũi nhọn trong thông báo `93SE/TB-KHMT` của Khoa KHMT** và giữ nguyên 100% cam kết trong Đề cương.

---

## PHẦN 3: CHỐT KỸ THUẬT MÔ-ĐUN 1 — TÌM KIẾM BẰNG ẢNH (`VISUAL SEARCH`) CHUẨN SHOPEE / GOOGLE LENS (`D-037`)

### 3.1. Tại sao không chỉ ném nguyên bức ảnh vào một model đơn lẻ?
- Nếu chỉ nhờ **Gemini đọc ảnh thành chữ** rồi tìm theo tên sản phẩm: Chậm (2–3 giây), nếu chủ shop đặt tên là *"Basic Tee V01"* (không có chữ *"áo thun trắng"*) thì tìm không ra.
- Nếu chỉ dùng **`DINOv3` thuần ảnh**: Không hiểu được chữ gõ kèm của người mua (*"tìm kiểu giống ảnh này nhưng màu đen"*).
- Nếu ném nguyên tấm ảnh chụp màn hình TikTok thẳng vào **`CLIP`**: Ảnh chụp màn hình luôn dính mặt người mẫu, bàn tay, phông nền quán cà phê và chữ phụ đề TikTok → bị nhiễu nền rất nặng.

### 3.2. Kiến trúc Chuẩn Công nghiệp 2 Bước được chốt (`Detect → Embed → Hybrid Vector Search`)
Áp dụng đúng quy trình của **Shopee Tìm bằng ảnh / Google Lens / Pinterest**:

1. **Bước 1 — Tự động bắt & cắt gọn món hàng (`YOLOv8-nano` siêu nhẹ 6MB, ~30ms trên CPU):**
   - Khách tải tấm ảnh chụp màn hình TikTok lên (trong ảnh có cô mẫu mặc áo cardigan, xách túi, đứng trước quán trà sữa đầy chữ).
   - Mô hình **`YOLOv8n`** tự động nhận diện và **đóng khung vuông trắng quanh đúng chiếc áo** (cắt bỏ 90% nhiễu mặt người, quán trà sữa và chữ TikTok!).
   - Trên giao diện Web/App: Khách nhìn thấy khung vuông bắt trúng chiếc áo (có thể bấm đổi khung nếu trong ảnh có nhiều món đồ).
2. **Bước 2 — Đa phương thức `CLIP` + `MongoDB Atlas Hybrid Vector Search` (`$vectorSearch`):**
   - Tấm ảnh chiếc áo **đã cắt sạch nền** được đưa qua **`CLIP`** để trích xuất **"dấu vân tay số" (vector 512 chiều)**.
   - Hỗ trợ **vừa tải ảnh + vừa gõ chữ đổi ý**: Ví dụ tải ảnh chiếc áo **màu Trắng**, gõ thêm *"Tìm kiểu y hệt ảnh này nhưng **màu Đen**, dưới 250k"*.
   - Truy vấn trực tiếp bằng **`MongoDB Atlas Vector Search` (thuật toán `HNSW`)** ngay trên cụm MongoDB Atlas nhóm đang dùng chung, kết hợp bộ lọc cứng theo ngành (`FASHION` / `LIPSTICK` / `SKINCARE`) và khoảng giá → Không bao giờ tìm son đỏ mà ra nhầm áo màu đỏ!

---

## PHẦN 4: CHỐT KỸ THUẬT MÔ-ĐUN 2 — KẾT HỢP `BAMIBERT` TỰ TRAIN VÀO CHỐNG SEEDING & BỘ CÔNG THỨC QUỐC TẾ (`D-038`)

### 4.1. Câu hỏi quan trọng: *"Có cách nào kết hợp được với model `BamiBERT` đã train không?"*
**Kết hợp được 100% — biến `BamiBERT` thành "Trái tim của cả đồ án"!**
Thay vì phải nạp thêm một model nặng thứ hai tốn gấp đôi RAM, chính model `BamiBERT` (đã học trên >138.000 review TMĐT tiếng Việt tại `apps/ai-service/src/model_absa/service.py`) sẽ gánh luôn cả **Tầng 1 (17 khía cạnh)** lẫn **Tầng 2 (Chống Seeding & Spam)** chỉ trong **1 lượt chạy `encoder` duy nhất**, mà không làm suy giảm dù chỉ 0.01% điểm F1 của 17 khía cạnh:

1. **Đòn 1 — Bắt bài "Khen sáo rỗng / Cày xu" từ chính 17 đầu khía cạnh của `BamiBERT`:**
   - Kẻ seeding chấm **5 sao**, viết câu dài: *"Shop đỉnh của chóp luôn mọi người ơi mua lẹ kẻo hết hàng nha hihi tuyệt vời 100 điểm"*.
   - `BamiBERT` chạy ra thấy **cả 17 khía cạnh thực chất (`chất vải`, `size`, `lên màu`, `cấp ẩm`, `đóng gói`...) đều là `not_mentioned`** (không nhắc được nổi 1 đặc điểm thật nào của món hàng!), hoặc chấm 5 sao nhưng lời văn mang cảm xúc `negative`.
2. **Đòn 2 — Bắt bài "Seeding đổi chữ lách luật" từ Vector `768 chiều` bên trong `BamiBERT`:**
   - Ngay dòng `hidden = self.encoder(**inputs).last_hidden_state[:, 0]` trong `BamiBERT` đã sinh sẵn **vector ngữ nghĩa 768 chiều**.
   - Khi 10 tài khoản ảo cố tình tráo từ (*"Áo vải mát rượi, giao siêu lẹ"* vs *"Chất liệu thoáng mát lắm, ship cực nhanh"*), đo độ tương đồng Cosine trên vector `768 chiều` của `BamiBERT` sẽ báo **giống ý nhau > 92%** → Tóm sống cả ổ seeding theo đàn!
3. **Đòn 3 — Gắn thêm 1 "Đầu dò Spam siêu nhẹ" (`Spam Probe Head` chỉ vài chục KB) lên lưng `BamiBERT`:**
   - Giữ nguyên (đóng băng `freeze`) `encoder` và `17 đầu cảm xúc`.
   - Huấn luyện thêm một lớp phân loại nhỏ (`768 → Spam / Hợp lệ` trên bộ dữ liệu chuẩn **`ViSpamReviews v2`** trong đề cương) kết hợp đặc trưng **Hành vi đơn hàng** (tốc độ từ lúc bấm nhận hàng → đánh giá, và hiện tượng đánh giá dồn dập *Burstiness* trong 15 phút).

### 4.2. Bộ 3 Công thức Toán học Chuẩn Quốc tế (Trustpilot, Amazon, Wilson Score — 0% tự chế số phạt cảm tính!)
Để khi ra Hội đồng không ai bắt bẻ được *"Tại sao lại trừ 40 điểm mà không phải 30 điểm?"*, hệ thống áp dụng **bộ 3 công thức xác suất thống kê chuẩn quốc tế** (dùng trích dẫn thẳng vào Chương 2 & Chương 4 báo cáo):

#### (1) Trọng số Tin cậy của từng đánh giá ($c_i \in [0, 1]$ — Học máy kiểu Amazon ML)
Mô hình phân loại học trực tiếp trọng số tối ưu từ dữ liệu `ViSpamReviews v2` + đặc trưng `BamiBERT` để xuất xác suất nghi vấn $\hat{p}_{\text{spam}, i} \in [0, 1]$. Độ tin cậy của đánh giá thứ $i$ là:
$$c_i = 1 - \hat{p}_{\text{spam}, i}$$
- Đánh giá của khách mua thật có tâm: $\hat{p}_{\text{spam}} = 0.04 \Rightarrow c_i = \mathbf{0.96}$.
- Đánh giá seeding/rác: $\hat{p}_{\text{spam}} = 0.92 \Rightarrow c_i = \mathbf{0.08}$ (gần như bị triệt tiêu khỏi điểm sao, và nếu vượt ngưỡng nghi vấn thì tách sang danh sách Kiểm duyệt kèm lý do minh bạch).

#### (2) Công thức Điểm Sao Thực $1\text{–}5\star$ chuẩn Trustpilot & Amazon (*Bayesian Shrinkage + Exponential Time-Decay*)
Kết hợp 3 yếu tố trong một phương trình duy nhất:
- **Độ tin cậy AI ($c_i$):** Chống seeding làm phồng sao.
- **Độ mới theo thời gian ($w_i = e^{-\lambda (t_{\text{now}} - t_i)}$):** Đánh giá mới gần đây có trọng số cao hơn đánh giá cũ (phản ánh đúng chất lượng lô hàng hiện tại).
- **Neo chuẩn hóa Bayes ($C \cdot m$, chuẩn Trustpilot dùng $C=7, m=3.5\star$):** Chống việc 1 món hàng mới chỉ có đúng 1 đơn 5 sao đã leo lên Top 1 đè bẹp món hàng bán 500 đơn 4.8 sao.

$$R_{\text{Trust}} = \frac{C \cdot m + \sum_{i=1}^{n} R_i \cdot w_i \cdot c_i}{C + \sum_{i=1}^{n} w_i \cdot c_i}$$

#### (3) Công thức tính Điểm từng cạnh trên Biểu đồ Radar 17 Khía cạnh (`Wilson Score Lower Bound` 95%, $z = 1.96$)
Với từng khía cạnh $k$ (như `Chất vải` hay `Không kích ứng`), gọi $\hat{p}_k$ là tỷ lệ khen tích cực có trọng số và $v_k = \sum c_i$ là tổng lượng đánh giá tin cậy nhắc tới khía cạnh đó:

$$\text{Score}_{\text{Wilson}, k} = \frac{\hat{p}_k + \frac{z^2}{2v_k} - z\sqrt{\frac{\hat{p}_k(1-\hat{p}_k)}{v_k} + \frac{z^2}{4v_k^2}}}{1 + \frac{z^2}{v_k}}$$

- *Hiệu quả thực tế:* Nếu Áo A chỉ có `1/1 người khen vải` ($100\%$) thì điểm Wilson chỉ đạt **`20.7%`** (vì quá ít mẫu chưa đáng tin); trong khi Áo B có `48/50 người khen vải` ($96\%$) đạt **`86.5%`** — xếp hạng công bằng tuyệt đối!

---

## PHẦN 5: CHỐT MÔ-ĐUN 3 — BA NÂNG CẤP "HẠNG NẶNG" CHO VẬN HÀNH GIAN HÀNG & NGƯỜI MUA (`D-040`)

Để hệ thống không chỉ thụ động "ngồi đọc lại quá khứ rồi đi xin lỗi", nhóm thống nhất bổ sung **3 vòng lặp thông minh chủ động**:

### 5.1. Bài toán Tối ưu Nhập kho & Cảnh báo Đứt hàng theo Cảm xúc (`Sentiment-Adjusted Inventory Optimization`)
- **Vấn đề thực tế:** Quản lý kho thường chỉ đếm *"tuần trước bán 20 cái thì tuần tới nhập 20 cái"*. Nhưng nếu tuần trước bán 20 cái mà `BamiBERT` phát hiện **tỷ lệ chê `Chất vải` vọt lên 35%**, nhập thêm sẽ ôm hàng chết vốn! Ngược lại mẫu đang bán nhanh + được khen dồn dập thì sắp **đứt hàng (`Stockout`)** ở đúng size `M`.
- **Giải pháp:** Kết hợp **Tốc độ tiêu thụ từng SKU (`Sales Velocity`) + Đà tăng/giảm cảm xúc 17 khía cạnh ($\Delta\text{Sentiment}$)** để tính tự động trên Dashboard Chủ shop:
  1. **Dự báo chính xác còn mấy ngày nữa từng SKU sẽ cháy hàng (`Days-to-Stockout`)**.
  2. **Số lượng tối ưu nên nhập thêm (hoặc cảnh báo dừng nhập cắt lỗ)** cho từng biến thể màu/size.

### 5.2. Vòng lặp Tự chữa lành Sản phẩm: `Khiên Nhắc Chọn SKU` (Người mua) + `AI Listing Doctor` (Chủ shop)
- **Với Người mua (Ngay lúc bấm chọn Size/Phân loại bỏ vào giỏ trên Web/Mobile):**
  - Nếu `BamiBERT` thấy $>25\%$ khách mua trước phản ánh mẫu áo này *"form nhỏ chật vai"* (hoặc kem dưỡng *"hơi bí với da dầu"*), ngay dưới nút chọn `Size M` bật ra **Khiên gợi ý thông minh**:
    > *"🛡️ Gợi ý từ 14 người mua xác thực: Mẫu này phom ôm hơn chuẩn, 78% khách khuyên nên tăng 1 size để mặc thoải mái!"* → Giảm tỷ lệ đổi trả ngay từ gốc.
- **Với Chủ shop (`AI Listing Doctor`):**
  - Hệ thống tự bắt bệnh từ đánh giá và **viết sẵn bản vá mô tả sản phẩm / bảng quy đổi size mới**; Chủ shop chỉ cần bấm **`[Áp dụng sửa mô tả]`** là cập nhật thẳng lên sàn.

### 5.3. `Actionable Seller Agent` (Trợ lý Vận hành Gian hàng có Thẻ Đề xuất Hành động 1 chạm)
- Nâng cấp `AI Harness` nhánh Chủ shop từ "chỉ trả lời miệng" thành **Trợ lý Điều hành có Human-in-the-loop**:
  - Chủ shop yêu cầu: *"Lập phương án đẩy các mẫu đang tồn kho cao nhưng chất lượng tốt giúp tôi"*.
  - Agent tự tra tồn kho + tra điểm `Wilson Radar` → Tìm ra thỏi *Son #02 tồn 60 cây nhưng được khen lên màu chuẩn 92%* → Sinh ra **Thẻ Đề xuất Hành động (`Action Proposal Card`)**:
    1. Soạn sẵn chương trình Flash Combo cập nhật vào `policyAndPromotions`.
    2. Đề xuất điều chỉnh tồn kho / trạng thái ưu tiên.
    3. Gom toàn bộ bản nháp trả lời các đánh giá khẩn cấp trong Hàng đợi Khủng hoảng (`Priority Crisis Queue`).
  - Chủ shop kiểm tra và bấm **`[Phê duyệt thực thi]`** → Hệ thống ghi xuống MongoDB Atlas ngay lập tức!
- Kết hợp **Phòng Kiểm toán CSV Độc lập (`/audit-csv`)** cho phép shop ngoài đời tải file CSV lên khám bệnh sản phẩm và **Trang Admin (`/admin`)** kiểm duyệt các đánh giá bị gắn cờ nghi vấn.

---

## PHẦN 6: CHỐT MÔ-ĐUN 4 — VẬN CHUYỂN 2 KÊNH SHOPEE + BẢN ĐỒ SỐ VIỆT NAM `GOONG MAP API` + `VNPAY SANDBOX` (`D-039`)

Giải quyết dứt điểm phần tính phí vận chuyển và thanh toán cho Giỏ hàng Đa shop (`D-015`, `D-016`, `PD-04`):

### 6.1. Tích hợp Bản đồ số Việt Nam `Goong Map API` (`Goong.io`) & Định vị GPS
- **Lý do chọn `Goong.io`:** Nền tảng bản đồ Việt Nam chính xác tới từng ngõ hẻm/tòa nhà, đăng ký dễ dàng bằng SĐT/email Việt Nam (không vướng thẻ Visa như Google Maps), tặng **\$100 free credit/tháng (~30.000 requests)**, cấu trúc JSON tương thích Google Maps.
- **3 điểm ứng dụng trên Web & Mobile App (`expo-location`):**
  1. **Chọn Địa chỉ Kho (Chủ shop) & Địa chỉ Nhận hàng (Người mua):** Bấm **"📍 Dùng vị trí GPS hiện tại"** hoặc gõ tìm kiếm gợi ý tận hẻm (`Goong Place Autocomplete`), lưu cả Tỉnh/Thành và tọa độ `(lat, lng)`.
  2. **Đo quãng đường chạy xe máy thực tế (`Goong Distance Matrix` với `vehicle=bike`):** Tính chính xác số `km` và số `phút` shipper chạy xe máy từ Kho Shop tới Nhà Khách.
  3. **Bản đồ Theo dõi Đơn hàng (`Order Tracking`):** Khi đơn ở trạng thái `Đang giao`, vẽ trực tiếp **đường lộ trình (`Direction Polyline`) nối từ Ghim Kho Shop → Ghim Nhà Khách** kèm số `km` y hệt màn hình theo dõi đơn của Shopee.

### 6.2. Biểu phí Vận chuyển Shopee 2 Kênh theo từng Shop
Khi khách đặt 1 giỏ hàng có nhiều shop, hệ thống tách đơn từng shop và tính cước theo **2 kênh thực tế của Shopee**:

1. **Kênh 1 — Giao Tiêu chuẩn Toàn quốc (`SPX Express` — Đi qua kho phân loại Tỉnh/Miền):**
   - Tra tự động **Bảng 63 Tỉnh – 3 Miền (`Bắc`, `Trung`, `Nam`)** kết hợp khối lượng tính cước $W = \max\left(\sum \text{weightGrams}, \frac{D \times R \times C}{6000}\right)$:
   | Tuyến vận chuyển (Tỉnh Shop → Tỉnh Khách) | Cước **`0 – 1.000g` (1kg đầu)** | Mỗi **`500g` vượt thêm** (trên 1kg) |
   |---|---|---|
   | **Nội tỉnh (`SAME_PROVINCE`)** | **`18.000đ`** | `+2.500đ / 500g` |
   | **Nội miền (`SAME_REGION`)** | **`22.000đ`** | `+2.500đ / 500g` |
   | **Liên miền (`INTER_REGION`)** | **`27.000đ`** | `+5.000đ / 500g` |

2. **Kênh 2 — Giao Hỏa Tốc 2 Giờ Nội Thành (`SPX Instant` — Đo bằng `km` đường bộ xe máy `Goong Map`):**
   - Chỉ mở khi `Tỉnh Shop === Tỉnh Khách` và quãng đường xe máy `Goong Map` **$\le 25\text{ km}$** (nếu khác tỉnh hoặc $>25\text{ km}$ thì tự động khóa và báo *"Ngoài vùng Hỏa tốc nội thành"*).
   - Công thức cước Hỏa tốc: **`2 km` đầu = `16.000đ`**, mỗi **`1 km` tiếp theo = `+4.000đ/km`** *(ví dụ từ ĐH Việt-Hàn VKU lên Cầu Rồng dài `11.2 km`, dự kiến `22 phút` chạy xe $\Rightarrow$ phí Hỏa tốc = `52.800đ`)*.

### 6.3. Thanh toán `COD` & `VNPay Sandbox` chính thức (`HMAC-SHA512`)
- Hỗ trợ thanh toán **`COD` demo** và cổng **`VNPay Sandbox` chính thức** (ký số chuẩn `HMAC-SHA512`, test bằng thẻ NCB demo của VNPay).
- Đảm bảo đúng quy tắc nghiệp vụ đã chốt:
  - Nếu 1 shop hết hàng khi đặt giỏ chung, vẫn tạo đơn và tính tổng tiền/ship cho các shop còn hàng (`D-014`).
  - Nếu thanh toán `VNPay Sandbox` thất bại/hủy giữa chừng, giữ các đơn đã tạo ở trạng thái **`Chờ thanh toán (`UNPAID`)`** để khách bấm thanh toán lại mà không tạo đơn trùng hay trừ kho 2 lần (`D-021`).
  - Với đơn chọn thanh toán trước qua `VNPay`, Chủ shop chỉ được bấm Xác nhận/Giao hàng sau khi trạng thái thanh toán đã chuyển sang `PAID` (`D-022`).

---

## PHẦN 7: LỘ TRÌNH & PHÂN CÔNG 3 SPRINT CUỐN CHIẾU (18/11 – 29/11/2026)

Để hoàn tất toàn bộ mã nguồn trước hạn nộp **`30/11/2026`** và có thời gian kiểm thử + hoàn thiện Báo cáo 20 trang & Slide tiếng Anh, nhóm chia thành **3 Sprint cuốn chiếu (3–4 ngày/Sprint)**:

### 🚀 Sprint 2 (18/11 – 21/11): Giao Dịch Đa Shop, `Goong Map`, `VNPay` & Đánh Giá Nối `BamiBERT / TrustScore`
- **Mục tiêu Sprint 2:** Khơi thông dòng chảy *Giỏ hàng đa shop → Đặt đơn tách shop (`Goong Map` + `VNPay Sandbox`) → Hoàn tất đơn → Viết/Sửa đánh giá → `BamiBERT` tự động chấm `AI Trust Score` & `Wilson Radar 17 khía cạnh`*.
- **Phân công cân bằng 100% theo 3 lát cắt dọc (~16–18h/người — `DAC-11` → `DAC-20`):**
  - **Nền móng chung (`DAC-11` — 4h):** Khởi tạo 4 Mongoose Schemas (`carts`, `checkout_sessions`, `orders`, `reviews`), từ điển 63 Tỉnh – 3 Miền & hợp đồng OpenAPI Sprint 2.
  - **Tâm (`TV1` — 18h: `DAC-12, DAC-13, DAC-14`):**
    - `DAC-12` (6h): Backend API Giỏ hàng đa shop (`carts`) & Module tính phí ship Shopee 2 kênh (Bảng 63 Tỉnh 3 Miền + gọi `Goong Distance Matrix` chế độ `vehicle=bike` cho Hỏa tốc + trả `Direction Polyline`).
    - `DAC-13` (6h): Backend Checkout tách đơn theo shop (`D-013, D-014`), tích hợp **`VNPay Sandbox` (`HMAC-SHA512`, retry `D-021`, chặn shop xử lý khi `UNPAID` `D-022`)** & máy trạng thái đơn hàng (`PENDING_CONFIRM` → `CONFIRMED` → `SHIPPING` → `COMPLETED` / `AUTO_72H`).
    - `DAC-14` (6h): Giao diện Web Chủ shop (`/seller` — Tab **"Quản lý Đơn hàng"**): xem danh sách đơn của shop, bấm *Xác nhận đơn → Giao hàng*, lọc theo trạng thái thanh toán & thống kê đơn hoàn tất.
  - **Nguyên (`TV2` — 18h: `DAC-15, DAC-16, DAC-17`):**
    - `DAC-15` (6h): Giao diện Người mua trên **Website (`React`)**: Drawer/Trang Giỏ hàng đa shop, màn hình Checkout chọn địa chỉ `Goong Autocomplete / GPS`, chọn kênh vận chuyển (Tiêu chuẩn / Hỏa tốc) & thanh toán `COD / VNPay Sandbox`.
    - `DAC-16` (6h): Giao diện **Theo dõi Đơn hàng & Bản đồ Lộ trình (`Goong Polyline`) + Form Viết/Sửa Đánh giá (tối đa 1 lần)** trên Website (`React`): vẽ tuyến đường Kho Shop → Nhà Khách, nút *Thanh toán lại VNPay / Đã nhận hàng*.
    - `DAC-17` (6h): Đồng bộ luồng **App Mobile Android/iOS (`React Native / Expo`)**: Giỏ hàng, Checkout (lấy GPS qua `expo-location`), Theo dõi đơn hàng & gửi Đánh giá sau mua.
  - **Nghĩa (`TV3` — 16h: `DAC-18, DAC-19, DAC-20`):**
    - `DAC-18` (6h): Nâng cấp `FastAPI` **`BamiBERT` Đa nhiệm + `Spam Probe Head`** (`POST /api/v1/ai/reviews/evaluate`): 1 lượt chạy trả về 17 khía cạnh cảm xúc + vector `768d` đo trùng ý ngữ nghĩa + kiểm tra khen rỗng/mâu thuẫn sao + trọng số tin cậy $c_i = 1 - \hat{p}_{\text{spam}, i}$.
    - `DAC-19` (5h): Backend `NestJS` Module Đánh giá (`/api/v1/reviews`) & **Động cơ Toán học `Trustpilot/Amazon Bayesian Time-Decay` + `Wilson Score 95%`**: kiểm tra quyền đánh giá từ đơn `COMPLETED`, khóa `editCount <= 1` nguyên tử, gọi FastAPI và cập nhật `reviewSummary` + `trustScore`.
    - `DAC-20` (5h): Xây dựng Component UI dùng chung **`ProductTrustRadarCard`** trên Website (`React`): Huy hiệu `AI Trust Score`, Điểm Sao Thực vs Sao Gốc, **Biểu đồ Radar 17 khía cạnh (`Wilson Score`)** và Tab lọc bình luận Xác thực / Nghi vấn kèm lý do minh bạch.

### 🔍 Sprint 3 (22/11 – 25/11): `Visual Search` 2 Bước (`YOLOv8n + CLIP`), Bàn Cân Đối Đầu & Khiên Nhắc Chọn SKU
- **Mục tiêu Sprint 3:** Đột phá trải nghiệm Người mua trên cả Website & App Android/iOS.
- **Phân công dự kiến:**
  - **Nghĩa (`TV3`):** Pipeline `YOLOv8n` tự khoanh cắt vật thể + `CLIP` Vector 512 chiều + `MongoDB Atlas Hybrid Vector Search` (`$vectorSearch` + lọc chữ/giá) & API Khiên phân tích lỗi SKU từ đánh giá.
  - **Nguyên (`TV2`):** Giao diện Ống kính Tìm kiếm bằng Ảnh (hiển thị khung vuông bắt vật thể trên ảnh + gõ chữ kèm ảnh) & **Khiên nhắc chọn đúng Size/Loại da** ngay dưới nút chọn SKU trên **Web & App Mobile**.
  - **Tâm (`TV1`):** Trang **Bàn cân AI Đối đầu Sản phẩm (so sánh 2–3 mẫu)** với Biểu đồ Radar 17 khía cạnh chồng lớp, so sánh `AI Trust Score` và nút nhờ `AI Harness` chốt shop đáng mua nhất.

### 🧠 Sprint 4 (26/11 – 29/11): Tối Ưu Nhập Kho, `AI Listing Doctor`, `Actionable Seller Agent` & Kiểm Toán CSV/Admin
- **Mục tiêu Sprint 4:** Khép kín vòng lặp vận hành thông minh cho Chủ shop & Quản trị viên, nghiệm thu toàn hệ thống.
- **Phân công dự kiến:**
  - **Nghĩa (`TV3`):** Thuật toán **Tối ưu Nhập kho theo Cảm xúc** (`Days-to-Stockout` & lượng nhập tối ưu theo từng SKU) + nâng cấp **`Actionable Seller Agent`** sinh **Thẻ Đề xuất Hành động (`Action Proposal Cards`)** & **`AI Listing Doctor`**.
  - **Tâm (`TV1`):** Giao diện Trung tâm Vận hành Chủ shop mới (`/seller`: Hàng đợi Khủng hoảng, biểu đồ Tối ưu Kho, duyệt 1 chạm `Listing Doctor` & `Action Cards`) + Trang Quản trị viên (`/admin` duyệt cờ nghi vấn).
  - **Nguyên (`TV2`):** **Phòng Kiểm toán CSV Độc lập (`/audit-csv`)** cho shop ngoài đời tải file CSV lên khám bệnh sản phẩm + phối hợp cả nhóm chạy thử nghiệm với 3–5 người dùng thật phục vụ Chương 7 Báo cáo.

---

> **Lưu ý đồng bộ Git cho Tâm & Nguyên trước khi vào Sprint 2:**
> Nhớ chạy `git pull origin main` để nhận bản code Sprint 1 mới nhất (đã loại bỏ hoàn toàn trường `costPrice` và `Lãi gộp` theo quyết định `D-035`, đồng thời đã pass 100% E2E test Backend + Web + 24/24 Pytest AI Harness).
