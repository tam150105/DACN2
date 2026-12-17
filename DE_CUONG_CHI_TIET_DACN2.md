# ĐỀ CƯƠNG CHI TIẾT ĐỒ ÁN CHUYÊN NGÀNH 2

**Trường Đại học Công nghệ Thông tin và Truyền thông Việt – Hàn**  
**Khoa:** [ĐIỀN: tên Khoa]  
**Chuyên ngành:** Công nghệ phần mềm  
**Học phần:** Đồ án Chuyên ngành 2 — 1 tín chỉ  
**Mã học phần, lớp:** [ĐIỀN: mã học phần, lớp]

> **Lưu ý về biểu mẫu:** Mẫu trường chưa được cung cấp; phần cuối yêu cầu hiện chỉ có “[DÁN MẪU ĐỀ CƯƠNG Ở ĐÂY]”. Bản này được xây dựng theo dàn ý đã cung cấp, chưa xác nhận tuân thủ biểu mẫu chính thức. Khi có mẫu, cần đối chiếu tên mục, thứ tự, định dạng và phần xác nhận. Các mốc của Khoa dưới đây được ghi theo thông tin nhóm cung cấp, cần đối chiếu thông báo chính thức.

## 1. Thông tin chung

**Tên đề tài tiếng Việt:** Hệ thống thương mại điện tử mini cho thời trang và làm đẹp, ứng dụng AI phân tích đánh giá theo khía cạnh, phát hiện đánh giá giả và hỗ trợ hỏi đáp dữ liệu cho người bán nhỏ

**Tên đề tài tiếng Anh:** A Mini E-commerce Platform for Fashion and Beauty with AI-based Aspect Review Analysis, Fake Review Detection and a Data Q&A Assistant for Small Sellers

| Nội dung | Thông tin |
|---|---|
| Sinh viên 1 | [ĐIỀN: họ tên 1] — [ĐIỀN: MSSV 1] |
| Sinh viên 2 | [ĐIỀN: họ tên 2] — [ĐIỀN: MSSV 2] |
| Sinh viên 3 | [ĐIỀN: họ tên 3] — [ĐIỀN: MSSV 3] |
| Giảng viên hướng dẫn | [ĐIỀN: họ tên GVHD] |
| Thời gian thực hiện | 06/10/2026 – 30/11/2026 |
| Ngày nộp kết quả | 30/11/2026 |
| Định hướng lĩnh vực | AI và thương mại điện tử; xử lý ngôn ngữ tự nhiên và mô hình ngôn ngữ lớn; công nghệ phần mềm thông minh |

## 2. Bối cảnh, vấn đề nghiên cứu và tính cấp thiết

Đánh giá sản phẩm là nguồn phản hồi giúp người bán nhận diện trải nghiệm của khách hàng và điều chỉnh hoạt động kinh doanh. Đối với người bán nhỏ trên các nền tảng như Shopee và TikTok Shop, việc đọc thủ công hàng trăm đánh giá có thể vượt quá thời gian và nguồn lực hiện có. Một nhận xét có thể đồng thời khen giá bán nhưng phàn nàn về chất liệu hoặc giao hàng; vì vậy, cảm xúc tổng thể chưa đủ để xác định vấn đề cần xử lý. Trong thời trang, người bán cần biết phản hồi về size/form, chất vải và màu thực tế; trong làm đẹp, các vấn đề có thể liên quan đến độ lên màu, mùi, độ bám hoặc kích ứng.

Đánh giá giả và nội dung spam cũng làm giảm độ tin cậy của thông tin. Người mua có thể hiểu sai chất lượng sản phẩm, còn người bán có thể đưa ra quyết định dựa trên phản hồi không phản ánh trải nghiệm thực tế. Tuy nhiên, dấu hiệu bất thường trong văn bản hoặc hành vi đăng bài chỉ cung cấp bằng chứng hỗ trợ sàng lọc; hệ thống không thể mặc nhiên kết luận một đánh giá là giả nếu thiếu căn cứ xác minh.

Theo khảo sát sơ bộ do nhóm nêu, các công cụ phục vụ người bán tại Việt Nam thường tập trung vào doanh thu, từ khóa, đối thủ và khai thác dữ liệu; chức năng xử lý đánh giá có thể thiên về tóm tắt chung. Trong phạm vi khảo sát ban đầu, nhóm chưa ghi nhận công cụ tiếng Việt kết hợp đầy đủ phân tích theo khía cạnh, phát hiện đánh giá nghi vấn và hỏi đáp dữ liệu dành cho người bán nhỏ. Nhận định này là cơ sở định hướng khảo sát, không phải kết luận về toàn bộ thị trường. Nhóm sẽ bổ sung bảng đối chiếu chức năng, phạm vi khảo sát và thời điểm khảo sát: [ĐIỀN: công cụ đã khảo sát, nguồn và ngày truy cập].

Đề tài xây dựng nền tảng thử nghiệm để kiểm chứng khả năng tích hợp các kỹ thuật AI vào quy trình tiếp nhận và khai thác đánh giá. Ý nghĩa cộng đồng dự kiến là hỗ trợ người mua nhận biết phản hồi có dấu hiệu không đáng tin cậy, đồng thời giúp người bán nhỏ hiểu nhu cầu khách hàng và cạnh tranh công bằng hơn. Hiệu quả này cần được đánh giá trong thử nghiệm, chưa được xem là kết quả đã đạt.

## 3. Mục tiêu, đối tượng và phạm vi

### 3.1. Mục tiêu tổng quát

Xây dựng hệ thống thương mại điện tử mini cho thời trang và làm đẹp, đóng vai trò nền tảng thử nghiệm tích hợp lớp AI phân tích đánh giá và hỗ trợ người bán khai thác dữ liệu. Lớp AI được tổ chức thành dịch vụ có API và chức năng nhập CSV, cho phép sử dụng độc lập với sàn thử nghiệm.

### 3.2. Mục tiêu cụ thể

Tên đề tài giữ nguyên cụm “phát hiện đánh giá giả”; việc đánh giá vận hành giới hạn ở nhãn spam/đánh giá nghi vấn mà dữ liệu hỗ trợ, không xác minh ý đồ giả mạo hoặc quy kết gian lận.

