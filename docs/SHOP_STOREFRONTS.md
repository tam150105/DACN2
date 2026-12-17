# Trang riêng của shop và tùy chỉnh giao diện

Mây là ứng dụng nhiều shop: `store.html` là trang chung, `store.html?shop=<slug>` là trang riêng. Các liên kết từ danh sách shop và thẻ sản phẩm mở đúng gian hàng. Trang riêng chỉ tải sản phẩm của shop active; không trả catalog toàn ứng dụng khi shop không tồn tại. Chatbot nhận `shopId` tương ứng và dùng kiểm tra phạm vi ở backend hiện có. Chưa kiểm thử provider AI trực tiếp trong thay đổi này.

Người bán đăng nhập rồi mở `seller.html#storefront-editor` → **Trang trí shop**. Có thể chỉnh:

- Màu chủ đạo, tiêu đề, lời chào, giới thiệu.
- Hai bố cục banner; đường dẫn ảnh HTTPS cho banner và logo.
- Bật/tắt, đổi thứ tự khối giới thiệu và sản phẩm nổi bật.
- Chọn tối đa 12 sản phẩm active của chính shop, trong tối đa 200 lựa chọn đầu tiên.
- Xem trước, lưu nháp và xuất bản.

Không tự thay đổi giao diện hiện tại của các shop. Shop chưa cấu hình có giao diện mặc định. Ảnh mặc định là minh họa, không giả ảnh hàng hóa. Bản đầu chưa có kéo thả tự do, upload ảnh, thư viện template hoặc chỉnh CSS/HTML tùy ý.

## Dữ liệu và API

Trong collection `shops`: `storefrontDraft`, `storefrontPublished`, `storefrontVersion`. Khách chỉ nhận bản published. Lưu nháp không tác động bản công khai; xuất bản lưu cả draft và published. Version riêng giúp từ chối ghi đè từ cửa sổ cũ (409), không dùng chung version của cài đặt chatbot.

- `GET /api/catalog/shops?page=1&limit=6`: shop active, chỉ dữ liệu công khai.
- `GET /api/catalog/shops/:slug`: banner/nội dung published, sản phẩm nổi bật còn active, số sản phẩm.
- `GET /api/catalog/shops/:slug/products?page=1&limit=50`: catalog theo shop; từ chối tham số shopId giả mạo.
- `GET /api/seller/storefront`: draft/published/version và danh sách chọn sản phẩm; cần phiên chủ shop.
- `POST /api/seller/storefront`: `{action:'draft'|'publish', version, storefront:{...}}`. Chủ shop lấy từ phiên, không nhận ownerId/shopId từ client.

Phần catalog chung cũng loại sản phẩm của shop suspended. Giỏ thử nghiệm dùng chung trên thiết bị; bấm giỏ trong trang riêng đưa về giỏ ở trang chung để hiển thị đủ mặt hàng từ nhiều shop.

Nội dung là văn bản React escape; không nhận HTML/JS hoặc CSS tùy ý. Màu giới hạn hex, bố cục/khối có allowlist, ảnh chỉ URL HTTPS hoặc `/illustrations/...`. Backend không tải ảnh từ URL. Ảnh hỏng có fallback. Chưa có dịch vụ lưu trữ ảnh/media của riêng hệ thống.

Kiểm tra: `pnpm.cmd test` và `pnpm.cmd test:integration` trong backend; `pnpm.cmd build` trong frontend. Bộ HTTP tạo database test ngẫu nhiên riêng để kiểm tra ownership, nháp/xuất bản, version cũ, sản phẩm ngoại shop, URL/CSS không hợp lệ và shop suspended.
