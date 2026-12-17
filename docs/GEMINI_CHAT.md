# Chatbot Gemini với MongoDB

Luồng: frontend → POST `/api/chat` → kiểm tra JSON/phạm vi/hạn mức → MongoDB catalog ban đầu → Gemini generateContent → tool request → backend tra MongoDB → Gemini trả lời → frontend.
Gemini không nhận MongoDB URI hoặc quyền truy vấn trực tiếp. Hai tool allowlist là `search_catalog` và `get_product_availability`.
Endpoint không đọc đơn hàng, người mua hoặc dữ liệu đăng nhập. Không có tool ghi dữ liệu, tìm web hay xác nhận xu hướng hiện tại.

## Sử dụng

1. Đặt `GEMINI_API_KEY` trong `backend/.env`, khởi động backend bằng `pnpm start` sau `pnpm build`.
2. Mở `/store.html` → **Hỏi Mây AI** để hỏi toàn catalog công khai. Model cố định Gemini 3.5 Flash-Lite.
3. Trong `/seller.html`, chọn Google Gemini/model và lưu, rồi thử khung chat phía dưới. Khung này chỉ tra sản phẩm của shop hiện tại.
4. Ví dụ: “Áo thun cotton màu đen size M giá bao nhiêu, còn bao nhiêu chiếc?” hoặc “Tôi cần áo đi học dưới 200.000đ”.

Body gồm `message` 1–2.000 ký tự, `history` tối đa 10 tin (user/model, mỗi tin tối đa 4.000 ký tự), `shopId` tùy chọn.
Server luôn đọc provider/model của shop từ DB; client không được gửi model, endpoint hoặc key.
Không có shopId: phạm vi toàn catalog công khai. Có shopId: chỉ shop active đó; model/tool không thể mở rộng phạm vi.
Giá/tồn kho không giữ chỗ và không bao gồm voucher. BamiBERT phân tích review chạy riêng.

## Giới hạn MVP

- Public chat không yêu cầu đăng nhập; JSON + kiểm tra origin và giới hạn IP trong tiến trình.
- 10 yêu cầu/phút/IP, 100/ngày UTC/IP, tổng 1.000/ngày UTC/tiến trình; một yêu cầu đang chạy/IP.
- Các bộ đếm reset khi khởi động lại; production cần Redis, ngân sách API phía nhà cung cấp và chống abuse mạnh hơn.
- Tối đa 4 lượt generate, 6 tool call, thời gian gọi Gemini tổng 45 giây, 2.048 token output/lượt.
- Mỗi search tối đa 8 sản phẩm, mỗi sản phẩm tối đa 20 SKU; trả cờ giới hạn và không suy ra toàn bộ kho từ tập con này.
- Ngữ cảnh chỉ chứa trường công khai được chọn, giới hạn độ dài thuộc tính. Lịch sử chỉ giữ trên state trình duyệt, không lưu DB.
- Câu trả lời render dạng text React; sản phẩm đã tra cứu lấy từ kết quả backend, không dùng URL model tự tạo.
- Prompt yêu cầu hỏi lại màu/size, phân biệt demo và không bịa giá/chính sách. Đây không phải bảo đảm model không bao giờ nhầm.
- HTTP lỗi/429/quota/timeout được hiển thị; không giả câu trả lời thành công khi Gemini lỗi.
- OpenAI và Claude chưa triển khai adapter trò chuyện. `chatAvailable` chỉ phản ánh cấu hình/key hiện có, không đảm bảo key/quota hợp lệ.

## Kiểm thử

`pnpm test`: kiểm tra body, tool loop, ID/thought signatures, timeout/error sanitization, giới hạn lượt, ngữ cảnh công khai.
`pnpm test:integration`: database riêng, kiểm tra phạm vi shop và tool allowlist, Gemini giả lập không phát sinh lời gọi trả phí.
Kiểm tra live trên trình duyệt được thực hiện riêng; có thể phát sinh phí theo hạn mức API.

Kết quả live ngày 12/10/2026: key ban đầu bị HTTP 402 `RESOURCE_EXHAUSTED` vì prepaid credits hết.
Sau khi người dùng thay key và backend khởi động lại, smoke test đã trả lời thành công bằng Gemini 3.5 Flash-Lite:
áo thun cotton đen size M giá 120.000 VND, tồn 20, đúng catalog MongoDB demo.
Lượt này dùng catalog ban đầu từ DB, không cần tool call bổ sung (`toolCalls: 0`); không coi nó là bằng chứng riêng cho function calling live.
API danh sách model xác thực key không chứng minh đủ số dư generateContent; vẫn hiển thị lỗi quota/billing khi gặp.
Script manual `node --env-file=.env integration/gemini-live-smoke.cjs` chỉ đọc catalog và thử tạo câu trả lời, có thể tiêu hao quota.

Tham chiếu: [Gemini function calling](https://ai.google.dev/gemini-api/docs/generate-content/function-calling).
