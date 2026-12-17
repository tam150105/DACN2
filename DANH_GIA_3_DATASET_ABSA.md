# Đánh giá ba nguồn ABSA — 08/10/2026

Đã đọc file FashionReviews.csv (revision 60abb1cef934cb248b88a2ce4c99bb1ea3129c92), ViCloABSA.zip từ kho tác giả và ba CSV train/val/test son môi. Số liệu dưới đây là kết quả kiểm tra cấu trúc/văn bản, không phải kết quả huấn luyện hay đánh giá độ chính xác nhãn thủ công.

## Nguồn và cấu trúc

- FashionReviews: 89.145 dòng; năm cột nhãn chất liệu, kiểu dáng, kích cỡ, giá cả, dịch vụ. 0 không đề cập; 1 tiêu cực; 2 trung lập; 3 tích cực. Có thông tin tăng cường trên dataset card nhưng file chưa có trường truy vết mẫu gốc/biến thể. Pipeline hiện loại 70 dòng nhãn thiếu/không hợp lệ, 134 dòng trùng với mẫu đã gặp và 24 mẫu đại diện của nhóm nhãn mâu thuẫn; còn 88.917 ứng viên train, chưa được kiểm định nhãn hay gần trùng.
- ViCloABSA: 5.000 train, 1.000 dev, 1.000 test. JSON chứa comment và danh sách [start, end, category#sentiment]. Năm category: Material, Design, Price, Service, General. Không có category size riêng. Có 32/5/3 review train/dev/test với nhiều polarity trong cùng category. Phạm vi bài báo là áo thun; nguồn công bố chỉ dùng nghiên cứu, không thương mại.
- Son môi: 12.981 train, 1.623 val, 1.623 test. CSV chứa data và stayingpower, texture, smell, price, others, colour, shipping, packing. Nhãn cảm xúc positive/neutral/negative; ô trống ở category được nguồn gán nhãn biểu thị không đề cập. OTHERS biểu thị spam theo nguồn, không phải cảm xúc hoặc bằng chứng ý đồ giả mạo. Trong file train, PRICE chỉ có 15 negative so với 2.598 positive; cần báo cáo thiếu lớp, không chỉ Accuracy.

## Quy tắc gộp đề xuất

1. Một PhoBERT encoder chung, nhiều đầu phân loại theo khía cạnh. Giữ ngành hàng và nguồn từng mẫu. Ánh xạ Material sang fabric, Price sang price; Design/style_appearance và Service/service_combined cần đối chiếu hướng dẫn trước khi coi là hoàn toàn tương đương.
2. Giữ riêng size_fit (FashionReviews), general_product (ViCloABSA), lipstick_colour, lipstick_texture, smell, staying_power, shipping, packing. Không gộp chất son vào chất vải; không dùng nhãn dịch vụ để tự gán giao hàng/đóng gói.
3. Khía cạnh không có trong bộ nhãn nguồn dùng loss mask (không có giám sát). Phân biệt với not_mentioned của khía cạnh được gán nhãn. Khía cạnh có giám sát có thể dùng bốn lớp not_mentioned/negative/neutral/positive.
4. ViCloABSA chứa nhãn span: giữ nhãn span gốc. Khi chuyển sang nhãn review, category có một polarity duy nhất được dùng; category có nhiều polarity bị mask và ghi báo cáo cho MVP, không chọn polarity tùy tiện hoặc gọi đó là neutral. Có thể xây mô hình span/mixed sau nếu đủ thời gian.
5. OTHERS được giữ trong metadata để truy vết; không dùng như đầu cảm xúc, không tự thay thế mô hình spam riêng. Thiếu nhãn kích ứng/hạn dùng/chính hãng/đúng mô tả riêng; cần gán bổ sung mới tuyên bố đã hỗ trợ đánh giá các khía cạnh này.

## Chia dữ liệu và đánh giá

Giữ split gốc của ViCloABSA/son môi cho thí nghiệm có truy vết; ưu tiên bảo vệ test rồi validation, loại văn bản trùng khỏi train và loại trùng val-test theo quy tắc cố định. Quét trùng xuyên mọi nguồn và gần trùng trước huấn luyện. Bản test được làm sạch khác bản gốc phải công bố số mẫu thay đổi, không so trực tiếp với điểm bài báo như cùng benchmark.

Audit trùng văn bản sau Unicode/case/whitespace normalization: ViCloABSA train-test có 3 chuỗi chung; son môi train-test có 19 chuỗi chung. FashionReviews có 1 chuỗi chung với test ViCloABSA và 1 chuỗi chung với test son môi (không suy ra là hai chuỗi khác nhau). Trùng có thể là review ngắn phổ biến, không chứng minh sao chép hoặc cùng người dùng. Chưa kiểm tra gần trùng và quan hệ tăng cường.

FashionReviews chỉ đưa vào train khi chưa xác minh provenance; không chia ngẫu nhiên 80/10/10 toàn file rồi gọi đó là test chuẩn. Chốt thêm validation/test thật gán tay cho từng ngành. Fine-tune lần 2 chỉ dùng phần train của dữ liệu tự thu thập.

FashionReviews có thể là nguồn chính về số lượng sau audit nhãn, nhưng không mặc định là nguồn chính về độ tin cậy. Khởi đầu sampling cân đối ngành/nguồn để tránh 89K dòng lấn át son môi; tỷ lệ chọn theo validation. So sánh hai bộ nghiên cứu gốc với cấu hình bổ sung FashionReviews trên cùng tập đánh giá. Báo cáo riêng ngành, category và sentiment; Accuracy không đủ.

## Nguồn đối chiếu

- https://huggingface.co/datasets/vinhplaykennen/FashionReviews
- https://github.com/quochungvnu24/ViCloABSA
- https://aclanthology.org/2024.paclic-1.22/
- https://github.com/linh222/Aspect-based-Sentiment-Analysis-for-Vietnamese-Reviews-about-Beauty-Product-on-E-commerce-Websites
- https://aclanthology.org/2022.paclic-1.84/

Audit có thể chạy lại: `python -X utf8 -m ai.audit_absa` (cần các file gốc trong data/raw). Báo cáo số liệu: artifacts/absa_audit.json.
Notebook hiện chỉ chuẩn bị FashionReviews; chưa hỗ trợ gộp ba nguồn hoặc huấn luyện. Cần triển khai adapter và loss mask theo các quy tắc trên trước khi train chung trên Colab.