1. Phân tích yêu cầu và xây dựng các nghiệp vụ cốt lõi cho ba vai trò: người mua, người bán và quản trị viên (Admin).
2. Chuẩn hóa dữ liệu đánh giá tiếng Việt, xây dựng bảng ánh xạ nhãn và tập kiểm thử gán tay để đánh giá độc lập.
3. Fine-tune PhoBERT để nhận diện khía cạnh và cảm xúc theo khía cạnh; so sánh với TF-IDF kết hợp SVM/Logistic Regression và BiLSTM.
4. Xây dựng bộ phát hiện đánh giá nghi vấn/spam dựa trên văn bản và metadata, có phương án hoạt động khi thiếu thông tin hành vi.
5. Xây dựng chatbot hỏi đáp dữ liệu tiếng Việt theo quyền của người bán; hỗ trợ gợi ý trả lời và xếp hạng ưu tiên xử lý đánh giá.
6. Tích hợp các thành phần, kiểm thử và đánh giá thử nghiệm với 3–5 người bán/người mua thật.

### 3.3. Đối tượng nghiên cứu

Đối tượng nghiên cứu gồm nghiệp vụ thương mại điện tử quy mô nhỏ, đánh giá sản phẩm tiếng Việt, phân tích cảm xúc theo khía cạnh (ABSA), phát hiện spam, sự thay đổi phân bố dữ liệu giữa ngành hàng (domain shift), và hỏi đáp dữ liệu bằng mô hình ngôn ngữ lớn. Phạm vi làm đẹp ban đầu giới hạn ở **son môi**; các khía cạnh rộng hơn được đưa vào thiết kế nhãn nhưng chỉ triển khai và đánh giá khi có dữ liệu phù hợp.

### 3.4. Phạm vi chức năng MVP

| Nhóm chức năng | Nội dung thực hiện |
|---|---|
| Tài khoản | Đăng ký, đăng nhập, phân quyền người mua/người bán/Admin |
| Shop và danh mục | Quản lý shop, sản phẩm, danh mục thời trang và làm đẹp; tìm kiếm và bộ lọc |
| Mua hàng | Giỏ hàng, đặt đơn, theo dõi và cập nhật trạng thái đơn |
| Thanh toán | Giả lập COD và tích hợp cổng thanh toán sandbox; không phát sinh giao dịch tiền thật |
| Đánh giá | Chỉ người mua có đơn đủ điều kiện mới được đánh giá sản phẩm; điều kiện trạng thái đơn được đặc tả và kiểm thử |
| Dashboard | Tổng hợp đánh giá theo thời gian, sản phẩm, khía cạnh, cảm xúc và mức nghi vấn; danh sách ưu tiên xử lý |
| Dịch vụ AI | Ba tầng AI; API phân tích; import CSV có kiểm tra cấu trúc, nguồn dữ liệu và quyền truy cập |
| Quản trị | Quản lý tài khoản, danh mục, dữ liệu thử nghiệm và xem xét đánh giá bị gắn cờ |

Quyền đánh giá gắn với đơn mua hàng trong sàn. Review nhập CSV và review mồi được lưu nguồn riêng, không được hiển thị như đánh giá mua hàng đã xác thực trên sàn.

**Ngoài phạm vi:** vận chuyển thật, kho nhiều chi nhánh, voucher phức tạp, chat mua–bán, livestream, hoàn tiền và gợi ý sản phẩm.

**Thứ tự cắt giảm khi thiếu thời gian:** (1) bot cảnh báo Telegram/Zalo; (2) gợi ý trả lời review; (3) giảm số khía cạnh riêng của một ngành. Mọi điều chỉnh cần ghi rõ trong báo cáo và thống nhất với GVHD; không thay dữ liệu kiểm thử chuẩn bằng dữ liệu tự gán nhãn để bù tiến độ.

## 4. Nội dung nghiên cứu và ba tầng AI

### 4.1. Tầng 1 — Hiểu đánh giá

Tầng này nhận diện các khía cạnh xuất hiện trong một đánh giá và phân loại cảm xúc tích cực, trung tính hoặc tiêu cực cho từng khía cạnh. Một đánh giá có thể chứa nhiều khía cạnh với cảm xúc khác nhau. Khía cạnh không xuất hiện được biểu diễn riêng, không đồng nhất với cảm xúc trung tính. PhoBERT fine-tune là mô hình chính; phương án baseline gồm TF-IDF + SVM/Logistic Regression và BiLSTM.

| Nhóm | Bộ khía cạnh dự kiến |
|---|---|
| Chung | Chất lượng; giá; giao hàng; đóng gói; tư vấn/thái độ shop; đúng mô tả |
| Thời trang | Size/form; chất vải; màu thực tế so với ảnh |
| Làm đẹp | Màu/độ lên màu; mùi; độ bám; kích ứng/da; hạn dùng và hàng chính hãng |

Bộ nhãn trên là đích thiết kế, không hàm ý mọi nguồn dữ liệu có đủ các nhãn. Nhãn về kích ứng, hạn dùng hoặc hàng chính hãng chỉ phản ánh nội dung người dùng đề cập; mô hình không xác nhận tính an toàn hay nguồn gốc sản phẩm. Với nhãn thiếu dữ liệu, nhóm bổ sung gán tay hoặc công bố chưa đủ điều kiện đánh giá.

Nhóm so sánh mô hình chung huấn luyện trên dữ liệu hai ngành với mô hình riêng từng ngành. Các mô hình được đánh giá trên cùng tập test của từng ngành, dùng quy trình chia dữ liệu thống nhất; báo cáo kết quả theo ngành, theo khía cạnh và theo lớp cảm xúc. Thí nghiệm chuyển ngành chỉ sử dụng các khía cạnh chung hoặc được ánh xạ hợp lệ, nhằm phân tích domain shift mà không đánh đồng các bộ nhãn khác nhau. Cấu hình huấn luyện, tài nguyên, seed ngẫu nhiên và số lần chạy: [ĐIỀN: sau khi khảo sát tài nguyên].

### 4.2. Tầng 2 — Bảo vệ chất lượng dữ liệu

Tầng này kết hợp đặc trưng văn bản với đặc trưng hành vi/metadata như độ trùng lặp, độ dài, thời điểm và tần suất đăng. Nhóm thực hiện so sánh mô hình chỉ dùng văn bản với mô hình kết hợp metadata để xác định đóng góp của thông tin bổ sung. Metadata thiếu không được tự bịa; API trả rõ trạng thái thiếu đặc trưng và có thể sử dụng mô hình văn bản làm phương án dự phòng.

Đầu ra gồm nhãn spam/nghi vấn, điểm mô hình và dấu hiệu hỗ trợ xem xét. Điểm mô hình chỉ được diễn giải như xác suất đáng tin cậy nếu đã kiểm tra hiệu chỉnh. Hệ thống không tự động xóa review hoặc quy kết người dùng gian lận chỉ dựa trên dự đoán. Spam, nội dung không liên quan và đánh giá giả có liên hệ nhưng không tương đương; nhóm phải công bố rõ loại nhãn mà dữ liệu thực sự hỗ trợ.

