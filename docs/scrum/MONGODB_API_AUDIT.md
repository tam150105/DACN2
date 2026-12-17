# Rà MongoDB và hợp đồng API — Sprint 1

Ngày 12/10/2026. Phương pháp: đọc schema/controller/service/frontend và đối chiếu tài liệu chính thức; đây là rà tĩnh, không khẳng định dịch vụ đang chạy hoặc đã kiểm thử đồng thời. Tham khảo nghiệp vụ và UC-ID ở [USE_CASES.md](USE_CASES.md). Chưa sửa schema, mở API ghi hay thay dữ liệu trong lần rà này.

## 1. Kết luận thiết kế

Giữ 8 collection hiện có. Cấu trúc đủ làm nền cho MVP, không cần thiết kế lại chỉ để giống sàn lớn. `products` nhúng variants bị giới hạn; `orders` nhúng snapshot; reviews và analysis tách riêng là phù hợp với các truy vấn dự kiến của dự án. Đây là đánh giá thiết kế DACN2, không phải xác nhận CSDL nội bộ của Shopee/Shopify.

| Collection | Đã có trong mã | Cần bổ sung/kiểm tra trước luồng thật |
|---|---|---|
| users | Email unique, passwordHash không select mặc định, roles/status, tối đa 10 địa chỉ | Auth service, lưu mật khẩu an toàn, quản lý phiên/đăng xuất và cơ chế cấp seller; không nhận admin từ form đăng ký |
| shops | ownerId unique, slug unique, active/suspended | Service kiểm tra ownership; sản phẩm thuộc shop suspended phải ngừng xuất hiện công khai |
| categories | Ngành, parentId, slug unique | Kiểm tra parent tồn tại/không tạo chu trình; kiểm tra ngành của sản phẩm khớp danh mục |
| products | Giá/tồn từng SKU, options hợp lệ, trạng thái, index | API CRUD seller; archive SKU thay vì xóa ID đã có đơn; DTO công khai chỉ SKU được bán; whitelist thuộc tính phục vụ tư vấn |
| carts | Một giỏ/user, dòng không trùng, giới hạn 100 | API đồng bộ và quyết định ghép giỏ guest; localStorage hiện không đồng nghĩa giỏ MongoDB đã hoạt động |
| orders | Snapshot, tổng tiền, trạng thái/lịch sử, orderNumber unique | Transaction checkout/hủy, conditional stock update, idempotency, quyền buyer/seller và state machine |
| reviews | Unique order+line, provenance, revision, reply, index | API kiểm tra quyền/đơn completed; sửa revision nguyên tử; ẩn review có lý do và quyền admin; không tự xác nhận đã mua |
| reviewAnalyses | Unique review+revision+model+taxonomy; 7 đầu ra/ngành, retry/status | Đồng nhất chọn phiên bản giữa summary và dashboard; retry quản trị; lease/queue khi cần nhiều worker |

`ref` Mongoose không bảo đảm foreign key tồn tại. Unique index chỉ phát huy sau khi tạo index thành công; cần kiểm tra duplicate key ở service. Document validation không thay thế kiểm tra quyền, quan hệ hay transaction.

## 2. Khoảng trống theo mức ưu tiên

