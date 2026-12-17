# Chọn nhà cung cấp chatbot

Trong trang `/seller.html`, mục **Cài đặt chatbot AI** có hai ô chọn nhà cung cấp và model.
Lựa chọn được lưu tại `shops.chatbotProvider` và `shops.chatbotModel` trong MongoDB.
GET/POST `/api/seller/chatbot-settings` yêu cầu phiên đăng nhập và shop đang hoạt động của chính người dùng.
Backend chỉ nhận cặp provider/model trong allowlist; không nhận shopId, API key hoặc endpoint từ trình duyệt.

API key cấu hình trong `backend/.env`: `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`.
Khởi động lại backend sau khi thay đổi biến môi trường. Không đưa key vào Git.
Giao diện chỉ hiển thị trạng thái có key; trạng thái này không xác nhận key còn hợp lệ, có số dư hoặc có quyền dùng model.

Đã triển khai adapter Gemini bằng REST generateContent và function calling. OpenAI/Claude mới lưu cấu hình.
`chatAvailable` đúng khi shop chọn Google và backend có key; đây không phải kiểm chứng quota/quyền model.
`connectionVerified` vẫn false vì endpoint cài đặt không gọi Google. Lưu cấu hình không gọi API bên ngoài.
Khung thử chat dưới cài đặt chỉ tra catalog của shop đang đăng nhập. Shop chưa có sản phẩm sẽ không nhận đề xuất sản phẩm của shop khác.
Widget **Hỏi Mây AI** tại `/store.html` tra catalog công khai toàn sàn và dùng Gemini 3.5 Flash-Lite cố định.
Lựa chọn model của từng shop chỉ áp dụng chat có `shopId`; không thay đổi widget toàn sàn.
BamiBERT tiếp tục xử lý ABSA bằng model riêng, không thay đổi theo lựa chọn này.

Danh sách được kiểm tra theo tài liệu ngày 12/10/2026; quyền truy cập thực tế phụ thuộc tài khoản API:

- [OpenAI models](https://developers.openai.com/api/docs/models)
- [Gemini models](https://ai.google.dev/gemini-api/docs/models)
- [Claude models](https://platform.claude.com/docs/en/models/overview)