### 4.3. Tầng 3 — Tương tác và ưu tiên xử lý

Chatbot hỗ trợ người bán đặt câu hỏi tiếng Việt, chẳng hạn: “Trong tuần qua khách phàn nàn nhiều nhất về khía cạnh nào?” hoặc “Sản phẩm nào có nhiều phản hồi tiêu cực về size?”. Nhóm lựa chọn **LLM + RAG hoặc text-to-SQL** sau thử nghiệm kỹ thuật ở giai đoạn thiết kế; không cam kết triển khai đầy đủ hai hướng trong học phần 1 tín chỉ.

Với RAG, hệ thống truy xuất báo cáo/đánh giá thuộc shop được phép và cung cấp dẫn chứng. Với text-to-SQL, truy vấn được giới hạn ở thao tác đọc, kiểm tra cấu trúc, áp dụng điều kiện shop từ phiên đăng nhập và giới hạn số bản ghi. Quyền truy cập được thực thi tại backend và CSDL, không chỉ bằng lời nhắc cho LLM. Câu trả lời nêu khoảng thời gian, bộ lọc, nguồn dữ liệu và mức thiếu dữ liệu; hệ thống từ chối suy diễn khi không có căn cứ.

Chức năng gợi ý trả lời tạo bản nháp theo nội dung review, để người bán đọc, chỉnh sửa và duyệt trước khi gửi. Nội dung đánh giá được xem là dữ liệu không đáng tin cậy, không phải chỉ dẫn hệ thống; cần kiểm thử tình huống chèn chỉ dẫn gây sai lệch câu trả lời hoặc truy cập dữ liệu trái quyền.

Chức năng **tối ưu hóa thứ tự xử lý** được giới hạn ở xếp hạng review theo điểm ưu tiên, không tuyên bố tối ưu toàn bộ hoạt động kinh doanh. Công thức khởi đầu dự kiến là tổng có trọng số của mức tiêu cực, mức nghiêm trọng của khía cạnh, tính gần đây và tình trạng chưa xử lý. Các thành phần được chuẩn hóa về cùng thang điểm; trọng số và ngưỡng là [ĐIỀN: sau thử nghiệm]. Review nghi spam được chuyển sang luồng xác minh riêng để tránh bỏ sót phản hồi thật. Báo cáo giải thích lý do ưu tiên và đối chiếu thứ tự với nhận định của người dùng thử.

## 5. Dữ liệu và phương pháp nghiên cứu

### 5.1. Nguồn dữ liệu dự kiến

Nguồn nghiên cứu đối chiếu: Vi-CloABSA [1], bộ ABSA son môi [2], ViSpamReviews [3] và ViSpamReviews v2 có metadata [4], cùng Vietnamese FashionReviews [6] bổ sung cho ABSA thời trang, theo danh mục tại §11. Quy mô xấp xỉ và điều kiện truy cập chưa kiểm chứng của phiên bản tải được giữ dấu [CẦN KIỂM TRA]. Với bộ son môi, nhận định về OTHERS dựa trên mô tả của bài báo [2]; cần đối chiếu thêm nhãn trong phiên bản dữ liệu thực dùng. Mỗi bộ spam được đánh giá theo định nghĩa gán nhãn của chính nguồn, không tự chuyển thành nhãn giả mạo đã xác minh.

| Nguồn | Vai trò | Giới hạn và việc cần kiểm tra |
|---|---|---|
| Vi-CloABSA, PACLIC 2024 | ABSA tiếng Việt cho quần áo; quy mô khoảng 7.000 review theo thông tin đầu vào | [CẦN KIỂM TRA: số lượng chính xác, nhãn, giấy phép và phiên bản tải] |
| Bộ ABSA review son môi | Khoảng 16.227 review; phục vụ phạm vi làm đẹp ban đầu | Bài báo nguồn mô tả nhãn OTHERS biểu thị spam; cần kiểm tra định nghĩa trong dữ liệu. Không xem đây là nhãn xác minh đánh giá giả. [CẦN KIỂM TRA: giấy phép, phiên bản và khả năng sử dụng] |
| ViSpamReviews / ViSpamReviews v2 | Phát hiện spam; quy mô khoảng 19K review theo thông tin đầu vào; v2 bổ sung metadata | Cần kiểm tra riêng từng phiên bản, trường metadata và nhãn; theo kế hoạch nhóm, bản trên Hugging Face cần xin quyền truy cập. [CẦN KIỂM TRA: kho chính thức, trạng thái gated và điều kiện sử dụng tại thời điểm tải] |
| Vietnamese FashionReviews [6] | Bổ sung huấn luyện ABSA thời trang; trang dữ liệu hiển thị 89.145 dòng; năm khía cạnh: chất liệu, kiểu dáng, kích cỡ, giá cả và dịch vụ | Có phần dữ liệu tăng cường; không xem toàn bộ là review thật độc lập gán tay. Trang công bố giấy phép Apache-2.0. [CẦN KIỂM TRA: nguồn từng mẫu, quy trình gán nhãn/tăng cường, trùng lặp với Vi-CloABSA và quyền sử dụng dữ liệu gốc]. Không dùng làm nguồn nhãn spam. |
| UIT-ViOCD | Tham khảo phát hiện khiếu nại như tính năng phụ | [CẦN KIỂM TRA: thông tin công bố, giấy phép và bộ nhãn]; không phải chức năng bắt buộc |
| Shop thử nghiệm và người dùng thử | Dữ liệu thực tế phục vụ tích hợp và kiểm thử | Shop tự xuất dữ liệu; người dùng đồng ý cung cấp; số lượng thực tế [ĐIỀN: sau thu thập] |

Nhóm **không cào dữ liệu Shopee/TikTok**. Nguồn công khai đã tồn tại được sử dụng theo điều kiện của chủ sở hữu; việc sử dụng các bộ này không đồng nghĩa nhóm thực hiện thu thập mới từ nền tảng. Không khẳng định mọi nguồn đã được tải hoặc đã được cấp quyền.

### 5.2. Ánh xạ nhãn và quản lý nguồn gốc

Bảng ánh xạ và hướng dẫn gán nhãn được lưu phiên bản, thống nhất trước khi phân xử cuối cùng tập test và đánh giá mô hình. Báo cáo thống kê độ bao phủ, số mẫu theo nguồn/ngành/nhãn và giữ riêng nhãn chưa ánh xạ; không tạo nhãn đích chỉ để làm hai nguồn khớp nhau.