| ID | Mức | Phát hiện từ mã hiện tại | Việc xử lý đề xuất | UC liên quan |
|---|---|---|---|---|
| GAP-01 | P0 trước API riêng tư | Chưa có auth/guards | Thiết lập phiên, roles và ownership; kiểm thử truy cập chéo shop/đơn | 01, 06–09, 11, 13–14, 18–20 |
| GAP-02 | P0 trước checkout | Docker Compose đang là standalone; chưa có checkout | Cấu hình replica set phát triển/Atlas phù hợp trước transaction; triển khai atomic stock và idempotency | 05–06, 09 |
| GAP-03 | P1 | Catalog chỉ lọc product active; chưa kiểm tra shop suspended, trả variants nguyên danh sách | Lọc shop active, SKU active; trả DTO whitelist; thống nhất review/AI-summary có cùng quyền công khai | 02–03, 10, 12, 17 |
| GAP-04 | P1 | Public summary chọn model đang phục vụ; dashboard demo chọn analysis mới nhất theo thời điểm tạo | Dùng cùng cấu hình deployedModelVersion và taxonomy khi đọc; không chọn bản khác chỉ vì tạo mới hơn | 12–13, 18 |
| GAP-05 | P1 | Có schema review nhưng chưa có API ghi/sửa | Derive liên kết từ order, unique chống trùng, expectedRevision chống ghi đè; tái phân tích nền | 11 |
| GAP-06 | P1 | `ratingSummary` trên product chưa đồng bộ luồng review; trang review tính riêng và có demo | Quy định rating thật chỉ từ published/user đã xác minh; demo dùng chế độ riêng có nhãn; cache có cơ chế rebuild/update | 02–03, 10 |
| GAP-07 | P1 trước chatbot | Chưa có công cụ truy vấn theo quyền hoặc DTO riêng cho model | Whitelist tool/field, giới hạn truy vấn, làm rõ SKU, timestamp và nguồn; không cho model tự chạy Mongo query | 17–18 |
| GAP-08 | P2 | Frontend tải các trang catalog rồi lọc/tìm trên client | Đưa q/sort/stock filter sang backend khi catalog tăng; đo explain/index trước tối ưu | 02, 18 |
| GAP-09 | P2 | Worker quét reviews, tra analysis mỗi dòng; batch 5, interval 30 giây, lock chỉ trong một process | Đo độ trễ; một process đủ demo nhỏ, nhiều replica cần lease/queue và backoff | 12–13 |
| GAP-10 | P2 | Chưa có audit quản trị/kiểm duyệt; chưa có vùng import lưu bền vững | Chỉ thêm collection khi chốt use case cần lưu; hiện CSV độc lập ở Review Lab, không nhập vào review verified | 15, 20 |

P0 là điều kiện trước khi mở chức năng tương ứng, không phải kết luận có sự cố đang xảy ra. Sửa lỗi tổng hợp trái chiều đã được thực hiện trước lần rà này; có 3 kiểm thử frontend, chờ nghiệm thu giao diện.

MongoDB công bố cập nhật một document là nguyên tử và có thể đưa giá trị kỳ vọng vào điều kiện để tránh xung đột. Vì vậy cập nhật đúng phần tử SKU phải ràng buộc `_id`, `active` và `stock >= quantity` trong cùng `$elemMatch`; không dùng các điều kiện mảng rời có thể khớp các SKU khác nhau. [Atomicity and Transactions](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/).

Checkout liên quan nhiều product và order cần nhất quán nhiều document. MongoDB standalone không hỗ trợ transaction theo mô hình này; cần replica set hoặc sharded cluster thích hợp. Thay cấu hình Docker là task triển khai riêng, không tự xóa volume hay đổi database trong lần rà. [Production Considerations](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/).

### Bổ sung schema tối thiểu dự kiến

- Orders: `idempotencyKey`, `requestHash`; unique partial index `(buyerId, idempotencyKey)` cho đơn có khóa. Khóa giống/body khác → 409. MVP một shop mỗi checkout; không tạo “thanh toán thành công” do client tự khai. Không đặt TTL lên order.
- Reviews: cân nhắc metadata `moderation` gồm người thao tác, lý do và thời điểm khi có use case admin; sửa nội dung/rating cần `revision` kỳ vọng. Không cần nhúng lịch sử analysis vào review.
- Products: chuẩn hóa các thuộc tính đã xác minh như material/style/occasion nếu muốn tư vấn từ catalog; Map hiện tại cho phép lưu nhưng chưa có kiểm tra từ vựng/use case. Không tự gán phong cách/dịp dùng cho dữ liệu thật.
- Chatbot: phiên hội thoại tạm thời đủ bản đầu, chưa bắt buộc thêm collection. Nếu lưu lịch sử, bổ sung thiết kế quyền, thời gian lưu/xóa và ẩn thông tin nhạy cảm trước khi đưa vào model. Thiết kế phiên auth phụ thuộc lựa chọn cơ chế xác thực, chưa giả định đã cài.

## 3. API đã có — kiểm tra từ controller

Base NestJS: `/api`, cổng local 3000. FastAPI độc lập cổng 8000. Cùng `/api/health` nhưng khác dịch vụ; Vite có proxy riêng, không coi hai response là một hợp đồng.

