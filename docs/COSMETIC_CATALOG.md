# Dữ liệu mỹ phẩm cho chatbot

Ngày cập nhật: 20/10/2026. Đây là bước chuẩn hóa catalog MongoDB và công cụ truy xuất, chưa fine-tune chatbot hay BamiBERT.

## Catalog tham khảo sản phẩm thật

Đã bổ sung 20 hồ sơ từ CeraVe, Hada Labo, Cocoon, La Roche-Posay và Watsons. Nguồn cụ thể, ngày kiểm tra và dữ liệu đã biên soạn nằm trong `backend/src/scripts/cosmetic-reference-data.ts`. Không nhập nội dung review, số sao, số bán hay ảnh của các website nguồn.

- Collection `catalogProfiles` giữ thông tin chung, không có giá hoặc tồn kho. `products.catalogProfileId` tham chiếu hồ sơ; mỗi product vẫn thuộc một shop và giữ SKU/giá/tồn riêng. API catalog và công cụ chatbot đọc hồ sơ chung tại thời điểm truy vấn, không giữ bản sao thành phần trên từng shop.
- 24 mặt hàng demo liên kết 20 hồ sơ, 4 hồ sơ có ở cả hai shop demo. Giá, SKU, stock và mối quan hệ shop–hãng đều giả lập. `offerMode=demo` được truyền cho chatbot và thông báo ngay dưới giá trên giao diện.
- `ingredientStatus`: `complete` = toàn bộ danh sách theo nguồn đã biên soạn; `partial` = rút gọn; `not_provided` = chưa biên soạn. Không đồng nghĩa đã xác minh công thức lô hàng. Hiện có 5 complete, 1 partial, 14 not_provided.
- `sourceType=reference`, `sourceUrl`, `sourceCheckedAt` ghi provenance. Seller không được tự nhận nguồn `reference` hay sửa sản phẩm liên kết hồ sơ qua API seller hiện tại; quy trình quản lý catalog chung cần phát triển riêng sau này.
- Skin type để trống khi nguồn chưa xác định; da nhạy cảm là tình trạng người dùng cung cấp, không ép vào loại da. Nhãn nhu cầu chỉ giúp truy xuất, không tự chứng minh phù hợp với khách.
- Một số quy cách chưa xác minh được được ghi rõ trên SKU demo. Không tự suy dung tích từ tên dòng sản phẩm.

Thêm dữ liệu (MongoDB demo cần replica set để transaction):

```powershell
cd E:\Code\DACN2\backend
pnpm.cmd run db:seed-cosmetic-references
```

Seed kiểm tra trước toàn bộ document, ghi trong transaction, chỉ thêm ID chưa có, không cập nhật/ghi đè dữ liệu đã tồn tại. Chạy lại không tạo trùng. Muốn sửa hồ sơ sau này cần migration có kiểm soát; sửa file nguồn rồi chạy lại không tự thay MongoDB.

Nguồn: [Hada Labo](https://hadalabo.com.vn/danh-muc/dong-san-pham/advanced-nourish/), [CeraVe](https://www.cerave.com.vn/cham-soc-da/lam-sach/sua-rua-mat-danh-cho-da-dau), [Cocoon](https://cocoonvietnam.com/san-pham/nuoc-bi-dao-can-bang-da-310ml), [La Roche-Posay](https://www.larocheposay.vn/hyalu-b5/serum-hyalu-b5), [Watsons](https://www.watsons.vn/vi/hada-labo-gel-hada-labo-d%C6%B0%E1%BB%A1ng-%E1%BA%A9m-cho-da-m%E1%BB%A5n-nh%E1%BA%A1y-c%E1%BA%A3m-acne-care-calming-gel-cream-50g/p/BP_215197).

## Hồ sơ sản phẩm

`products.cosmeticDetails` chỉ dùng cho ngành `beauty`; sản phẩm cũ có thể chưa có hồ sơ. API tạo/sửa sản phẩm của seller nhận trường này và vẫn kiểm tra ownership của shop.

| Trường | Nội dung |
|---|---|
| productType | cleanser, toner, serum, moisturizer, sunscreen, lip_care, lip_makeup, other |
| ingredientList | Bảng thành phần INCI đầy đủ từ tài liệu sản phẩm |
| keyIngredients | Thành phần nổi bật; không thay thế INCI đầy đủ |
| skinTypes | normal, dry, oily, combination; người dùng tự cung cấp loại da |
| concerns | acne, fine_lines, dryness, sun_protection, lip_care, makeup |
| benefits / usageInstructions / warnings | Công dụng được mô tả, cách dùng và lưu ý từ nguồn sản phẩm |
| sourceType / sourceLabel / sourceUrl | demo, seller_provided hoặc reference; tên nguồn và URL HTTP(S) tùy chọn |
| ingredientStatus / sourceCheckedAt | Độ đầy đủ của INCI và ngày ghi nhận nguồn |

Chuỗi rỗng hoặc danh sách rỗng có nghĩa là thiếu thông tin, không có nghĩa sản phẩm an toàn hoặc không chứa chất gây kích ứng. Thông tin người bán chưa được kiểm chứng độc lập. Không suy loại da từ selfie.

## Truy xuất và giao diện

- `GET /api/catalog/search?skinType=dry&concern=dryness&inStock=true`: lọc theo nhãn catalog; bộ lọc này tự giới hạn ngành beauty.
- `GET /api/catalog/products/:id/knowledge`: chi tiết công khai gồm INCI, cách dùng và nguồn; chỉ trả sản phẩm và shop active.
- Chatbot có `search_catalog`, `get_product_details`, công cụ tra giá/tồn. Backend tiếp tục giới hạn shop khi hội thoại thuộc shop.
- Prompt yêu cầu tra chi tiết trước khi tư vấn cụ thể thành phần/cách dùng; thiếu dữ liệu thì nói rõ. Quy tắc prompt không bảo đảm mọi câu trả lời của provider đều đúng; cần đánh giá hội thoại thực tế riêng.
- Chi tiết sản phẩm trên store hiển thị hồ sơ và “Chưa cung cấp” cho thông tin trống.

## Dữ liệu thử

Sau khi MongoDB và marketplace demo đã sẵn sàng, chạy trong thư mục backend:

```powershell
pnpm.cmd run db:seed-cosmetics
```

Script chỉ chạy trong `dacn2_demo`, thêm 6 sản phẩm skincare giả lập vào hai shop demo Nắng Lip Studio và Petal Beauty, cùng 5 danh mục. Chạy lại không ghi đè sản phẩm cũ và không tạo trùng. Các nhãn nhu cầu/loại da chỉ minh họa truy xuất. INCI, thành phần nổi bật và cách dùng để trống vì chưa có tài liệu sản phẩm thật.

## Việc tiếp theo

1. Chọn sản phẩm thật và nhập hồ sơ từ nhãn/tài liệu chính hãng, lưu nguồn; không tự tạo thành phần hoặc công dụng.
2. Kiểm thử chatbot với câu hỏi thiếu loại da/ngân sách, thành phần muốn tránh, sản phẩm thiếu INCI, truy vấn liên shop và dữ liệu demo. Lần kiểm tra này dùng provider giả lập trong test, chưa kiểm tra câu trả lời API Gemini trực tiếp.
3. Nếu mở rộng BamiBERT sang review skincare, chuẩn bị dữ liệu gán nhãn và tập đánh giá riêng trước khi quyết định fine-tune.