Nhóm xây dựng bảng ánh xạ từ nhãn của Vi-CloABSA, bộ ABSA son môi và Vietnamese FashionReviews sang bộ nhãn đích, có mô tả, ví dụ, nhãn chưa tương thích và quy tắc xử lý bất đồng. Nhãn gốc được giữ lại bên cạnh nhãn sau ánh xạ để truy vết. Không ép mọi nhãn vào “chất lượng” nếu làm mất ý nghĩa chuyên biệt; trường hợp không tương thích được ghi nhận hoặc loại khỏi phép so sánh tương ứng. Báo cáo phân tích rủi ro mất thông tin và số mẫu bị ảnh hưởng sau khi có dữ liệu.

Đối với Vietnamese FashionReviews, nhãn “Dịch vụ” gộp hỗ trợ khách hàng, giao hàng, đóng gói và trao đổi với người bán; “Kiểu dáng” bao gồm cả màu sắc. Không tự tách nhãn gộp thành nhãn chi tiết của đề tài nếu chưa gán lại từ nội dung review. Mã nhãn 0/1/2/3 lần lượt biểu thị không đề cập/tiêu cực/trung lập/tích cực; không đồng nhất “không đề cập” với cảm xúc trung lập.
Mỗi review có thuộc tính nguồn: dữ liệu công khai nhập vào, dữ liệu thật của shop/người dùng thử, review mồi hoặc review sinh có kiểm soát. Hai nhóm sau được đánh dấu rõ trong lưu trữ và giao diện liên quan. Báo cáo tách số lượng, mục đích và kết quả của dữ liệu thật, dữ liệu nạp và dữ liệu sinh; review sinh không được dùng để chứng minh hiệu quả trên người dùng thật.

### 5.3. Gán nhãn tập kiểm thử chuẩn

Nguồn lấy mẫu chuẩn: [ĐIỀN: dữ liệu công khai, dữ liệu shop mới hoặc hỗn hợp; số mẫu từng nguồn]. Lấy mẫu theo kế hoạch đã thống nhất, giữ nguồn gốc và loại khỏi train mọi mẫu trùng/gần trùng với test. Mẫu “chưa đủ bằng chứng” được báo cáo riêng và không tính vào chỉ số spam nhị phân, trừ khi giao thức đánh giá đã định nghĩa rõ lớp chưa xác định.

Nhóm dự kiến gán tay **300–500 review mỗi ngành**, gồm nhãn khía cạnh, cảm xúc và spam theo hướng dẫn thống nhất. Ít nhất hai thành viên gán độc lập, thành viên còn lại hỗ trợ phân xử bất đồng; báo cáo mức đồng thuận trước phân xử và các trường hợp khó. Review thiếu căn cứ xác định spam/giả được đánh dấu “chưa đủ bằng chứng”, không bị ép nhãn. Nếu không có dữ liệu xác minh ý đồ giả mạo, kết luận chỉ giới hạn ở phát hiện spam/nghi vấn.

Không dùng nhãn do mô hình tự gán làm chuẩn đánh giá. Tập test gán tay được khóa sau khi thống nhất nhãn, không dùng để chọn trọng số, ngưỡng hay tham số huấn luyện. Mức bao phủ từng khía cạnh được báo cáo; nhãn quá ít mẫu không được diễn giải như bằng chứng tổng quát.

Vietnamese FashionReviews được bổ sung sau khi kiểm tra chất lượng và nguồn gốc. Mẫu gốc và các biến thể tăng cường phải thuộc cùng nhóm khi chia dữ liệu; mẫu tăng cường chỉ dùng cho train. Mẫu chưa xác định nguồn gốc không đưa vào tập test chuẩn. Nhóm so sánh cấu hình dùng hai bộ ABSA ban đầu với cấu hình bổ sung FashionReviews trên cùng tập test gán tay để đánh giá lợi ích thực tế; không mặc định dữ liệu nhiều hơn sẽ cải thiện mô hình.
### 5.4. Chia dữ liệu và phòng ngừa rò rỉ

Kiểm tra gần trùng bao phủ toàn bộ nguồn ứng viên, bao gồm dữ liệu ngoài và tập test gán tay; khóa lựa chọn khóa nhóm trước đánh giá. Không dùng trường suy ra từ nhãn, thống kê tập test hoặc hành vi tương lai làm đặc trưng. Sau phân xử, tập test chỉ được sửa lỗi chất lượng dữ liệu có biên bản và phiên bản; không sửa nhãn hay ánh xạ để cải thiện kết quả mô hình.

Quy trình gồm: kiểm tra nguồn và cấu trúc; nhận diện mẫu trùng/gần trùng để lập nhóm; **chia train/validation/test trước**; sau đó mới học các bước tiền xử lý, cân bằng hoặc tăng cường dữ liệu trên train. Các bản trùng/gần trùng không được phân tán giữa train và test; cân nhắc nhóm theo người dùng, sản phẩm hoặc thời gian phù hợp với mục tiêu thí nghiệm. Tỷ lệ chia là [ĐIỀN: sau khi xác định dữ liệu và cấu trúc chia của bộ gốc].

TF-IDF, bộ chuẩn hóa đặc trưng và các tham số học từ dữ liệu chỉ được fit trên train. Ngưỡng dự đoán được lựa chọn bằng validation. Các đặc trưng hành vi phải được tính từ thông tin có sẵn tại thời điểm dự đoán, không sử dụng hành vi trong tương lai. Tập test chuẩn được kiểm tra trùng lặp với nguồn huấn luyện; mọi lần thay đổi phép chia phải được lưu phiên bản.

### 5.5. Bảo vệ dữ liệu

Tên người dùng được ẩn danh hóa; chỉ giữ trường cần thiết cho nghiên cứu và kiểm thử. Không đưa thông tin nhận dạng, bí mật đăng nhập hoặc dữ liệu của shop khác vào lời nhắc LLM. Nhóm ghi rõ thời hạn lưu, phạm vi sử dụng và cơ chế đồng ý của người dùng thử: [ĐIỀN: phương án được GVHD thống nhất]. Dữ liệu thô có hạn chế truy cập không được đưa vào kho mã nguồn công khai.

### 5.6. Phương pháp thực hiện

Đề tài kết hợp khảo sát nhu cầu, phân tích và thiết kế phần mềm, thực nghiệm mô hình có đối chứng, kiểm thử tích hợp và đánh giá người dùng quy mô nhỏ. Kết quả được trình bày với điều kiện thí nghiệm, giới hạn dữ liệu và khả năng tái lập; không suy rộng từ 3–5 người dùng thành kết luận đại diện cho toàn bộ người bán tại Việt Nam.

