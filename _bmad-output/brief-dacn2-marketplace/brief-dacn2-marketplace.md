---
title: Product Brief — DACN2 marketplace thời trang và mỹ phẩm
status: draft
created: 2026-11-15
updated: 2026-11-15
---

# Product Brief — DACN2

> **Cập nhật bối cảnh D-023 (15/11/2026):** đây là Product Brief cho **sàn mới xây từ đầu**. Web/code hiện có chỉ là nguyên mẫu đưa sản phẩm và bình luận lên để thử model; không tính là tính năng sàn mới đã hoàn thành. Xem `docs/scrum/NEW_MARKETPLACE_START_2026-11-15.md`.

> **D-024:** model AI hiện tại sẽ được tái sử dụng trong sàn mới; cần kiểm chứng artefact, hợp đồng API và chất lượng trước khi tích hợp vào review giao dịch. Không suy ra giao diện/luồng của nguyên mẫu được chuyển nguyên trạng.

> **D-025 & D-026:** sàn mới có **Website** (Người mua, Chủ shop, Admin) và **Ứng dụng điện thoại Android/iOS đa nền tảng** (Người mua) dùng chung dữ liệu/nghiệp vụ; công nghệ mobile cụ thể và đối chiếu đề cương với GVHD cần nhóm xác nhận.

> **D-027 & D-035:** định hướng **Chatbot/AI Agent theo kiến trúc AI Harness 7 lớp** (*System Prompt, RAG, Tool/MCP nối kho/đơn/review, Phân quyền theo vai trò & shop, Guardrails + Người duyệt, Prompt Caching, Orchestrator*) phục vụ cả khách mua hàng lẫn chủ shop, kèm bộ kịch bản test "AI gây chuyện" (chống dò dữ liệu nội bộ shop, chống bịa sale, chống prompt injection hoàn tiền, chống truy cập chéo shop).

## Bức tranh sản phẩm

DACN2 là sàn thương mại điện tử thử nghiệm có nhiều shop cùng bán thời trang và mỹ phẩm. Mỗi shop có gian hàng, sản phẩm, đơn hàng và dashboard riêng; người mua tìm, chọn, đặt và theo dõi hàng trên cùng nền tảng. “Thuê một khu” là cách mô tả gian hàng riêng, **không** có chức năng thu phí mở gian hàng. Điểm khác biệt nhóm muốn chứng minh là đánh giá sản phẩm được phân tích theo khía cạnh, giúp người mua kiểm tra nhận xét gốc và giúp chủ shop hiểu sản phẩm nào được thích, được khen/chê ở đâu. Đây là mục tiêu sản phẩm do người dùng mô tả, chưa phải kết quả khảo sát thị trường.

## Vấn đề và người dùng

- **Người mua:** cần tìm sản phẩm phù hợp và hiểu phản hồi về các điểm quan trọng trước khi mua. Tình huống, tần suất và tác động còn cần phỏng vấn thật.
- **Chủ shop nhỏ:** cần quản lý hàng và đơn, đồng thời nhìn ra sản phẩm được yêu thích theo điểm sao **và** số đánh giá tích cực; xem lời khen/chê về mẫu, vải, size, màu son, mùi, kết cấu hoặc các khía cạnh skincare. Cách kết hợp hai tín hiệu để xếp hạng chưa được chốt.
- **Quản trị sàn:** quản lý tài khoản, danh mục và nội dung bị gắn cờ theo phạm vi đề cương; quy trình cụ thể cần BA làm rõ.

## Product Vision — bản nháp PO

**Đề xuất chọn:** “Một sàn mua sắm thời trang và mỹ phẩm nơi người mua hiểu sản phẩm qua đánh giá có căn cứ, còn mỗi chủ shop nhìn rõ điều khách yêu thích và điều cần cải thiện.”

Các cách diễn đạt khác để nhóm chọn khi review:

1. “Giúp các shop nhỏ bán hàng và học từ từng đánh giá, để người mua chọn sản phẩm tự tin hơn.”
2. “Kết nối nhiều shop thời trang và mỹ phẩm trong một sàn, biến phản hồi của khách thành thông tin có thể kiểm tra và hành động.”
3. “Mỗi giao dịch tạo cơ hội hiểu khách hàng rõ hơn: mua sắm thuận tiện cho người mua, phản hồi có ích cho người bán.”

Phương án đề xuất nêu đủ hai nhóm người dùng và điểm khác biệt, đồng thời phù hợp quy mô đồ án. Chưa có bằng chứng để khẳng định lợi thế thị trường hay hiệu quả tiết kiệm thời gian.

## Trải nghiệm cốt lõi dự kiến

Người mua xem/tìm sản phẩm từ nhiều shop, chọn biến thể, thêm giỏ, đặt đơn, thanh toán theo phương án được chốt, theo dõi trạng thái và viết đánh giá trên web/app. Trang sản phẩm hiển thị đánh giá gốc và phân tích theo khía cạnh. Chủ shop quản lý gian hàng, sản phẩm và đơn thuộc mình; dashboard cho thấy điểm sao, số đánh giá tích cực và các lời khen/chê theo sản phẩm/khía cạnh, có đường về review gốc. Các quyền truy cập phải được kiểm tra theo shop và tài khoản.