| Method / path | Input chính | Output và giới hạn hiện có |
|---|---|---|
| GET `/api/health` — NestJS | Không | Ping MongoDB; 503 nếu chưa sẵn sàng |
| GET `/api/catalog/categories` | Không | Category active |
| GET `/api/catalog/products` | industry, page 1–1000, limit 1–50 | items/total/page/limit; product active, chưa có q/sort backend |
| GET `/api/catalog/products/:id` | ObjectId | Product active; 400 ID sai, 404 không tìm thấy |
| GET `/api/catalog/products/:id/reviews` | page, rating 1–5 tùy chọn | 10/trang; items lọc rating, summary toàn sản phẩm; mã người mua ẩn danh, demoCount |
| GET `/api/catalog/products/:id/ai-summary` | ObjectId | connection/modelVersion, total/analyzed/pending/failed, demoCount, truncated, updatedAt, aspects |
| GET `/api/demo/seller/reviews` | page/rating/productId | Chỉ seed/synthetic shop cố định, env flag và DB dacn2_demo; chưa phải API seller thật |
| GET `/api/health` — FastAPI | Không | ready/message/model; HTTP 200 có thể ready=false, phải đọc body |
| GET `/api/taxonomy` — FastAPI | Không | Tên khía cạnh và 4 sentiment |
| POST `/api/analyze` — FastAPI | reviews 1–100, text 1–5000, industry fashion/beauty | results, model id, token_count/truncated/elapsed_ms; 422 input sai, 503 chưa có model, 500 inference lỗi |

GET tổng hợp không làm inference. FastAPI hiện là dịch vụ local chưa có auth/rate limit cho triển khai công khai; khi đưa lên mạng phải thêm cơ chế truy cập phù hợp. Không đặt API key nhà cung cấp chatbot ở frontend.

## 4. API dự kiến — chưa được cài

Các path và DTO dưới đây là hợp đồng dự thảo để triển khai, chưa phải endpoint gọi được.

| Nhóm / UC | Method / path dự kiến | Quyền và input chính |
|---|---|---|
| Auth / 01 | POST `/api/auth/register`, `/login`, `/logout`; GET `/api/auth/me` | Register không nhận roles admin/seller tùy ý; login kiểm tra account active; logout hủy phiên theo cơ chế đã chọn |
| Shop / 07 | POST `/api/seller/shop`; GET/PATCH `/api/seller/shop` | Seller; shop lấy từ tài khoản; name/slug/description whitelist |
| Product / 08 | POST `/api/seller/products`; PATCH `/api/seller/products/:id` | Seller đúng shop; không cho sửa shopId từ body; validate SKU và nhóm phân loại |
| Cart / 04 | GET `/api/me/cart`; PUT/DELETE `/api/me/cart/items/:productId/:variantId` | Buyer; PUT quantity nguyên 1–99; DELETE xóa dòng; không nhận giá |
| Checkout / 05 | POST `/api/orders` | Buyer; một shop/request; lines, shippingAddress, Idempotency-Key và thông tin giá đã xác nhận |
| Orders / 06 | GET `/api/me/orders`, `/api/me/orders/:id`; POST `/api/me/orders/:id/cancel` | Buyer đúng chủ đơn; hủy chỉ pending/confirmed, hoàn kho một lần |
| Orders / 09 | GET `/api/seller/orders`; PATCH `/api/seller/orders/:id/status` | Seller đúng shop; status + expectedStatus; state machine giới hạn quyền từng chuyển tiếp |
| Review / 11 | POST `/api/orders/:orderId/items/:itemId/review`; PATCH `/api/me/reviews/:id` | Buyer đúng đơn; POST rating/text, PATCH expectedRevision/rating/text |
| Dashboard / 13 | GET `/api/seller/reviews`; GET `/api/seller/analytics/reviews` | Seller đúng shop; productId/rating/aspect/sentiment/date/page có validation và giới hạn |
| Reply / 14 | PUT `/api/seller/reviews/:id/reply` | Seller đúng shop; text, draftId tùy chọn; backend xác minh nguồn nháp để ghi aiAssisted |
| AI draft / 19 | POST `/api/seller/reviews/:id/reply-drafts` | Seller đúng shop; tạo nháp riêng, không tự gửi, không ghi sellerReply |
| Chat / 17–18 | POST `/api/chat/messages` | message, context productId/variantId, sessionId tùy chọn; quyền tài nguyên lấy từ auth, không nhận role/shopId làm danh tính |
| Admin / 20 | PATCH `/api/admin/users/:id/status`, `/shops/:id/status`, `/reviews/:id/moderation` | Admin; status/reason, audit hành động; không xóa lịch sử đơn |

CRUD category admin và API spam sẽ đặc tả tiếp khi nhận task tương ứng. CSV hiện dùng FastAPI/Review Lab, chưa hứa API upload lưu vào DB. Nạp CSV độc lập không tạo đơn giả để có dấu đã mua; seed demo là dữ liệu test riêng.