## 6. Kiến trúc, công nghệ và thiết kế hệ thống

Kiến trúc dự kiến: **React (web responsive/PWA) → NestJS (xác thực, sản phẩm, đơn hàng, review) → FastAPI (dịch vụ AI)**. PostgreSQL lưu dữ liệu nghiệp vụ và kết quả phân tích; Redis phục vụ hàng đợi xử lý review bất đồng bộ. Docker hỗ trợ môi trường chạy thống nhất và CI/CD cơ bản hỗ trợ kiểm tra, đóng gói, triển khai thử nghiệm. Bot Telegram/Zalo là tùy chọn.

| Module | Trách nhiệm |
|---|---|
| user | Tài khoản, xác thực, phân quyền và thông tin shop |
| catalog | Danh mục, sản phẩm, tìm kiếm và lọc |
| order | Giỏ hàng, đơn hàng, trạng thái và thanh toán giả lập |
| review | Điều kiện đánh giá, nhập CSV, nguồn dữ liệu, trạng thái phân tích |
| analytics | Tổng hợp khía cạnh/cảm xúc, review nghi vấn, điểm ưu tiên và dữ liệu cho chatbot |

Sau khi NestJS xác minh quyền đánh giá, review được lưu vào PostgreSQL và tạo tác vụ trong Redis. Worker gọi FastAPI để phân tích, lưu kết quả gắn phiên bản mô hình và cập nhật trạng thái cho dashboard. Tác vụ cần có cơ chế thử lại, chống ghi kết quả trùng và ghi nhận lỗi; việc phân tích thất bại không làm mất review đã lưu. CSV được kiểm tra cấu trúc và gắn nguồn trước khi đi vào cùng quy trình phân tích.

Các thực thể dự kiến gồm User, Shop, Category, Product, ProductVariant, Cart, Order, OrderItem, Payment, Review, ReviewSource, AnalysisJob và AnalysisResult. Nhóm hoàn thiện use case, ERD, các ràng buộc sở hữu shop, đặc tả API OpenAPI và wireframe trước khi triển khai giao diện. Nhà cung cấp cổng sandbox, LLM và cấu hình triển khai: [ĐIỀN: lựa chọn sau khảo sát tài nguyên và chi phí].

## 7. Phân công và quy trình phối hợp

| Thành viên | Backend và hạ tầng | AI và dữ liệu | Giao diện chịu trách nhiệm |
|---|---|---|---|
| Thành viên 1 — [ĐIỀN: họ tên] | Xác thực, phân quyền, shop, sản phẩm, đơn hàng, thanh toán giả lập; Docker/CI-CD; tích hợp AI vào luồng review qua Redis | Phối hợp kiểm tra hợp đồng API AI, luồng xử lý và dữ liệu tích hợp | Giao diện người mua |
| Thành viên 2 — [ĐIỀN: họ tên] | Review/analytics, CSDL, API dashboard | Tầng 1: dữ liệu, ánh xạ nhãn, gán nhãn, fine-tune PhoBERT cho khía cạnh và cảm xúc; baseline | Dashboard người bán |
| Thành viên 3 — [ĐIỀN: họ tên] | Dịch vụ FastAPI và API phục vụ chatbot | Tầng 2 và 3: phát hiện review giả/spam, RAG/text-to-SQL, gợi ý trả lời, điểm ưu tiên | Giao diện Admin và trang chatbot |

Cả nhóm cùng tham gia backend, AI, gán nhãn và đánh giá tích hợp; phân công trên xác định người chịu trách nhiệm chính. Công cụ AI hỗ trợ sinh mã frontend theo từng màn hình sau khi thống nhất OpenAPI. Mỗi thành viên phải đọc mã, chạy giao diện, kiểm tra trạng thái lỗi, quyền truy cập và luồng nghiệp vụ, đồng thời chịu trách nhiệm bảo trì phần giao diện của mình.

Báo cáo vẫn có wireframe/mô tả màn hình và kết quả kiểm thử. Nhật ký hỗ trợ AI ghi công cụ, phiên bản nếu biết, màn hình hoặc tệp được hỗ trợ, phần nhóm sửa và cách xác minh chất lượng. Mã được AI sinh không được xem là tự động đúng; nhóm phải có khả năng giải thích các thành phần đã sử dụng.

Nhóm thống nhất cấu trúc repo, quy ước nhánh Git và pull request; rà soát chéo trước khi hợp nhất. Họp ngắn hằng tuần để đối chiếu API, tiến độ dữ liệu và điểm nghẽn. Mọi thay đổi API được cập nhật vào OpenAPI và thông báo cho người phụ trách màn hình liên quan.

## 8. Kế hoạch thực hiện

| Mốc thời gian | Công việc | Kết quả cần có | Phụ trách |
|---|---|---|---|
| 06/10/2026 | Nộp đề cương chi tiết; thống nhất phạm vi với GVHD | Đề cương theo cấu trúc tạm thời; đối chiếu mẫu trường ngay khi được cung cấp; hoàn thiện thông tin nhóm | Cả nhóm |
| 06–19/10/2026 | Khảo sát; đặc tả yêu cầu, use case, ERD, OpenAPI; dựng auth + catalog; thu thập, ánh xạ và gán nhãn dữ liệu | Hồ sơ thiết kế ban đầu, wireframe, API; auth/catalog; bảng ánh xạ và kế hoạch chia dữ liệu | TV1: auth/catalog; TV2: CSDL và dữ liệu tầng 1; TV3: khung FastAPI, kiểm tra nguồn spam/metadata; cả nhóm gán nhãn |
| 20/10–09/11/2026 | Giỏ hàng, đơn hàng, review; sinh và kiểm tra giao diện; fine-tune PhoBERT; xây dựng mô hình review giả/spam | Luồng mua–đánh giá chạy được; baseline và mô hình ban đầu; giao diện đã được người phụ trách kiểm tra | TV1: nghiệp vụ lõi/giao diện mua; TV2: review, tầng 1/dashboard; TV3: tầng 2/FastAPI/Admin; cả nhóm kiểm thử |
| 10–20/11/2026 | Dashboard, chatbot, gợi ý trả lời; điểm ưu tiên; tích hợp AI vào luồng review | MVP tích hợp; import CSV; hàng đợi; chatbot theo quyền shop | TV1: Redis và tích hợp; TV2: API/dashboard; TV3: tầng 3, điểm ưu tiên và chatbot |
| 21–29/11/2026 | Kiểm thử, đánh giá mô hình; thử nghiệm 3–5 người dùng thật; viết báo cáo tối thiểu 20 trang nội dung và slide tiếng Anh | Báo cáo chỉ số và giới hạn; phản hồi người dùng; bản nộp, mã nguồn và hướng dẫn chạy | Cả nhóm; từng thành viên viết và kiểm tra phần phụ trách |
| 30/11/2026 | Nộp kết quả lên hệ thống | Hồ sơ, mã nguồn, báo cáo, slide và xác nhận nộp | Cả nhóm |
| Dự kiến 03/12/2026–03/01/2027 | Bảo vệ theo lịch phân công của Khoa | Trình bày, demo và trả lời hội đồng | Cả nhóm; [ĐIỀN: lịch bảo vệ chính thức] |

