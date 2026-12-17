# Hướng dẫn Gán nhãn Độc lập cho Khía cạnh `service_combined` (2026-11-15)

## 1. Mục đích
Tài liệu này quy định tiêu chuẩn gán nhãn thống nhất cho khía cạnh **`service_combined`** (index `5` trong vector 17 khía cạnh ABSA) trên tập đánh giá độc lập (`service_combined_indep_eval_20261115`). Mục tiêu là chấm công bằng cả **checkpoint baseline** (`low_lr3e6_e3_retry2_v4`, epoch 2) và **checkpoint 50k** (`skincare50k_v2_single_lr3e6_e2_seed42_20261112`, epoch 2) trên các nhóm câu dịch vụ dễ gây nhầm lẫn mà tập validation hiện tại của `vicloabsa` có số mẫu quá ít (đặc biệt lớp `neutral` chỉ có 6 mẫu).

---

## 2. Phạm vi của Khía cạnh `service_combined`
Khía cạnh `service_combined` bao gồm **toàn bộ trải nghiệm dịch vụ của người bán và vận chuyển đơn hàng**, cụ thể:
1. **Giao nhận & vận chuyển (`shipping / delivery`)**: tốc độ chuẩn bị hàng, tốc độ giao hàng, giao đúng hẹn/trễ hẹn, thái độ và cách làm việc của shipper.
2. **Đóng gói & bảo quản khi gửi hàng (`packaging`)**: bọc chống sốc, hộp carton, băng keo, tình trạng kiện hàng khi nhận (nguyên vẹn hay móp méo, rách, bung nắp do đóng gói sơ sài).
3. **Tư vấn & chăm sóc khách hàng (`customer support`)**: thái độ nhân viên/shop, tốc độ trả lời tin nhắn, sự nhiệt tình tư vấn, lời cảm ơn hoặc quà tặng kèm từ shop.
4. **Thực hiện đơn hàng & xử lý sự cố sau bán (`order fulfillment & recovery`)**: giao đúng/đủ mẫu mã, số lượng, quà tặng đã cam kết; cách shop phản hồi, xin lỗi, gửi bù, đổi trả hoặc hoàn tiền khi xảy ra sự cố (giao thiếu, giao nhầm, hàng lỗi).

> **Ranh giới loại trừ (`0 = not_mentioned`)**:
> - Chỉ nhận xét về bản thân sản phẩm (chất liệu, kiểu dáng, kích cỡ, độ bền, công dụng, giá tiền) mà **không nhắc tới** việc giao hàng, đóng gói, tư vấn, thực hiện đơn hay xử lý đổi trả của shop.
> - Câu chỉ nói "mua lại lần thứ 4", "sẽ ủng hộ tiếp", hoặc "tự mình chọn nhầm size rồi gửi lại" mà không đánh giá quy trình/thái độ dịch vụ hay vận chuyển.

---

## 3. Quy tắc Gán 4 Nhãn (`0`, `1`, `2`, `3`) theo Từng Nhóm Tình huống

### Nhãn `3` — `positive` (Khen dịch vụ / Xử lý sự cố thỏa đáng)
Gán `3` khi đánh giá tổng thể về `service_combined` mang sắc thái **tích cực rõ ràng**:
- **Khen trực tiếp dịch vụ (`praise_service`)**:
  - Khen giao hàng nhanh, chuẩn bị hàng nhanh, đóng gói cẩn thận/chắc chắn/chuyên nghiệp, tư vấn nhiệt tình, shipper thân thiện.
  - Khen thực hiện đơn hàng chuẩn xác kèm thiện cảm với shop (ví dụ: *"Giao hàng đúng theo yêu cầu, đủ số lượng, cảm ơn shop"*).