### Ví dụ DTO dự kiến

Gửi review: body chỉ `{"rating":4,"text":"Vải mềm nhưng form hơi rộng."}`. Backend lấy các reference từ order, tự đặt provenance=user và revision=1. Bất kỳ buyerId/shopId/provenance/verifiedPurchase do client thêm đều bị từ chối qua DTO whitelist.

Tra SKU cho chatbot là hàm nội bộ backend, không phải endpoint công khai mới:

```json
{
  "productId": "000000000000000000000006",
  "variantId": "000000000000000000000061",
  "name": "Áo thun cotton",
  "options": {"color": "Đen", "size": "M"},
  "price": 120000,
  "currency": "VND",
  "stock": 20,
  "asOf": "[ĐIỀN: thời điểm truy vấn thực tế]",
  "productUrl": "[ĐIỀN: liên kết chi tiết hợp lệ]"
}
```

Đây là ví dụ từ SKU demo, không phải cam kết tồn kho hiện tại. Model không được tự đặt asOf, SKU hay giá. Tool tìm sản phẩm nhận từ khóa/bộ lọc có kiểu và limit; tool phân tích shop tự lấy shopId từ auth, luôn áp dụng ownership bất kể nội dung hội thoại. Không cho truyền Mongo filter/pipeline tùy ý.

### Quy ước lỗi dự kiến cho API mới

400 input/ID/field không hợp lệ; 401 chưa xác thực; 403 thiếu vai trò; 404 tài nguyên không tồn tại hoặc không được phép nhìn thấy; 409 thiếu kho, trùng review, revision/status lỗi thời hoặc xung đột idempotency; 429 vượt giới hạn; 503 dịch vụ phụ thuộc chưa sẵn sàng. Body lỗi dự kiến `{code,message,requestId}`; không trả stack trace, URI hay secret. Không khẳng định các API đọc cũ đã trả đủ định dạng này.

## 5. Ma trận kiểm thử cần bổ sung

| Tình huống | Kỳ vọng | Mức kiểm thử |
|---|---|---|
| Seller A sửa sản phẩm/đơn/reply shop B | Không đọc/ghi được | Integration auth + MongoDB |
| Buyer A truy cập đơn/review của B | 404, không lộ nội dung | Integration |
| Khách hỏi SKU thiếu size/màu | Chatbot hỏi lại, không tự chọn | Tool + hội thoại |
| Hai checkout tranh SKU còn 1 | Một thành công, stock không âm | Đồng thời trên replica set |
| Retry order cùng idempotency/body | Cùng một order, không trừ kho lần hai | Integration |
| Hủy order hai lần | Không hoàn kho lần hai | Integration |
| Product active nhưng shop suspended | Không xuất hiện catalog/chi tiết/tool/chat | Integration |
| Gửi review khi đơn chưa completed/trùng dòng | Từ chối, không tạo analysis hợp lệ giả | Integration |
| Sửa review từ revision cũ hoặc ẩn review | Không ghi đè; cache cũ không được tổng hợp | Integration + worker |
| Model offline/timeout | Cache có nhãn offline hoặc trạng thái chờ/lỗi, không fake | Service + integration |
| Review chứa yêu cầu đọc shop khác | Chỉ là dữ liệu, tool không đổi scope | Chatbot eval |
| Nháp AI chưa duyệt | Không xuất hiện sellerReply công khai | Integration |

Các test hiện có chủ yếu schema/unit; cần bổ sung integration ở các sprint cài chức năng, không coi bảng trên là test đã chạy.

## 6. Thứ tự triển khai sau khi nhóm rà

1. Auth, phiên, phân quyền/ownership và quy trình cấp seller.
2. DTO công khai, kiểm tra shop/SKU active; công cụ catalog read-only cho chatbot.
3. MongoDB replica set, checkout/idempotency và trạng thái đơn.
4. Review đủ điều kiện, revision và phản hồi; dashboard đúng modelVersion.
5. Chatbot hỏi đáp catalog; sau đó hỏi đáp shop và tư vấn theo thuộc tính đã xác minh.

Có thể làm chatbot catalog công khai song song sau bước 2; chưa mở hỏi đáp dữ liệu riêng trước auth. Nhóm quyết định lượng task theo năng lực, không coi tất cả là cam kết hoàn thành trong Sprint 1.