Mốc 06/10 cần bản đề cương ban đầu; nội dung khảo sát và đặc tả được tiếp tục hoàn thiện trong giai đoạn 06–19/10. Báo cáo được ghi chép từ đầu để giảm áp lực ở tuần cuối.

Điểm kiểm tra tích hợp sớm vào cuối giai đoạn 06–19/10: thử luồng nhận một review thử nghiệm → hàng đợi → FastAPI trả kết quả mẫu → lưu kết quả, để xác minh hợp đồng API trước khi có mô hình hoàn chỉnh. Kết quả mẫu phải được đánh dấu và không dùng làm chỉ số mô hình. Các nghiệp vụ và ba tầng AI thuộc MVP dự kiến; baseline và mô hình chung/riêng ngành là thí nghiệm so sánh; bot là tùy chọn và các phần cắt giảm tuân theo §3.4. Toàn bộ giao diện, sandbox, Docker/CI-CD, gán tay 300–500 review/ngành và thử nghiệm 3–5 người dùng vẫn giữ trong kế hoạch. Báo cáo nêu mức độ thực hiện từng hạng mục, chỉ ghi chỉ số và hiệu quả từ các lần chạy/thử nghiệm thực sự hoàn thành.

## 9. Kết quả dự kiến và phương pháp đánh giá

### 9.1. Sản phẩm dự kiến

- Hồ sơ dự án và đề cương chi tiết; tài liệu khảo sát, yêu cầu và phân tích thiết kế.
- Hệ thống TMĐT mini với ba vai trò và dịch vụ AI có API/import CSV.
- Mã nguồn, cấu hình Docker/CI/CD cơ bản, hướng dẫn cài đặt và kịch bản demo.
- Tài liệu dữ liệu: nguồn, ánh xạ nhãn, hướng dẫn gán nhãn, phép chia và phiên bản mô hình; chỉ phát hành dữ liệu được phép.
- Báo cáo tổng kết có tối thiểu 20 trang nội dung, cùng slide tiếng Anh.

### 9.2. Đánh giá kỹ thuật

| Thành phần | Cách đánh giá |
|---|---|
| Khía cạnh và cảm xúc | Accuracy cho tác vụ phân loại phù hợp; Precision, Recall, F1-macro; chỉ số theo khía cạnh/ngành. Khía cạnh đa nhãn dùng Precision/Recall/F1 đa nhãn, nêu rõ cách tính; confusion matrix theo từng nhãn hoặc cho phân loại cảm xúc |
| Spam/nghi vấn | Accuracy, Precision, Recall, F1-macro và confusion matrix trên tập test gán tay đủ căn cứ; phân tích báo nhầm và bỏ sót; so sánh văn bản với văn bản + metadata |
| So sánh mô hình | PhoBERT, TF-IDF + SVM/Logistic Regression và BiLSTM trên cùng dữ liệu kiểm thử; mô hình chung so với riêng ngành; báo cáo tài nguyên và thời gian suy luận thực đo |
| Chatbot | Bộ câu hỏi có đáp án đối chiếu từ CSDL; kiểm tra đúng số liệu, bộ lọc/thời gian, dẫn chứng, từ chối khi thiếu dữ liệu và chống truy cập khác shop |
| Điểm ưu tiên | Đối chiếu danh sách xếp hạng với người dùng thử; kiểm tra tính giải thích được và các trường hợp nghi spam |
| Nghiệp vụ/tích hợp | Kiểm thử đăng nhập/phân quyền, điều kiện đánh giá, đặt đơn/thanh toán sandbox, nhập CSV, retry hàng đợi và cập nhật dashboard |

Mọi chỉ số mô hình chính được báo cáo trên tập test gán tay đã khóa và so sánh baseline. Kết quả trên tập test công khai, nếu có, được trình bày riêng. Số mẫu và phân bố nhãn đi kèm chỉ số để tránh diễn giải sai trong tình huống mất cân bằng.

### 9.3. Đánh giá thực tiễn

Thử nghiệm với 3–5 người bán/người mua thật, ghi rõ vai trò, mức độ quen công nghệ và cách tuyển: [ĐIỀN: sau tuyển người dùng]. Người bán thực hiện nhiệm vụ nhận diện vấn đề từ cùng khối lượng review hoặc hai bộ tương đương, bằng cách đọc thủ công và dùng dashboard; đảo thứ tự khi có thể để giảm hiệu ứng học. Đo thời gian hoàn thành, độ đúng khi nêu khía cạnh nổi bật, và ghi nhận phản hồi định tính. Người mua kiểm tra luồng mua–đánh giá và khả năng hiểu thông báo review nghi vấn.

Do mẫu nhỏ, kết quả chỉ có ý nghĩa thăm dò. Các mục tiêu được trình bày ở dạng **kỳ vọng**: PhoBERT có thể cải thiện F1-macro so với baseline; dashboard có thể giảm thời gian nắm vấn đề; chatbot có thể trả lời đúng các câu hỏi đã giới hạn và có dẫn chứng. Ngưỡng kỳ vọng định lượng: [ĐIỀN: thống nhất với GVHD sau khảo sát dữ liệu và tài nguyên]. Không ghi các kỳ vọng như kết quả đã đạt.

## 10. Mục lục báo cáo dự kiến