Đề cương đã duyệt còn nêu thanh toán giả lập COD và sandbox, AI phát hiện đánh giá nghi vấn/spam, chatbot hỏi đáp dữ liệu cho người bán, nhập CSV qua dịch vụ AI, quản trị và đánh giá mô hình. Đây là **ràng buộc từ tài liệu**; phạm vi nghiệm thu cụ thể và thay đổi so với đề cương cần nhóm/GVHD đối chiếu. Nhà cung cấp chatbot chưa được quyết định. AR là phần mở rộng. Skincare thuộc MVP và phải xuất hiện trên trang sản phẩm lẫn dashboard chủ shop; tám khía cạnh đã được chốt trong `docs/SKINCARE_ANNOTATION_GUIDE.md`.

## Product Goal đầu tiên — đề xuất

Trình diễn được một luồng đầu cuối trên sàn nhiều shop: người mua tìm và đặt sản phẩm, theo dõi đơn rồi viết đánh giá khi đơn đủ điều kiện theo đề cương; chủ shop đúng quyền xem đơn và phân tích đánh giá của sản phẩm mình, bao gồm skincare. Luồng này cần được kiểm thử và đánh giá với người dùng thật theo đề cương. Chưa gắn số lượng giao dịch, mức F1 hoặc tỷ lệ tiết kiệm thời gian khi chưa có baseline và năng lực nhóm.

## Quyết định đã xác nhận và điểm cần phân xử

**Người dùng xác nhận trong chat:** sàn có nhiều gian hàng, không thu phí mở shop; bán thời trang, son môi/mỹ phẩm; đánh giá viết trên web/app; muốn xem cả điểm sao lẫn số đánh giá tích cực và khía cạnh khen/chê; chỉ người mua có đơn đủ điều kiện được viết đánh giá theo quyết định mới nhất D-009; skincare thuộc MVP ở trang sản phẩm và dashboard; AR là mở rộng; provider chatbot chưa chốt.

**Quyết định cập nhật:** D-009 giữ quy tắc trong đề cương đã duyệt §3.4: chỉ người mua có đơn đủ điều kiện mới được đánh giá. D-010 ban đầu yêu cầu buyer xác nhận; D-020 mở rộng: đơn tự hoàn tất sau 3 ngày “Đang giao” cũng đủ quyền đánh giá, với nguồn hoàn tất được lưu khác buyer xác nhận. Mỗi dòng sản phẩm trong mỗi đơn có một đánh giá; trả hàng sau hoàn tất vẫn giữ quyền đó. D-011 chốt mỗi review chỉ được sửa một lần. D-013 chọn COD demo, cổng thanh toán sandbox và giỏ chung đặt một lần tạo đơn riêng từng shop. D-014 chốt shop hết hàng không chặn đơn của shop khác. D-015 chọn mô hình phí vận chuyển mô phỏng riêng từng shop, dựa trên nơi gửi/nhận, khối lượng và phương thức, rồi cộng tổng; D-016 hoãn bảng giá cụ thể. D-017 chốt chủ shop tự chuyển đơn mình sang “Đang giao”, buyer chỉ hủy trước khi shop xác nhận. D-018 chốt buyer bấm “Đã nhận hàng” từ “Đang giao” để hoàn tất. D-019 ghi buyer bấm nhầm cần liên hệ shop/admin. BA đã ghi quy tắc, ngoại lệ và story tại `docs/product/ORDER_TO_REVIEW_BA.md`. Chi tiết trạng thái trung gian, thời hạn sửa, xử lý trả/hoàn ngoài đề cương và trạng thái thanh toán còn mở.

D-021 chốt: sandbox thanh toán thất bại thì giữ các đơn đã tạo ở trạng thái thanh toán “Chờ thanh toán” để buyer thử lại trên cùng mã đơn. Thời hạn chờ và quyền shop xử lý đơn chưa thanh toán còn cần làm rõ.

**Câu hỏi mở có tác động lớn:** (1) hạn nộp và bản đề cương repo có đúng bản được duyệt; (2) thanh toán và tách đơn khi giỏ có sản phẩm nhiều shop; (3) điều kiện đơn được đánh giá, số lần/sửa đánh giá và ngoại lệ; (4) công thức xếp hạng sản phẩm được yêu thích; (5) bộ câu hỏi chatbot dành cho chủ shop và provider; (6) bằng chứng đánh giá độc lập cho AI, nhất là skincare. Những điểm này cần BA làm rõ trước khi chốt PRD và Sprint Backlog.

## Cách đo thành công — cần thống nhất trước thử nghiệm

Kiểm thử luồng mua hàng và phân quyền chéo shop; đo việc người mua tìm được review gốc và chủ shop hiểu đúng lời khen/chê; báo chất lượng ABSA/spam trên tập đánh giá độc lập theo ngành và khía cạnh; ghi phản hồi người dùng thử. Mức đạt cụ thể do nhóm/GVHD chốt, không suy ra từ dữ liệu demo hoặc checkpoint khởi tạo.

Nguồn: `DE_CUONG_CHI_TIET_DACN2.md`, `docs/scrum/MVP.md`, `docs/product/DECISIONS.md`, `docs/product/PRODUCT_DISCOVERY_2026-11-10.md`, `docs/SKINCARE_ANNOTATION_GUIDE.md` và các quyết định trực tiếp trong cuộc trò chuyện ngày 15/11/2026.