- **Giao thiếu/nhầm/sự cố nhưng xử lý tốt và khách hài lòng (`recovery_resolution -> positive`)**:
  - Ban đầu đơn hàng có sự cố (giao thiếu quà/hàng, giao nhầm mẫu, lỗi vận chuyển) **nhưng** shop đã phản hồi nhanh, xin lỗi lịch sự, gửi bù hoặc hoàn tiền nhanh chóng **và** người mua kết luận bằng thái độ hài lòng/khen cách xử lý (ví dụ: *"Shop giao thiếu hàng nhưng đã phản hồi và bổ sung đủ, hỗ trợ rất nhiệt tình, cực kỳ hài lòng"*).

### Nhãn `1` — `negative` (Chê dịch vụ / Sự cố không được giải quyết thỏa đáng)
Gán `1` khi đánh giá tổng thể về `service_combined` mang sắc thái **tiêu cực rõ ràng**:
- **Chê trực tiếp dịch vụ (`complaint_service`)**:
  - Đóng gói quá sơ sài, cẩu thả, không bọc chống sốc làm móp hộp/bể nắp/đổ hàng.
  - Giao hàng quá lâu gây bức xúc (không có ý thông cảm), hủy đơn tự ý, shipper thái độ lồi lõm/nặng lời/khai gian trạng thái giao hàng.
  - Nhắn tin không trả lời, tư vấn hời hợt, thiếu trách nhiệm.
- **Giao thiếu/sai hàng và xử lý kém hoặc không khắc phục (`recovery_resolution -> negative`)**:
  - Giao sai mẫu, thiếu hàng/quà tặng kèm mà không xin lỗi, đổ lỗi cho khách, quy trình đổi trả rắc rối khiến khách bức xúc bỏ cuộc, hoặc hoàn tiền/xử lý quá chậm làm khách tuyên bố thất vọng/không mua lại.
- **Khen nhẹ 1 vế nhưng chê nặng 1 vế dịch vụ làm trải nghiệm chung tiêu cực**:
  - Ví dụ: *"Giao hàng nhanh nhưng đóng gói quá sơ sài làm vỡ nắp, hoặc shipper thái độ lồi lõm đáng ghét trừ sao"*. Khi lỗi dịch vụ gây hư hại thực tế hoặc bức xúc mạnh, gán `1` (`negative`).

### Nhãn `2` — `neutral` (Ý kiến trái chiều cân bằng / Nhượng bộ thông cảm / Xử lý sự cố mức chấp nhận tạm)
Gán `2` khi câu có đề cập `service_combined` nhưng sắc thái **trung tính, cân bằng giữa khen và chê dịch vụ, hoặc khách chủ động nhượng bộ/thông cảm**:
- **Nhượng bộ / thông cảm cho sự cố khách quan (`mixed_concession -> neutral`)**:
  - Giao hàng chậm/lâu hoặc hộp hơi móp nhẹ **nhưng** người mua nói rõ là thông cảm/chấp nhận được vì dịch bệnh, bão lũ, mưa gió, khoảng cách xa, hoặc đợt sale lớn (ví dụ: *"Giao hàng hơi lâu gần 1 tháng nhưng do dịch nên hoàn toàn thông cảm cho shop"*).
- **Ý kiến trái chiều cân bằng giữa các khía cạnh con của dịch vụ (`mixed_concession -> neutral`)**:
  - Một mặt dịch vụ tốt đi kèm một mặt dịch vụ chưa tốt ở mức độ vừa phải, không gây bức xúc nặng (ví dụ: *"Đóng gói rất cẩn thận nhưng giao hàng hơi lâu"* hoặc *"Giao hàng nhanh nhưng đóng gói hơi sơ sài một chút, may không sao"*).
- **Sự cố giao thiếu/sai được ghi nhận hoặc xử lý ở mức tạm chấp nhận (`recovery_resolution -> neutral`)**:
  - Shop giao thiếu/sai hàng, đã xin lỗi hoặc hứa gửi bù/hoàn tiền, người mua ghi nhận trung tính hoặc tạm chấp nhận dùng mà không khen ngợi cũng không tỏ ra bức xúc gay gắt (ví dụ: *"Shop giao thiếu hàng nhưng đã giải quyết và giao bù nên tạm đánh giá 4 sao"*, *"Giao sai màu nhưng thôi mình dùng tạm vậy, mong shop chú ý hơn"*).

