# Backend thương mại điện tử — MongoDB

Hồ sơ mỹ phẩm và công cụ chatbot cập nhật 20/10/2026: [COSMETIC_CATALOG.md](../docs/COSMETIC_CATALOG.md). `db:seed-cosmetics` thêm 6 sản phẩm hoàn toàn giả lập; `db:seed-cosmetic-references` thêm 20 hồ sơ sản phẩm thật có nguồn và 24 mặt hàng demo với giá/tồn giả lập. Có INCI theo nguồn cho một phần catalog; chưa fine-tune model.

NestJS + Mongoose, tách riêng Review Lab (FastAPI cổng 8000). Backend này dùng cổng 3000.
Hiện có **10 schema**, gồm `catalogProfiles` dùng chung giữa các shop, index, script khởi tạo/seed, API đọc catalog/review, phiên đăng nhập và dashboard theo quyền shop.
Đã có worker nền gọi FastAPI BamiBERT thật, lưu reviewAnalyses và API tổng hợp sản phẩm.
Đã có API đăng ký/login/logout/me, tạo shop và đọc review theo ownership. Chưa có checkout, tạo review hoặc worker Redis. Xem [tài khoản và phân quyền](../docs/AUTH.md), [luồng AI](../docs/PRODUCT_AI.md)
và [báo cáo rà MongoDB/API](../docs/scrum/MONGODB_API_AUDIT.md).

## Chạy local

Yêu cầu Node.js 22+, MongoDB 8 qua Docker Desktop hoặc MongoDB riêng/Atlas.
Trong PowerShell:

```powershell
cd E:\Code\DACN2\backend
pnpm.cmd install --frozen-lockfile
Copy-Item .env.example .env
docker compose up -d
pnpm.cmd run db:init
pnpm.cmd run db:seed
pnpm.cmd run build
pnpm.cmd start
```

Nếu dùng Atlas/MongoDB riêng: sửa `MONGODB_URI` trong `.env`, bỏ lệnh Docker.
Seed chỉ chấp nhận tên database `dacn2_demo`. **Không tự chạy seed khi API khởi động**.
Seed dùng ID cố định, chỉ thêm document chưa có; chạy lại giữ nguyên dữ liệu đã tồn tại.
Đây là dữ liệu demo do nhóm tạo; tên/email/địa chỉ không đại diện người dùng thật.
Tài khoản seed không có mật khẩu đăng nhập được công bố, chưa có chức năng đăng nhập.
Giá và tồn kho demo không lấy từ Shopee; đơn demo không phải giao dịch thật và không tự trừ stock.
Analysis seed chỉ có trạng thái `pending`, không giả kết quả BamiBERT.

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/health
Invoke-RestMethod http://127.0.0.1:3000/api/catalog/categories
Invoke-RestMethod 'http://127.0.0.1:3000/api/catalog/products?industry=fashion&page=1&limit=20'
Invoke-RestMethod http://127.0.0.1:3000/api/catalog/products/000000000000000000000006
```

`db:init` tạo collection và index, không tự drop index. Nếu dữ liệu cũ vi phạm unique index,
script báo lỗi; cần kiểm tra dữ liệu trước. Không xóa volume MongoDB để xử lý lỗi.
Compose chỉ mở cổng loopback để phát triển; không phải cấu hình triển khai công khai.
API đọc catalog, review, health và dashboard demo; giao diện cửa hàng đã nối với các API này.

## Đọc đánh giá và dashboard demo

`GET /api/catalog/products/:id/reviews?page=1&rating=4`: chỉ review published của sản phẩm active,
10 review/trang; rating tùy chọn 1–5. Summary tính trên mọi mức sao của sản phẩm, không theo
bộ lọc rating. Danh tính người mua được thay bằng mã hiển thị; không trả email, buyerId/orderId.
Nhận diện đơn đã mua dựa trên buyer, shop, sản phẩm, SKU và trạng thái completed của order.

`GET /api/demo/seller/reviews?page=1&productId=...&rating=4`: cần `ENABLE_DEMO_DASHBOARD=true`
trong `.env`, database tên `dacn2_demo`; chỉ xem seed/synthetic của shop demo ID cố định.
Đây không phải API dashboard cho tài khoản thật. Không nhận shopId hay userId từ client để
giả lập xác thực. API thật cho chủ shop phải có auth + kiểm tra ownership trước khi mở rộng.

Trang `frontend/seller.html` sử dụng endpoint có phiên `/api/seller/reviews`. API demo cũ còn phục vụ dữ liệu seed khi bật cờ. Thống kê tính theo sản phẩm đã chọn,
không theo lọc sao; total/items tính theo cả hai bộ lọc. Không cộng review seed vào ratingSummary
của sản phẩm. Summary trang review có demoCount và giao diện đánh dấu rõ dữ liệu demo.
Dashboard demo đọc analysis cùng reviewRevision, bản mới nhất theo createdAt/_id. Worker đã
gọi model thật khi ABSA_AUTO_ANALYZE=true; summary sản phẩm chọn model đang phục vụ, hoặc cache
gần nhất khi offline. Cần thống nhất cách chọn modelVersion giữa dashboard và summary trước
dashboard nhiều phiên bản. Chưa có model spam; không tạo kết quả spam giả.

## Kiểm tra

```powershell
pnpm.cmd test
```

Tests validate schema trực tiếp, không cần MongoDB. Kiểm tra lưu dữ liệu/index thực tế bằng
`db:init`, `db:seed` và API sau khi MongoDB chạy. Unique index chỉ được MongoDB thực thi sau
khi tạo index; `validate()` không kiểm tra tính duy nhất giữa các document hay foreign key.
Chi tiết thiết kế và các ràng buộc nghiệp vụ cần triển khai: [MONGODB_DESIGN.md](../docs/MONGODB_DESIGN.md).

Tham khảo kỹ thuật: [NestJS MongoDB](https://docs.nestjs.com/techniques/mongodb),
[Mongoose validation](https://mongoosejs.com/docs/validation.html),
[MongoDB data modeling](https://www.mongodb.com/docs/manual/data-modeling/best-practices/).
# Công cụ catalog cho chatbot (Sprint 1)

Kiểm thử với API đang chạy và database demo đã seed: `pnpm test:integration`.
Bộ test HTTP chỉ đọc, cần sản phẩm demo ID `000000000000000000000006` có nhiều SKU và ít nhất một SKU còn tồn. Không chạy bộ này trên dữ liệu production. Có thể đặt `TEST_API_URL` cho địa chỉ API demo khác.
Ngày 12/10/2026: 6/6 test tích hợp đạt với MongoDB Docker. Bao gồm aggregation tìm kiếm và đối chiếu giá/tồn API với product detail; fixture shop suspended/SKU inactive chưa có trong bộ tích hợp.

`GET /api/catalog/search?q=Áo&industry=fashion&maxPrice=150000&inStock=true` tìm SKU trong ngân sách.
`GET /api/catalog/products/:id/availability?variantId=...` tra giá/tồn tại thời điểm kiểm tra; bỏ variantId để nhận lựa chọn.
Hai endpoint này chỉ đọc sản phẩm active thuộc shop active và SKU active. Giới hạn search mặc định 8, tối đa 20.
Contract và dispatcher OpenAI: `src/catalog/catalog-tools.contract.ts`. Chưa có vòng gọi OpenAI hay giao diện chatbot.
Xem [thiết kế chatbot](../docs/CHATBOT_DESIGN.md) và [kế hoạch sprint](../docs/scrum/SPRINT_PLAN.md).

