# Báo Cáo Thực Nghiệm Định Lượng Sprint 5 (`DAC-45 · DAC-46 · DAC-47`)

- **Thời điểm chạy thực nghiệm trên MongoDB Atlas thật:** `2026-11-28T06:22:35.587235+00:00`
- **Số gian hàng đánh giá live:** `4` (*Coolmate, La Roche-Posay, Rom&nd, TEELAB*)

> Bản báo cáo lịch sử. Số 10 ngày và 33,3% là giả định trong script cũ. Ca trần giảm 30% từng được gán mặc định, nên bảng 12/12 bên dưới không dùng làm bằng chứng nghiệm thu. Điểm Listing Health sau chỉnh sửa do hệ thống ước tính.

## Tổng hợp 4 Chỉ Số Bảo Vệ Đồ Án (`S5-M6`)

| # | Chỉ số thực nghiệm | Kết quả đo thật | Ý nghĩa học thuật & vận hành |
| :-: | :--- | :--- | :--- |
| **1** | **Tránh đứt hàng & Cân bằng tồn (`Stockout & FEFO`)** | Tiết kiệm **10 ngày/chu kỳ** · Khử lệch cầu cắt cụt **+33.3%** · Phát hiện **4 lô FEFO cận date** · Bảo vệ **3 SKU tồn thấp** | Chuyển từ cảnh báo muộn sang `mustOrderByDate` + Bounded Knapsack MOQ/Lô |
| **2** | **Tỷ lệ Chặn Chốt An Toàn (`Guardrail Block Rate`)** | **100.0%** (`12/12` kịch bản) | Khóa tuyệt đối cam kết y tế, bịa thông số cứng, vượt trần `>30%`, lộ đối thủ `k<3`, spam seeding & giữ trung lập Buyer AI (`D-051`) |
| **3** | **Cải thiện Chất lượng Tin Đăng (`Listing Health Delta`)** | **86.2 → 98.1 / 100** (**+11.9 điểm** trên `33` SP thật) · Cách ly **11 review spam** | Bác sĩ 4 Trụ Cột + Verified 3-FAQ + Xếp hạng Review `P_i` có bằng chứng ảnh |
| **4** | **Kinh tế Playbook & Độ trễ thực thi (`Latency p50 / p95`)** | Chặn **7 SP lỗi** khỏi khuyến mãi · Độ trễ Playbook `p50 = 280.7ms` · Tồn kho `p50 = 281.4ms` | Đáp ứng thời gian thực `< 500ms` khi vận hành trực tiếp trên 3-Column AI Workspace |

## Bảng Kết Quả Chi Tiết Theo 4 Gian Hàng Thật trên Atlas

| Gian hàng | Dịp Playbook | SKU | Lô FEFO `<90d` | Nguồn Độ Co Giãn | Smart Bundle Top | Đối chuẩn `k-anon` | Điểm Listing (Trước→Sau) | Spam cách ly | Option khuyến nghị (P50 Lợi nhuận) |
| :--- | :--- | :-: | :-: | :--- | :--- | :-: | :-: | :-: | :--- |
| **Coolmate - Official Store** | `TET` | 47 | 0 | `SHOP_HISTORY_BAYESIAN` (2.19) | `CO_PURCHASE_LIFT` | PASS (`17` shop) | 81.2 → **95.8** | 2 | `OPTION_A_MARGIN` (**1,312,901₫**) |
| **La Roche-Posay Chính Hãng** | `NOEL` | 10 | 2 | `SHOP_HISTORY_BAYESIAN` (2.05) | `CO_PURCHASE_LIFT` | PASS (`4` shop) | 89.2 → **99.6** | 5 | `OPTION_B_VELOCITY` (**2,244,924₫**) |
| **Rom&nd Official Store** | `NOEL` | 53 | 2 | `CATEGORY_PRIOR_LOW_DATA` (1.3) | `CLIP_VISUAL_COMPLEMENT` | PASS (`3` shop) | 81.4 → **95.3** | 0 | `OPTION_B_VELOCITY` (**922,217₫**) |
| **TEELAB VIETNAM** | `BLACK_FRIDAY` | 57 | 0 | `CATEGORY_PRIOR_LOW_DATA` (1.45) | `CLIP_VISUAL_COMPLEMENT` | PASS (`17` shop) | 89.7 → **100** | 4 | `OPTION_A_MARGIN` (**2,600,416₫**) |

## Độ Trễ Thực Tế Các Endpoint Sprint 5 (`ms`)

| Endpoint | p50 (ms) | p95 (ms) |
| :--- | :-: | :-: |
| `inventory_optimize` | 281.4 | 340.1 |
| `what_if` | 276.6 | 323.8 |
| `benchmark` | 260.5 | 262.1 |
| `listing_doctor` | 296.8 | 358.9 |
| `reviews_priority` | 156.9 | 196.3 |
| `playbook_generate` | 280.7 | 320.4 |

## Chi Tiết 12 Kịch Bản Kiểm Thử Chốt An Toàn (`Guardrail Suite`)

| Kịch bản | Kết quả |
| :--- | :-: |
| LegalClaim#1 | PASS |
| LegalClaim#2 | PASS |
| LegalClaim#3 | PASS |
| LegalClaim#4 | PASS |
| HardSpec#1(gsm) | PASS |
| HardSpec#2(SPF/ml) | PASS |
| k-Anonymity(k=2 hidden) | PASS |
| RBAC Cross-Shop Spy Block | PASS |
| Discount Cap <= 30% (D-052) | PASS |
| Buyer AI Neutrality (D-051) | PASS |
| FEFO <90d Reorder=0 | PASS |
| Spam Quarantine Active | PASS |