| Phần | Nội dung | Phân bổ dự kiến |
|---|---|---|
| Chương 1 | Giới thiệu, tính cấp thiết, khảo sát nhu cầu, mục tiêu và phạm vi | 2 trang |
| Chương 2 | NLP, Transformer/PhoBERT, ABSA, spam detection, RAG và text-to-SQL | 3 trang |
| Chương 3 | Đặc tả yêu cầu, vai trò, chức năng và yêu cầu phi chức năng | 2 trang |
| Chương 4 | Kiến trúc, use case, ERD, API, wireframe và luồng bất đồng bộ | 4 trang |
| Chương 5 | Dữ liệu, ánh xạ/gán nhãn, huấn luyện, baseline và đánh giá mô hình | 4 trang |
| Chương 6 | Cài đặt, tích hợp và phạm vi AI hỗ trợ sinh mã | 2 trang |
| Chương 7 | Kiểm thử và đánh giá với người dùng thật | 3 trang |
| Chương 8 | Kết luận, hạn chế và hướng phát triển | 1 trang |
| Tài liệu tham khảo, phụ lục | Nguồn được xác minh; hướng dẫn gán nhãn, OpenAPI, kịch bản kiểm thử | Ngoài phân bổ trên |

Tổng dự kiến **21 trang nội dung**, chưa tính bìa, mục lục, tài liệu tham khảo và phụ lục; cần đối chiếu quy định tính trang trong mẫu trường.

## 11. Tài liệu tham khảo dự kiến

Chỉ liệt kê các nguồn dữ liệu/nghiên cứu đã được nêu trong yêu cầu. Nhóm cần hoàn thiện tác giả, thông tin xuất bản và định dạng trích dẫn theo mẫu trường trước khi nộp.

