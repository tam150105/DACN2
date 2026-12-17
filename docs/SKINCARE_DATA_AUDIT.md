# Kiểm tra dữ liệu skincare — 20/10/2026

**Cập nhật:** điều tra tiếp theo tại `docs/SKINCARE_LABEL_FINDINGS.md` đã suy ra ánh xạ số từ đối chiếu điểm nguồn: 0 positive, 1 negative, 2 neutral. Các dòng "chưa xác minh mapping" dưới đây phản ánh thời điểm audit cấu trúc ban đầu; provenance gán điểm vẫn chưa được xác nhận.

Chạy lại: `python -X utf8 -m ai.audit_skincare`. Báo cáo máy đọc: `artifacts/skincare_audit.json`.
Đây là audit cấu trúc/văn bản; chưa kiểm định nhãn thủ công, nguồn gán nhãn, giấy phép hay gần trùng. Không sửa dữ liệu và không huấn luyện.

## Các file tải về

| Tập | Số dòng | Văn bản khác nhau sau chuẩn hóa |
|---|---:|---:|
| raw_source/reviews_final_cleaned.csv | 834251 | 824459 |
| absa/train_3class_balanced.csv | 203416 | 173361 |
| absa/val_3class_balanced.csv | 316505 | 123185 |
| tests/absa/test_3class_balanced.csv | 316568 | 123184 |

Chuẩn hóa để so trùng: Unicode NFC, casefold, gộp khoảng trắng. Số lượng này khác phép đếm chỉ strip đầu/cuối trước đó. Các file có thể chứa các bản biểu diễn của cùng review, không cộng raw và ABSA thành tổng review.

## Mã hóa

Cả bốn CSV đọc được bằng UTF-8 strict. Các dòng đầu train/validation tương ứng ảnh Excel có tiếng Việt bình thường trong file. Excel mở trực tiếp đã giải mã sai; nên nhập qua Data → From Text/CSV → File Origin 65001 UTF-8, delimiter comma. Chưa cần chuyển mã hay ghi đè nguồn.

UTF-8 hợp lệ không chứng minh mọi dòng sạch: validation có 4 dòng chứa ký tự thay thế U+FFFD. Heuristic nghi mojibake cần xem thủ công vì cũng có thể khớp chữ hợp lệ; chưa tự sửa hàng loạt.

## Trùng và mâu thuẫn

| Cặp tập | Văn bản chuẩn hóa chung |
|---|---:|
| train–validation | 30 |
| train–test | 32 |
| validation–test | 15 |

Không cộng các giao trên thành số review duy nhất. Văn bản trùng có thể là lời đánh giá ngắn phổ biến, chưa chứng minh sao chép hay cùng người dùng. Cần xử lý để bảo vệ đánh giá. Trong từng tập có 13/1/3 cặp văn bản–khía cạnh mang nhiều nhãn lần lượt ở train/validation/test; cần rà và không chọn nhãn tùy tiện.

## Bộ nhãn

ABSA có ba cột content/aspect/label và ba khía cạnh product_quality/service/delivery. Nhãn số 0/1/2 giữ nguyên, CHƯA xác minh ánh xạ sang sentiment. Không dùng ánh xạ từ bộ son hoặc suy từ số sao.

| Nhãn số | Train | Validation | Test |
|---|---:|---:|---:|
| 0 | 113337 | 297259 | 297243 |
| 1 | 52300 | 11180 | 11153 |
| 2 | 37779 | 8066 | 8172 |

Tên balanced không đảm bảo cân bằng trong file hiện tại. Nhãn 0 chiếm gần 94% validation/test. Các mẫu đầu validation có nhận xét chưa dùng sản phẩm nhưng được tạo nhiều cặp khía cạnh cùng nhãn 0; cần xác minh cơ chế gán nhãn và cách xử lý không đề cập trước khi tương thích đầu bốn lớp của BamiBERT.

## Bước tiếp theo

1. Xác minh giấy phép, nguồn/cách gán nhãn và label mapping từ tài liệu hoặc tác giả; chưa xác nhận các nhãn là gold.
2. Kiểm tra mẫu phân tầng theo aspect và nhãn, đặc biệt trường hợp không đề cập, chưa sử dụng và review nhiều cảm xúc.
3. Rà gần trùng, quan hệ review/product giữa các tập; bảo vệ holdout trước mọi huấn luyện. Giữ file gốc nguyên trạng và truy vết mọi bản dẫn xuất.
4. Chỉ ánh xạ các khía cạnh tương đương có bằng chứng; thiếu nhãn không tự thành not_mentioned. Không đồng nhất product_quality với hiệu quả, kích ứng hoặc kết cấu riêng.
5. Đánh giá độc lập trên review tiếng Việt gán tay trước khi quyết định fine-tune.
