# PB-14 — Quy tắc nghiệp vụ skincare MVP

Ngày soạn: 15/11/2026. Trạng thái: **dự thảo BA**, chờ PO/nhóm rà. Nguồn quyết định: [D-007/D-008](DECISIONS.md); taxonomy: [skincare-v1](../SKINCARE_ANNOTATION_GUIDE.md). Quy tắc này dùng chung cho [stories](PB-14_SKINCARE_STORIES.md); không thay hướng dẫn nhãn.

| ID | Loại | Quy tắc / nguồn | Hiệu lực và trạng thái |
|---|---|---|---|
| SK-BR-01 | Constraint | Skincare MVP có đúng 8 khía cạnh: `skincare_texture`, `skincare_effectiveness`, `skin_suitability`, `skin_reaction`, `smell`, `price`, `packing`, `shipping`; không dùng `general_product`/`lipstick_texture` thay đầu mới. Nguồn: skincare-v1 | Từ quyết định D-008; dự thảo triển khai |
| SK-BR-02 | Inference | Chỉ đếm khía cạnh có cảm xúc positive/neutral/negative; `not_mentioned` không phải neutral; `-100` là không được giám sát, không được trình bày như dự đoán. Một review có thể góp vào nhiều khía cạnh. Nguồn: skincare-v1 và logic `addAspects` hiện có | Từ skincare-v1; dự thảo tích hợp |
| SK-BR-03 | Constraint | Tổng hợp sản phẩm chỉ dùng review `published` của đúng sản phẩm và analysis cùng `reviewRevision`, `modelVersion`, taxonomy skincare được chọn. Không trộn 13 đầu với 17 đầu hoặc kết quả cũ của review đã sửa. Nguồn: D-008, quy tắc ABSA hiện có | Dự thảo; cần chốt định danh taxonomy/version triển khai |
| SK-BR-04 | Derivation | Với mỗi khía cạnh, `mentioned = positive + neutral + negative`; coverage là `analyzed/total`. Demo/seed được đếm và đánh dấu riêng; không gọi là review mua thật. Nguồn: PRODUCT_AI, D-008 | Dự thảo, phù hợp quy tắc đang có |
| SK-BR-05 | Authorization | Khách xem tổng hợp/review công khai của sản phẩm active; chủ shop chỉ xem dashboard và review của shop sở hữu qua phiên backend. Không nhận shopId do client tự khai làm quyền. Nguồn: MVP, UC-12/13, auth hiện có | Dự thảo tích hợp |
| SK-BR-06 | Constraint | Khi chưa có kết quả hợp lệ, hiển thị trạng thái chưa phân tích/đang chờ/lỗi/offline và coverage; không tạo nhận định tích cực/tiêu cực thay model. Kết quả cache phải ghi rõ là đã lưu. Nguồn: D-008, PRODUCT_AI | Dự thảo tích hợp |
| SK-BR-07 | Constraint | “Hiệu quả” và “phản ứng trên da” là nội dung người đánh giá kể, không xác nhận công dụng, an toàn hoặc chẩn đoán. Không suy cảm xúc từ số sao, quảng cáo hoặc giá số. Nguồn: skincare-v1 | Từ skincare-v1; dự thảo hiển thị |

## Bảng quyết định hiển thị

Thứ tự ưu tiên điều kiện được định nghĩa để các dòng không chồng lấn. Với một sản phẩm skincare thuộc quyền xem:

| Dòng | Có review published? | Có analysis hợp lệ cùng revision/model/taxonomy? | Dịch vụ AI sẵn sàng? | Kết quả |
|---|---|---|---|---|
| 1 | Không | Bất kỳ | Bất kỳ | `0/0`, “Chưa có đánh giá”; không hiện nhận định khía cạnh |
| 2 | Có | Không | Có | Hiện tổng review, `0/total` hoặc coverage thực; chờ/failed theo dữ liệu, không hiện nhận định |
| 3 | Có | Không | Không | Hiện tổng review, coverage, “dịch vụ chưa sẵn sàng”; không hiện nhận định |
| 4 | Có | Có | Có | Hiện số liệu theo 8 khía cạnh và coverage; review chưa xử lý không đóng góp vào số liệu |
| 5 | Có | Có | Không | Hiện cache hợp lệ với nhãn “kết quả đã lưu”, thời điểm/model; review mới vẫn pending |

Độ phủ: 5 trường hợp logic; “Có analysis” nghĩa là có ít nhất một analysis hợp lệ, nên trường hợp một phần được dòng 4/5 xử lý. Bảng không quyết định một model lỗi phải tự retry bao nhiêu lần; worker hiện giới hạn ba lần. Không phát hiện xung đột logic trong bảng; **xung đột hiện thực**: backend khóa taxonomy `absa-13-v1`, FastAPI hiện công bố 13 đầu, còn skincare-v1 đòi 8 khía cạnh gồm 4 đầu mới. Cần phiên bản taxonomy 17 đầu và kiểm chứng checkpoint trước khi đánh dấu story đạt.

## Câu hỏi cần chốt

1. Sản phẩm skincare được nhận diện bằng trường catalog nào để không áp tám khía cạnh lên son hoặc mặt hàng beauty khác?
2. Dashboard cần tổng hợp theo một sản phẩm được chọn trước hay cả shop cũng là điều kiện nghiệm thu MVP?
3. Có cần liên kết từng số đếm khía cạnh tới danh sách review gốc ngay trong MVP, và bộ lọc thời gian nào bắt buộc?
4. Ai phê duyệt bộ gold/đánh giá 8 khía cạnh và ngưỡng chấp nhận trước khi bật model skincare cho người dùng?

Chuyển `SK-BR-01…07` cho nhóm kiểm tra chéo với AC và dữ liệu; các dòng bảng cần test ở cả trang sản phẩm và dashboard. Không tự coi quy tắc dự thảo là quyết định mới.
