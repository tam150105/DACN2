# Xác thực và quyền sở hữu shop

Ngày triển khai: 12/10/2026. Phần nền của Sprint 2 được chuẩn bị sớm theo yêu cầu tiếp tục triển khai; không coi toàn bộ Sprint 1/2 đã nghiệm thu.

## Cách thử

Mở http://127.0.0.1:5173/account.html → Đăng ký → nhập tên/email/mật khẩu 10–128 ký tự → tài khoản người mua. Có thể mở shop bằng tên và slug; sau đó vào Kênh người bán. Shop mới chưa có sản phẩm/review, nên dashboard rỗng là đúng. 41 review demo trước đó vẫn thuộc shop demo, không tự chuyển sang tài khoản mới.

Đăng xuất trên trang tài khoản. Cookie phiên không lưu ở localStorage, không trả token trong JSON. Tài khoản seller@example.invalid/buyer@example.invalid của seed có mật khẩu ngẫu nhiên không công bố; không ghi đè mật khẩu của các tài khoản này trong lần triển khai.

## API đã cài

| API | Quyền | Thành công / lỗi chính |
|---|---|---|
| POST /api/auth/register | Công khai, giới hạn lượt | 201 user DTO; 400 sai dữ liệu; 409 email đã có; không chấp nhận roles/status |
| POST /api/auth/login | Công khai, giới hạn lượt | 200 {user} + Set-Cookie; 401 sai thông tin hoặc disabled |
| GET /api/auth/me | Phiên hợp lệ | 200 {user}; 401 không có/hết hạn/thu hồi/disabled |
| POST /api/auth/logout | JSON, giới hạn lượt | 200 {ok:true}; xóa cookie và tokenHash trong DB; idempotent nếu không có phiên |
| GET /api/seller/shop | seller + shop active thuộc tài khoản | 200 ID/tên/slug; 401 chưa đăng nhập; 403 không có quyền/shop |
| POST /api/seller/shop | Người dùng đăng nhập | 201 shop mới và thêm vai trò seller; 400 sai dữ liệu; 409 slug/owner trùng |
| GET /api/seller/reviews | seller + ownership + shop active | 200 reviews đúng shop; productId ngoài shop trả 404; không tin shopId/userId query |

Register body: `{email,password,displayName}`. Login: `{email,password}`. Tạo shop: `{name,slug}`. Các endpoint ghi dùng application/json. Các endpoint phiên/dashboard riêng gửi Cache-Control: no-store.

## MongoDB: 9 collection

Thêm sessions vào 8 collection ban đầu:

```text
sessions
  _id: ObjectId
  userId: ObjectId -> users
  tokenHash: SHA-256 của token ngẫu nhiên 32 byte
  expiresAt: Date (8 giờ)
  createdAt, updatedAt
index: tokenHash unique; expiresAt TTL 0; userId + createdAt
```

`pnpm db:init` tạo collection/index, không xóa dữ liệu/index cũ. TTL MongoDB dọn bất đồng bộ; backend luôn kiểm tra expiresAt > now nên không chấp nhận phiên đã hết hạn dù chưa dọn. Mỗi request có guard đọc lại trạng thái/roles user; khóa tài khoản có hiệu lực ngay. Đăng xuất chỉ thu hồi phiên hiện tại.

Mật khẩu băm scrypt với salt ngẫu nhiên 16 byte, khóa 64 byte và so sánh timingSafeEqual. Token phiên ngẫu nhiên 32 byte base64url, DB chỉ giữ SHA-256. Cookie HttpOnly, SameSite=Strict, Path=/api, Max-Age=28800; thêm Secure khi NODE_ENV=production và dùng HTTPS.

Kiểm tra browser Origin theo AUTH_ALLOWED_ORIGINS; local mặc định 127.0.0.1/localhost cổng 5173/3000. Chặn Sec-Fetch-Site=cross-site và yêu cầu ghi khác application/json. API client không phải trình duyệt được bỏ Origin nhưng vẫn cần phiên/quyền khi truy cập dữ liệu riêng. Không bật CORS wildcard hoặc tin X-Forwarded-For làm danh tính.

Auth limiter: 15 lần/IP/phút trên register/login/logout, lưu trong bộ nhớ một process; nhiều instance cần Redis/store chung. Chưa có xác thực email, quên/đổi mật khẩu, MFA, quản lý/thu hồi mọi phiên, admin UI, danh sách thiết bị hay cơ chế chống đăng ký hàng loạt ở mức triển khai công khai. Không coi bản local là cấu hình production đã nghiệm thu.

Tạo shop có hai bước ghi (shop và thêm seller role), chưa transaction trên MongoDB standalone. Retry cùng slug của chủ sở hữu có thể hoàn tất gán role nếu bước trước bị gián đoạn; không sửa shop của người khác. Khi triển khai replica set/checkout, cân nhắc giao dịch cho luồng này.

## Kiểm thử

- Unit: mật khẩu đúng/sai/salt; từ chối tự gán admin; cookie; Origin/form; limiter.
- Tích hợp: chạy NestJS với database riêng dacn2_auth_test_<random>, tạo hai user/shop; kiểm tra cookie/hash, buyer 403, shop B không đọc A dù giả shopId/userId/productId, shop suspended 403, logout/disabled 401. Tự dọn database test đúng tên sau chạy, không thay dacn2_demo.
- `pnpm test`: unit + schema. `pnpm test:integration`: API catalog đang chạy ở 3000 và bộ auth database riêng; cần MongoDB Docker sẵn sàng. Không dùng database production cho test.
- UI: đã mở trang tài khoản và kiểm tra chuyển form đăng nhập/đăng ký; không tạo tài khoản người dùng qua UI trong lượt kiểm tra này. Luồng submit đã kiểm tra qua HTTP; chưa nghiệm thu end-to-end trình duyệt đăng ký/tạo shop/đăng xuất.

Dashboard demo cũ /api/demo/seller/reviews vẫn chỉ mở khi ENABLE_DEMO_DASHBOARD=true và DB tên dacn2_demo, chỉ đọc seed/synthetic. Frontend seller.html nay dùng /api/seller/reviews theo phiên. Tắt demo flag khi triển khai công khai.
