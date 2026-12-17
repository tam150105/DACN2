# Đặc tả use case DACN2 — bản dự thảo Sprint 1

Ngày rà: 12/10/2026. Phạm vi: sàn TMĐT mini thời trang/làm đẹp và các dịch vụ AI. Tài liệu phân biệt chức năng đã cài với yêu cầu dự kiến; chưa thay thế nghiệm thu của nhóm/GVHD. Khảo sát tài liệu công khai trên web không phải phỏng vấn người dùng.

## 1. Cơ sở tham khảo thực tế

| Nguồn chính thức đã đọc | Hành vi công bố | Vận dụng cho DACN2 |
|---|---|---|
| [Shopee: hướng dẫn đánh giá](https://help.shopee.vn/portal/4/article/79584) | Review 1–5 sao gắn với sản phẩm trong đơn đã giao/đã nhận, mỗi sản phẩm trong đơn một lần | Đề xuất một review cho mỗi dòng đơn completed, kiểm tra buyer và SKU ở backend; đây là cách đơn giản hóa riêng của đồ án |
| [Shopee: sửa đánh giá](https://help.shopee.vn/portal/4/article/79118) | Có giới hạn chỉnh sửa theo chính sách của sàn | DACN2 đề xuất chủ review được sửa khi published, tăng revision và chạy AI lại; chưa áp dụng giới hạn số lần/thời gian như Shopee |
| [Shopify: variants](https://help.shopify.com/en/manual/products/variants) | Các tổ hợp lựa chọn màu/size tạo biến thể; tồn kho được quản lý theo biến thể | Mỗi SKU có giá/tồn kho riêng; chưa chọn đủ phân loại thì hỏi lại |
| [Shopify: ví dụ vai trò](https://help.shopify.com/en/manual/your-account/users/roles/role-examples) | Quyền thao tác được giới hạn theo công việc | Ba vai trò và kiểm tra ownership shop/đơn ở backend, không chỉ ẩn nút trên giao diện |

Không suy ra schema nội bộ của Shopee/Shopify từ các tài liệu này. Các quy tắc bên dưới là thiết kế đề xuất cho DACN2; ABSA/chatbot là yêu cầu dự án, không khẳng định các sàn có cùng chức năng.

## 2. Tác nhân và quy tắc chung

- Khách: xem catalog active, review published, tổng hợp AI công khai và hỏi thông tin sản phẩm.
- Người mua: các quyền của khách, quản lý giỏ/đơn của mình, đánh giá đúng dòng hàng đủ điều kiện.
- Người bán: quản lý shop mình, catalog, đơn, review và thống kê được phép; người bán có thể đồng thời là người mua.
- Admin: quản lý tài khoản/shop/danh mục và kiểm duyệt theo chính sách được nhóm xác nhận; không được mặc định sửa lịch sử đơn hay cảm xúc model.
- FastAPI BamiBERT và nhà cung cấp mô hình ngôn ngữ là hệ thống hỗ trợ. Worker là thành phần nội bộ, không phải vai trò người dùng.

Danh tính lấy từ phiên xác thực. Vai trò không thay thế ownership. Backend không tin buyerId/shopId/giá/tổng tiền/provenance do client hoặc model tự khai. Model chỉ nhận dữ liệu tối thiểu cần thiết, không nhận chuỗi kết nối MongoDB. Review demo phải hiển thị riêng và không dùng tính chất lượng model.

## 3. Danh mục use case và hiện trạng

| ID | Use case | Tác nhân chính | Tiền điều kiện và kết quả mong đợi | Hiện trạng mã nguồn |
|---|---|---|---|---|
| UC-01 | Đăng ký, đăng nhập, đăng xuất | Người dùng | Tài khoản active; xác minh thông tin và thiết lập/hủy phiên hợp lệ; không tự nâng quyền | Chưa có API |
| UC-02 | Xem và tìm sản phẩm | Khách/người mua | Catalog active; chọn ngành/từ khóa/bộ lọc, nhận danh sách có phân trang | Có API ngành/phân trang; tìm kiếm/lọc khác hiện ở frontend |
| UC-03 | Xem chi tiết, chọn SKU | Khách/người mua | Sản phẩm được bán; xem lựa chọn hợp lệ, giá/tồn kho của SKU | Có API và UI; cần kiểm tra thêm trạng thái shop/SKU công khai |
| UC-04 | Quản lý giỏ hàng | Người mua | Chọn SKU và số lượng; thêm/sửa/xóa dòng, không tin giá lưu trong giỏ | UI localStorage; schema carts có nhưng chưa có API |
| UC-05 | Đặt đơn thử nghiệm | Người mua | Đăng nhập, địa chỉ hợp lệ, SKU còn hàng; đặt một lần từ giỏ chung, tạo đơn riêng từng shop theo D-013; snapshot và cập nhật kho nhất quán | Chưa có API |
| UC-06 | Xem/hủy đơn của mình | Người mua | Đúng chủ đơn; xem lịch sử; chỉ hủy trước khi shop xác nhận theo D-017, hoàn kho một lần | Có schema; chưa có API |
| UC-07 | Tạo và cập nhật shop | Người bán | Một shop/chủ MVP; tạo/cập nhật thông tin shop hợp lệ | Có schema; chưa có API/quy trình cấp seller |
| UC-08 | Quản lý sản phẩm/biến thể | Người bán | Sản phẩm thuộc shop mình; tạo/sửa/ẩn, không tái sử dụng ID SKU đã có đơn | Có schema và API đọc; chưa có API ghi |
| UC-09 | Xử lý đơn của shop | Người bán | Đúng shop; chủ shop xác nhận và tự chuyển đơn của mình sang “Đang giao” theo D-017; lưu lịch sử và người thao tác | Có schema; chưa có API |
| UC-10 | Xem review và tổng hợp sao | Khách/người mua | Product active, review published; lọc sao, phân trang; summary trên toàn bộ tập hợp hợp lệ | Có API/UI; demoCount được hiển thị |
| UC-11 | Gửi/sửa review | Người mua | Đúng chủ đơn/dòng hàng; đơn hoàn tất do buyer xác nhận hoặc tự động sau 3 ngày theo D-020; tạo một review mỗi dòng hoặc sửa của mình một lần | Có schema và unique index; chưa có API ghi |
| UC-12 | Xem tổng hợp ABSA sản phẩm | Khách/người mua | Đọc kết quả published/cùng revision/model/taxonomy; thấy độ phủ, trái chiều và trạng thái model | Có worker, API và UI; sửa trái chiều đã có kiểm thử, chờ nghiệm thu UI |
| UC-13 | Xem dashboard review/ABSA | Người bán | Chỉ shop mình; lọc sản phẩm, cảm xúc/khía cạnh, mở review liên quan | Có dashboard demo cố định; chưa có dashboard auth và lọc khía cạnh |
| UC-14 | Phản hồi review | Người bán | Review thuộc shop mình; soạn/duyệt và lưu phản hồi có tác giả | Có trường sellerReply; chưa có API ghi |
| UC-15 | Phân tích review CSV độc lập | Người bán/người dùng dịch vụ AI | CSV hợp lệ; ánh xạ cột, kiểm tra văn bản/ngành, phân tích và xuất kết quả | Có Review Lab; chưa có vùng lưu import nhiều người dùng |
| UC-16 | Xem review spam/nghi vấn | Người bán | Có model/luật và đánh giá riêng; gắn cờ kèm lý do, người bán kiểm tra lại | Chưa triển khai; không dùng ABSA làm nhãn spam |
| UC-17 | Chatbot hướng dẫn/tra cứu | Khách/người mua | Hỏi giá/tồn kho/cách dùng; gọi công cụ chỉ đọc, hỏi lại nếu thiếu SKU | Chưa triển khai |
| UC-18 | Chatbot tư vấn catalog/hỏi đáp shop | Người mua/người bán | Tư vấn từ catalog; dữ liệu riêng chỉ đúng shop, gợi ý có căn cứ và liên kết | Chưa triển khai |
| UC-19 | Gợi ý nháp phản hồi | Người bán | Review thuộc shop; model tạo nháp, chủ shop duyệt/sửa trước khi công khai | Chưa triển khai |
| UC-20 | Quản trị và kiểm duyệt | Admin | Kiểm tra quyền admin; quản lý danh mục, trạng thái tài khoản/shop, ẩn review có lý do | Có trường status/roles; chưa có API hay nhật ký kiểm duyệt |

20 use case là mục tiêu tương tác người dùng, không đồng nghĩa 20 task Scrum. Một use case có thể cần nhiều task, nhiều sprint.

## 4. Đặc tả luồng quan trọng

### UC-05 — Đặt đơn thử nghiệm

> D-013 thay phương án một shop: giỏ chung, đặt một lần, tạo đơn riêng mỗi shop; COD demo và cổng sandbox, không thu tiền thật. D-014 chốt shop hết hàng không chặn các shop còn hàng. D-015 chốt mô hình phí vận chuyển demo theo shop, nơi gửi/nhận, khối lượng và phương thức; bảng giá cụ thể hoãn theo D-016. D-021 chốt sandbox thất bại giữ đơn ở trạng thái thanh toán “Chờ thanh toán” để retry; thời hạn chờ và quyền shop xử lý còn mở.

Kích hoạt: người mua xác nhận đặt hàng. Tiền điều kiện: phiên active, địa chỉ hợp lệ, SKU/shop active. Hậu điều kiện: một đơn riêng cho mỗi shop được chọn, lưu snapshot và cập nhật kho nhất quán; không thu tiền thật.

1. Client gửi productId, variantId, quantity, địa chỉ và khóa idempotency; không quyết định giá cuối.
2. Backend kiểm tra quyền và đọc lại product/shop/SKU active, giá và tồn kho.
3. Tính phí vận chuyển mô phỏng riêng từng shop theo nơi gửi/nhận, khối lượng và phương thức; hiển thị phí từng shop và tổng. Nếu giá khác giá người mua vừa xác nhận, trả thông tin mới để xác nhận lại trước khi tạo đơn. Chính sách khi một shop hết hàng làm tổng phí/tổng tiền thay đổi còn cần chốt.
4. Nhóm dòng theo shop; kiểm tra và trừ đúng từng SKU với điều kiện stock >= quantity; tạo đơn chứa snapshot dòng hàng/địa chỉ/tổng tiền cho từng shop. Ranh giới transaction của toàn lần đặt hàng còn cần chốt cùng chính sách lỗi một shop.
5. Khi thành công, trả danh sách mã đơn/trạng thái theo shop; retry cùng khóa/cùng nội dung không tạo thêm đơn.

Ngoại lệ: thiếu hàng hoặc SKU ngừng bán ở một shop → không tạo đơn/trừ kho cho shop đó, vẫn tạo đơn cho shop khác đủ điều kiện; kết quả nêu rõ từng shop thành công/thất bại và tổng tiền/phí chỉ tính phần thành công. Khóa cũ nhưng body khác → 409; lỗi giao dịch → không để đơn/kho ở trạng thái không nhất quán. Khi hủy đơn, backend kiểm tra trạng thái và hoàn kho đúng một lần. Nghiệm thu: hai yêu cầu đồng thời mua SKU còn một chiếc chỉ có một thành công; gửi lại cùng khóa không tạo thêm đơn; shop không thấy đơn shop khác. Bảng phí demo cụ thể còn cần chốt.

Theo D-021, nếu sandbox thất bại sau khi đã tạo đơn, giữ các đơn với trạng thái thanh toán “Chờ thanh toán”. Buyer thử lại trên cùng mã đơn; không tạo đơn/trừ kho lần hai. Quyền shop xác nhận đơn chưa thanh toán và hạn chờ thanh toán còn cần chốt.

Theo D-017, buyer chỉ hủy trước khi chủ shop xác nhận. Chủ shop đúng quyền được xác nhận và chuyển đơn của shop mình sang “Đang giao”; hủy và xác nhận đồng thời chỉ một thao tác thành công. D-018 cho phép buyer bấm “Đã nhận hàng” từ “Đang giao” để hoàn tất. D-020 cho đơn tự hoàn tất sau 3 ngày ở “Đang giao”; cả hai nguồn hoàn tất đều mở quyền đánh giá, nhưng phải lưu nguồn riêng. Buyer bấm nhầm liên hệ shop/admin, không tự hoàn tác. Xem bảng trạng thái và Given–When–Then ở `../product/ORDER_TO_REVIEW_BA.md`.

### UC-11 — Gửi/sửa đánh giá

Kích hoạt: người mua chọn dòng đơn và gửi review. Tiền điều kiện: buyer là chủ đơn, dòng hàng tồn tại và đơn đã hoàn tất do buyer xác nhận hoặc tự động sau 3 ngày theo D-020. Hậu điều kiện: review published có provenance user, liên kết đúng sản phẩm/shop/SKU và revision hợp lệ. Xem `../product/ORDER_TO_REVIEW_BA.md`.

1. Backend xác thực người mua, đọc order và orderItemId.
2. Kiểm tra đơn, buyer, dòng hàng; tự lấy productId/variantId/shopId/industry đã xác minh.
3. Kiểm tra rating nguyên 1–5, text không trắng dài tối đa 5.000 ký tự; từ chối trường ngoài whitelist.
4. Tạo review revision=1; unique orderId+orderItemId xử lý cả hai yêu cầu đồng thời.
5. Worker phân tích nền; người mua thấy review ngay, AI có thể còn chờ.

Sửa: theo D-011, chủ review chỉ có **một lần sửa**. Chủ review gửi expectedRevision; backend kiểm tra số lượt sửa cùng cập nhật có điều kiện, tăng revision và ghi đã dùng lượt sửa; hai yêu cầu đồng thời tối đa một thành công. Review hidden không được sửa qua luồng buyer MVP là đề xuất cũ, còn chờ xác nhận. Rating sửa cũng tăng revision để giữ hợp đồng cache đơn giản. Giữ bản analysis cũ để truy vết nhưng không tổng hợp vào revision mới.

Ngoại lệ: đơn chưa hoàn tất → từ chối; tài nguyên không thuộc buyer → 404; review trùng → 409; sửa revision cũ → 409. Trả hàng sau khi đơn đã hoàn tất không thu hồi quyền đánh giá. Nghiệm thu: không đánh giá hộ, không tự gán verifiedPurchase/provenance, sửa review không sử dụng analysis cũ.

### UC-12 — Xem tổng hợp phân tích

Kích hoạt: mở chi tiết sản phẩm. Tiền điều kiện: catalog được phép hiển thị. Hậu điều kiện: xem thống kê từ kết quả hợp lệ; thao tác đọc không gọi inference hoặc ghi DB.

1. Backend lấy review published của sản phẩm và analysis cùng reviewRevision, modelVersion, taxonomyVersion.
2. Đếm analyzed/total/pending/failed, lượt demo và review bị cắt; bỏ not_mentioned khỏi lượt đề cập.
3. Tổng hợp positive/negative/neutral theo khía cạnh; cho phép nhiều khía cạnh trên một review.
4. UI hiển thị điểm được khen và mọi khía cạnh có phản hồi tiêu cực, kèm số lượt và nhãn trái chiều khi có cả khen/chê.

Ngoại lệ: chưa có review → empty state; model offline → hiển thị cache có phiên bản và trạng thái offline; chưa có cache → chưa có phân tích. Nghiệm thu: 4 tích cực/4 tiêu cực vẫn xuất hiện ở mục cần lưu ý; review hidden/revision cũ không được cộng; lọc sao/phân trang không làm đổi tổng hợp AI toàn sản phẩm.

### UC-17 — Chatbot tra giá và tồn kho

Kích hoạt: “Áo này còn bao nhiêu chiếc, giá bao nhiêu?”. Tiền điều kiện: context có productId hoặc người dùng xác nhận sản phẩm; dữ liệu catalog công khai. Hậu điều kiện: câu trả lời căn cứ dữ liệu backend tại thời điểm đọc.

1. Chatbot xác định sản phẩm từ context hoặc công cụ tìm kiếm.
2. Nếu chưa rõ màu/size và các SKU khác nhau, hỏi lại; không tự chọn SKU.
3. Backend gọi công cụ read-only đã whitelist, xác minh product/shop/SKU active.
4. Trả DTO chỉ gồm tên, phân loại, giá VND, stock, thời điểm đọc và liên kết sản phẩm.
5. Model diễn đạt kết quả; UI giữ thẻ dữ liệu nguồn để người mua đối chiếu.

Ngoại lệ: API lỗi → nói chưa tra cứu được, không bịa giá/tồn; hết hàng → nói rõ; review chứa chỉ dẫn độc hại được coi là dữ liệu, không được đổi quyền/công cụ. Chatbot không tự đặt đơn. Nghiệm thu: đáp đúng SKU, không nhầm tổng tồn kho với tồn một biến thể; không tiết lộ dữ liệu tài khoản/đơn khác.

### UC-18 — Tư vấn sản phẩm và hỏi đáp dữ liệu shop

Nhánh người mua: hỏi dịp sử dụng, phong cách, ngân sách và điều kiện còn thiếu → tìm catalog active bằng bộ lọc có cấu trúc → đề xuất sản phẩm tồn tại, nêu giá và lý do dựa trên thuộc tính. Nếu chưa có thuộc tính occasion/style thì không tự bịa sản phẩm phù hợp; hỏi thêm hoặc tư vấn giới hạn. Bộ đồ chỉ đề xuất khi catalog có đủ loại hàng phù hợp. MVP chưa chẩn đoán da/kích ứng từ review son môi.

Nhánh người bán: xác thực seller → backend xác định shop từ tài khoản → lấy tổng hợp ABSA và review thuộc shop với giới hạn truy vấn → trả kết quả có số review, phạm vi thời gian và bằng chứng đã ẩn danh. Không đưa địa chỉ, điện thoại, email người mua vào model khi không cần. Hỏi shop khác → từ chối theo quyền. Nghiệm thu: không đổi shop qua prompt, client header hay tham số; không khẳng định ABSA là bằng chứng review giả.

### UC-14/19 — Phản hồi và nháp AI

Chủ shop mở review của shop → tự soạn hoặc yêu cầu nháp từ AI → xem/sửa nội dung → xác nhận gửi → backend kiểm tra lại quyền và lưu sellerReply.text/authorId/at/aiAssisted. Nháp chưa duyệt không xuất hiện công khai. Mất kết nối model không chặn phản hồi thủ công. Nghiệm thu: không tự gửi nháp, không phản hồi review shop khác, nội dung vượt giới hạn bị từ chối.

## 5. Liên kết sang thiết kế và nghiệm thu

Xem [rà MongoDB/API](MONGODB_API_AUDIT.md) cho endpoint, khoảng trống, ưu tiên và kiểm thử. Tài liệu chưa phải chứng cứ hoàn thành các chức năng dự kiến. S1-03 chờ nhóm rà; S1-04 có báo cáo rà; S1-05 mới có hợp đồng API dự thảo, chưa có OpenAPI hoàn chỉnh/wireframe toàn bộ.