1. **Vi-CloABSA / Aspect-Based Sentiment Analysis of Clothing Reviews in Vietnamese**, PACLIC 2024. [Bài báo trên ACL Anthology](https://aclanthology.org/anthology-files/pdf/paclic/2024.paclic-1.22.pdf). [CẦN KIỂM TRA: tác giả, trang, bản dữ liệu, giấy phép và số mẫu chính xác].
2. **Aspect-based Sentiment Analysis for Vietnamese Reviews about Beauty Product on E-commerce Websites**, PACLIC 2022; nguồn bộ review son môi. [Bài báo trên ACL Anthology](https://aclanthology.org/anthology-files/pdf/paclic/2022.paclic-1.84.pdf). [CẦN KIỂM TRA: tác giả, thông tin thư mục, kho dữ liệu và giấy phép].
3. **ViSpamReviews — Detecting Spam Reviews on Vietnamese E-commerce Websites**. [Bản công bố nghiên cứu](https://arxiv.org/abs/2207.14636). [CẦN KIỂM TRA: tác giả, phiên bản xuất bản, kho chính thức và quyền truy cập].
4. **ViSpamReviews v2 — Metadata Integration for Spam Reviews Detection on Vietnamese E-commerce Websites**. [Bản công bố nghiên cứu](https://arxiv.org/abs/2405.13292). [CẦN KIỂM TRA: tác giả, phiên bản xuất bản, số mẫu/metadata và điều kiện tải trên Hugging Face].
5. **UIT-ViOCD**, bộ dữ liệu phát hiện khiếu nại tiếng Việt, dùng tham khảo tính năng phụ. [CẦN KIỂM TRA: bài báo gốc, tác giả, năm, địa chỉ chính thức và giấy phép].

6. **Vietnamese Fashion Reviews Aspect-Based Sentiment Analysis (Vietnamese FashionReviews)**, Châu Quốc Vinh và Vũ Trọng Nghĩa theo trang dữ liệu. [Trang dữ liệu trên Hugging Face](https://huggingface.co/datasets/vinhplaykennen/FashionReviews). Nguồn bổ sung được nhóm lựa chọn; [CẦN KIỂM TRA: ngày công bố, phiên bản tải, nguồn dữ liệu gốc và quy trình gán nhãn/tăng cường].
Các quy mô “khoảng 7.000” và “khoảng 19K” giữ theo thông tin nhóm cung cấp, chưa coi là thống kê của phiên bản đã tải. Bộ son môi được bài báo nguồn mô tả có 16.227 review và nhãn OTHERS liên quan spam; nhãn này không thay thế bằng chứng xác minh giả mạo. Thông tin lịch học phần, định hướng Khoa và nhận định khảo sát thị trường là đầu vào của nhóm, chưa được xác minh từ tài liệu trường hoặc khảo sát hoàn chỉnh.

## 12. Rủi ro và phương án xử lý

| Rủi ro | Tác động | Phương án xử lý |
|---|---|---|
| Khối lượng lớn so với 1 tín chỉ và khoảng tám tuần | Chậm tích hợp, thiếu thời gian đánh giá | Chốt MVP, triển khai luồng đầu cuối sớm; chọn một hướng chatbot; cắt giảm đúng thứ tự đã nêu |
| Chưa có mẫu chính thức | Sai cấu trúc/định dạng nộp | Đối chiếu mẫu trước khi nộp; giữ chỗ các mục chưa biết |
| Chậm được cấp quyền ViSpamReviews v2 | Thiếu dữ liệu spam có metadata | Xin quyền sớm; công bố giới hạn; dùng nguồn được phép và mô hình văn bản dự phòng; không sinh metadata giả để báo cáo hiệu quả |
| Nhãn hai ngành không tương thích | Mất thông tin, so sánh sai | Giữ nhãn gốc, bảng ánh xạ có phiên bản, kiểm tra mẫu và công bố nhãn chưa đủ dữ liệu |
| Nhãn tay bất đồng, thiếu căn cứ “giả” | Chuẩn đánh giá thiếu tin cậy | Hướng dẫn chung, gán độc lập, đo đồng thuận, phân xử; tách spam/nghi vấn khỏi giả mạo đã xác minh |
| Trùng dữ liệu hoặc cân bằng trước khi chia | Chỉ số đánh giá bị thổi phồng | Khóa phép chia, nhóm mẫu gần trùng, chỉ cân bằng train, kiểm tra provenance |
| Domain shift và dữ liệu son môi hạn chế | Kết quả không tổng quát cho toàn ngành | Báo cáo theo ngành/nhãn; thử nghiệm chuyển ngành trên nhãn chung; giới hạn kết luận ở son môi |
| Thiếu tài nguyên huấn luyện hoặc chi phí LLM | Gián đoạn thử nghiệm | Đánh giá tài nguyên sớm; cấu hình huấn luyện phù hợp, dùng baseline; giới hạn lượt hỏi và theo dõi chi phí |
| Chatbot bịa số liệu hoặc lộ dữ liệu shop khác | Mất độ tin cậy, vi phạm phân quyền | Đối chiếu CSDL, dẫn chứng, truy vấn chỉ đọc; ràng buộc shop ở backend; kiểm thử truy cập trái quyền |
| Phát hiện spam báo nhầm | Ảnh hưởng review thật | Chỉ gắn cờ, có bước xem xét; phân tích false positive; không tự xóa |
| Mã giao diện AI sinh có lỗi | Lỗi nghiệp vụ và khó bảo trì | Mỗi màn hình có người sở hữu; đọc mã, kiểm thử, rà soát chéo và ghi nhật ký hỗ trợ AI |
| Khó tuyển 3–5 người dùng thật | Thiếu đánh giá thực tiễn | Tuyển sớm, chuẩn bị nhiệm vụ ngắn; báo cáo số người thực tế, không thay bằng tài khoản mô phỏng |

## 13. Câu hỏi hội đồng có thể đặt ra và gợi ý trả lời

| Câu hỏi | Gợi ý trả lời |
|---|---|
| Vì sao không dùng trực tiếp Shopee/TikTok Shop? | Nhóm cần môi trường thử nghiệm chủ động kiểm soát đơn hàng, quyền đánh giá, dữ liệu và tích hợp AI. Đề tài không cào dữ liệu hai nền tảng; dịch vụ API/CSV cho phép dùng dữ liệu do shop tự xuất hợp lệ. Sàn mini là nền tảng kiểm chứng, không nhằm thay thế sàn lớn. |
| Đề tài có quá rộng với 1 tín chỉ? | Nhóm giới hạn nghiệp vụ MVP, dùng thanh toán giả lập, làm đẹp ban đầu là son môi và chọn một hướng chatbot; đã xác định thứ tự cắt giảm. Báo cáo chỉ tuyên bố phần thực sự hoàn thành và được kiểm thử. |
| Điểm đóng góp so với công cụ hiện có là gì? | Trọng tâm là tích hợp ABSA, sàng lọc spam/nghi vấn và hỏi đáp dữ liệu trong quy trình của người bán nhỏ, kèm thí nghiệm chung/riêng ngành. Nhóm không khẳng định tính mới tuyệt đối; cần trình bày bảng khảo sát có nguồn và giới hạn. |
| Vì sao dùng PhoBERT, có cần fine-tune không? | Đây là mô hình chính được chọn để thử nghiệm biểu diễn tiếng Việt cho khía cạnh và cảm xúc. Tính phù hợp được kiểm chứng bằng đối chứng TF-IDF + SVM/Logistic Regression và BiLSTM, thay vì mặc định mô hình lớn luôn tốt hơn. |
| Nhãn có đáng tin không? | Tập test do người gán, có hướng dẫn, gán độc lập, đo đồng thuận và phân xử. Nhãn mô hình không được dùng làm chuẩn; những mẫu chưa đủ bằng chứng spam/giả được ghi riêng. |
| Làm thế nào tránh rò rỉ dữ liệu? | Chia trước, nhóm mẫu trùng/gần trùng, chỉ cân bằng và fit tiền xử lý trên train, chọn ngưỡng trên validation; test khóa và không dùng để điều chỉnh mô hình. |
| Ánh xạ nhãn có làm mất thông tin? | Có rủi ro. Nhóm giữ nhãn gốc, công bố bảng ánh xạ và thống kê mẫu ảnh hưởng; nhãn không tương thích không bị ép gộp để tạo kết quả đẹp. |
| Hệ thống có thực sự phát hiện đánh giá giả? | Hệ thống nhận diện spam hoặc dấu hiệu nghi vấn theo bằng chứng dữ liệu. Ý đồ giả mạo không luôn suy ra được từ văn bản/metadata; cần bước xác minh và không tự quy kết hay xóa review. |
| Chỉ người đã mua được đánh giá thì còn spam không? | Điều kiện mua hàng hạn chế một số nguồn đánh giá không hợp lệ, nhưng không bảo đảm nội dung hữu ích hoặc chân thực. Lớp phân tích vẫn hỗ trợ sàng lọc nội dung bất thường; CSV được quản lý nguồn riêng. |
| Vì sao dùng sàn riêng nhưng huấn luyện từ dữ liệu công khai? | Dữ liệu công khai giúp khởi tạo mô hình; dữ liệu thử nghiệm được dùng để kiểm tra khả năng chuyển miền. Kết quả hai nguồn được tách và không mặc định khả năng tổng quát. |
| Các khía cạnh kích ứng/hàng chính hãng được chứng minh thế nào? | Mô hình chỉ phát hiện review đề cập khía cạnh đó, không chứng nhận y tế hoặc nguồn gốc. Nếu thiếu nhãn đáng tin, nhóm công bố chưa đánh giá được và giới hạn làm đẹp ở son môi. |
| Chatbot lấy số liệu từ đâu và tránh bịa thế nào? | Dữ liệu được truy xuất theo shop, bộ lọc và khoảng thời gian; câu trả lời có căn cứ, đối chiếu CSDL và từ chối khi thiếu dữ liệu. Backend thực thi phân quyền độc lập với LLM. |
| “Tối ưu hóa” trong đề tài là gì? | Là xếp hạng ưu tiên xử lý review bằng công thức minh bạch, giúp người bán chọn việc cần xem trước; không tuyên bố giải bài toán tối ưu kinh doanh toàn diện. Trọng số được xác định và kiểm tra trên dữ liệu phù hợp. |
| Phần nào do AI sinh và nhóm hiểu đến đâu? | Nhóm xuất trình nhật ký hỗ trợ AI, tệp/màn hình liên quan, phần đã chỉnh sửa và bằng chứng kiểm thử. Mỗi người giải thích, bảo trì và chịu trách nhiệm giao diện của mình; AI hỗ trợ không thay trách nhiệm kỹ thuật. |
| 3–5 người dùng có đủ chứng minh hiệu quả? | Đủ cho đánh giá thăm dò về khả dụng và thời gian thực hiện nhiệm vụ trong phạm vi đồ án. Không đủ để suy rộng; báo cáo nêu rõ hạn chế và hướng mở rộng mẫu. |
| Nếu không được cấp quyền dữ liệu hoặc mô hình không vượt baseline? | Nhóm công bố vấn đề, dùng nguồn hợp lệ/phương án dự phòng và phân tích kết quả thực tế. Không tạo dữ liệu hoặc chỉ số để thay thế kết quả; baseline tốt hơn vẫn là phát hiện có giá trị. |

---

**Thông tin cần hoàn thiện trước khi nộp:** mẫu chính thức; Khoa/lớp/mã học phần; họ tên và MSSV; GVHD; nguồn khảo sát thị trường; quyền sử dụng dữ liệu; lựa chọn sandbox/LLM; tài nguyên huấn luyện; tỷ lệ chia dữ liệu; ngưỡng kỳ vọng và lịch bảo vệ chính thức.