> **Lưu ý quan trọng tránh nhiễu chéo khía cạnh (Cross-aspect leakage)**:
> - **Không** lấy lời khen chất lượng sản phẩm (*"áo đẹp, vải mát"*) bù trừ cho lời chê dịch vụ (*"giao hàng quá lâu, đóng gói cẩu thả"*) để gán `neutral`. Nếu phần dịch vụ chỉ có chê (mà không có lời thông cảm hay khen vế dịch vụ khác), `service_combined` phải là `1` (`negative`).
> - Ngược lại, nếu khách nói *"không có hình ảnh/video mong shop thông cảm, còn giao hàng nhanh đóng gói kỹ"* thì từ *"thông cảm"* là lời xin lỗi của người mua vì không chụp ảnh, không phải chê dịch vụ -> `service_combined` là `3` (`positive`).

### Nhãn `0` — `not_mentioned` (Không đề cập dịch vụ)
Gán `0` khi toàn bộ câu chỉ đánh giá sản phẩm (màu sắc, chất liệu, form dáng, kích cỡ, giá cả) mà không có bất kỳ thông tin nào về giao nhận, đóng gói, tư vấn hay xử lý đơn hàng.

---

## 4. Cấu trúc Tập Đánh giá Độc lập (`120` mẫu phân tầng)
Tập đánh giá gồm **120 câu review ứng viên chưa từng xuất hiện** trong `train.jsonl`, `validation.jsonl`, hay `test.jsonl` của snapshot 50k v2 (kiểm tra trùng khớp tuyệt đối bằng SHA-256 và kiểm tra gần trùng ở ngưỡng Token Jaccard ≥ 0,90 trên 163.163 dòng của snapshot). Kiểm tra này không chứng minh tính độc lập với mọi phiên bản dữ liệu khác. Nhãn trong JSONL là nhãn đề xuất của trợ lý, **chưa phải nhãn chuẩn do người xác nhận**. Bảng CSV ẩn nhãn đề xuất để người duyệt gán độc lập; cần điền đủ 120 nhãn trước khi dùng F1 để quyết định checkpoint. Mẫu được chọn có chủ đích theo tầng và lớp, nên F1 chỉ phản ánh bộ thử thách này, không ước lượng hiệu năng trên phân bố review thực tế. Các tầng:

| Tầng (`stratum`) | Số mẫu | Mục tiêu kiểm thử | Phân bố nhãn kỳ vọng |
|---|---:|---|---|
| `praise_service` | 25 | Độ nhạy và độ chính xác khi nhận diện lời khen giao hàng, đóng gói, tư vấn, giao đúng yêu cầu | Chủ yếu `3 (positive)` |
| `complaint_service` | 25 | Nhận diện lời chê đóng gói sơ sài, giao chậm gây bức xúc, thái độ shipper kém, CSKH tệ | Chủ yếu `1 (negative)` |
| `recovery_resolution` | 25 | Phân biệt kết cục sau sự cố giao thiếu/nhầm: xử lý tốt (`3`), ghi nhận trung tính/tạm nhận (`2`), xử lý kém/không bù (`1`) | Đa dạng `1`, `2`, `3` |
| `mixed_concession` | 25 | Kiểm tra trường hợp giao lâu do dịch/bão/sale được thông cảm, hoặc đóng gói kỹ nhưng giao chậm (`2`) | Chủ yếu `2 (neutral)` |
| `not_mentioned_control` | 20 | Kiểm soát false-positive khi câu có cảm xúc mạnh (khen/chê sản phẩm) nhưng không nói về dịch vụ | `0 (not_mentioned)` |
