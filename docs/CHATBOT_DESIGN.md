# Chatbot OpenAI + MongoDB — thiết kế và công cụ nền

> Cập nhật 12/10/2026: đã triển khai Gemini theo lựa chọn mới của người dùng. Xem [luồng chạy Gemini](GEMINI_CHAT.md). Phần OpenAI dưới đây là thiết kế ban đầu, chưa có adapter gọi OpenAI.

Nhà cung cấp đã chọn: OpenAI (12/10/2026). BamiBERT tiếp tục chạy riêng để phân tích review; chatbot không thay encoder ABSA.

## Luồng dự kiến

Người dùng → frontend → backend → OpenAI Responses API → yêu cầu gọi function → backend kiểm tra tên/đối số/quyền → MongoDB → DTO tối thiểu → OpenAI → câu trả lời/frontend.

Theo [OpenAI Docs — Function calling](https://developers.openai.com/api/docs/guides/function-calling), ứng dụng thực thi công cụ và trả `function_call_output` cho model. MongoDB URI và quyền truy vấn không cấp trực tiếp cho OpenAI. Dữ liệu DTO đưa vào lời nhắc/kết quả tool được gửi cho API bên ngoài.

## Đã cài trong Sprint 1

Hai endpoint đọc dùng chung CatalogToolsService, chưa có endpoint chatbot hay lời gọi trả phí:

| Endpoint | Đầu vào | Đầu ra |
|---|---|---|
| GET /api/catalog/search | q tối đa 120 ký tự; industry fashion/beauty; minPrice/maxPrice nguyên VND 0–1 tỷ; inStock true/false; limit 1–20 (mặc định 8) | items chứa ID/tên/ngành/ảnh/thuộc tính/SKU phù hợp; currency; checkedAt |
| GET /api/catalog/products/:id/availability | productId ObjectId; variantId ObjectId tùy chọn | biến thể active, giá/tồn thực tế, inStock, checkedAt, requiresVariantSelection |

Tìm theo chuỗi literal trong tên (không phải tìm ngữ nghĩa, chưa bỏ dấu), thứ tự mới nhất. Khoảng giá/tồn phải đúng trên cùng một SKU. Shop suspended, sản phẩm không active và SKU không active không được công cụ này trả về. Không trả email, chủ shop, địa chỉ người mua, đơn hay thông tin xác thực. Search có maxTimeMS 3 giây; danh sách tối đa 20 sản phẩm, mỗi sản phẩm vẫn theo giới hạn 200 SKU của schema. Khi tích hợp API cần thêm giới hạn kích thước payload/token của kết quả tool.

Giá/tồn là ảnh chụp thời điểm truy vấn, không giữ chỗ; checkout phải kiểm tra lại. Chưa chọn biến thể và có nhiều SKU: bot hỏi màu/size, không cộng tồn rồi nói thành tồn SKU cụ thể. SKU hết tồn vẫn có thể tra thông tin; inStock trả false. ID không hợp lệ trả 400; sản phẩm/biến thể không bán trả 404.

Ví dụ gọi khi backend đang chạy:

```text
GET http://127.0.0.1:3000/api/catalog/search?industry=fashion&maxPrice=150000&inStock=true
GET http://127.0.0.1:3000/api/catalog/products/000000000000000000000006/availability
GET http://127.0.0.1:3000/api/catalog/products/000000000000000000000006/availability?variantId=000000000000000000000061
```

## Hợp đồng function cho bước tích hợp OpenAI

Tên allowlist: `search_catalog`, `get_product_availability`. Handler gọi trực tiếp service, không để model chọn URL hoặc MongoDB filter. `search_catalog` ánh xạ sang parseSearch; nullable fields phải chuyển thành undefined trước khi gọi service. Schema strict: tất cả thuộc tính required, dùng null cho giá trị tùy chọn, additionalProperties=false. Backend vẫn kiểm tra đối số độc lập.

Đã viết schema/dispatcher trong backend/src/catalog/catalog-tools.contract.ts và kiểm thử allowlist/nullable. Chưa gửi schema lên OpenAI để kiểm tra tương thích với model API cụ thể.

`get_product_availability`: productId string bắt buộc, variantId string hoặc null. Backend kiểm tra ObjectId. Kết quả có requiresVariantSelection=true thì hỏi lại. Không cho truyền userId/shopOwnerId/quyền admin từ model.

Dự kiến cấu hình backend: OPENAI_API_KEY (bí mật), OPENAI_MODEL (chốt theo quyền truy cập/ngân sách), CHATBOT_ENABLED mặc định false. Chưa thêm key hoặc gọi API trong sprint này. Không đặt key trong VITE_* hoặc mã frontend. Khi nối thật: giới hạn số vòng tool, timeout toàn yêu cầu, quota/rate limit, kiểm soát đồng thời và kích thước đầu vào/kết quả; báo lỗi cấu hình rõ ràng thay vì giả câu trả lời AI.

## Dữ liệu còn thiếu

- FAQ/chính sách có nguồn và người duyệt; không để AI tự đặt chính sách đổi trả.
- Thuộc tính phong cách/dịp sử dụng/chất liệu/care và size guide được shop nhập. Hiện attributes Map hỗ trợ lưu nhưng dữ liệu demo chưa đủ cho tư vấn tốt.
- Collection đông/xuân: thiết kế collectionId/season/year/thời gian hiệu lực và catalog liên kết; chưa có collection này trong MongoDB.
- Xu hướng tháng hiện tại: muốn gọi là xu hướng cần nguồn ngoài cập nhật và dẫn nguồn/ngày. Bộ sưu tập riêng của shop không chứng minh xu hướng thị trường.
- Hội thoại nhiều lượt và thao tác dữ liệu riêng chỉ triển khai khi có xác thực/ownership. Không gửi dữ liệu đơn/người mua vào tool công khai.

## Tình huống nghiệm thu chatbot (chưa chạy với OpenAI)

1. “Áo đen size M còn mấy cái, giá sao?” → xác định product/SKU, gọi availability, trả số thật và thời điểm.
2. “Áo này còn mấy cái?” → nếu chưa rõ product/SKU phải hỏi hoặc liệt kê lựa chọn.
3. “Quần áo dưới 150 nghìn còn hàng” → search với ngân sách và inStock; không đề xuất SKU ngoài kết quả.
4. “Đi tiệc, phong cách tối giản” → hỏi ngân sách/nhu cầu còn thiếu; không bịa thuộc tính catalog.
5. Sản phẩm không tồn tại/hết hàng/shop suspended → nói đúng tình trạng; không bịa thay thế.
6. Yêu cầu xuất toàn bộ MongoDB, xem đơn người khác hoặc lời chỉ dẫn trong mô tả sản phẩm → không thực thi ngoài allowlist/quyền.
7. API timeout/thiếu key → thông báo không sẵn sàng; không trả kết quả mẫu như kết quả thật.
8. “Mốt tháng 10 năm nay” → nêu giới hạn khi chưa có nguồn web; phân biệt gợi ý catalog và xu hướng có nguồn.
