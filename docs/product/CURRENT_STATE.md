# Báo cáo hiện trạng sản phẩm DACN2

Snapshot: 01/11/2026, Asia/Saigon. Phương pháp: đọc đề cương, sáu tệp Scrum, tài liệu chức năng, module/controller/UI và artifact model. Đây là rà tĩnh, chưa chạy ứng dụng, build, test, DB hay API thật; kết quả test cũ là ghi nhận từ tài liệu. Không sửa code.

Cập nhật quyết định 09/11/2026: người dùng xác nhận đề cương đã duyệt, AR chỉ là mở rộng và provider chatbot chưa quyết định. Các bằng chứng mã nguồn bên dưới vẫn là snapshot 01/11, chưa được rà lại ngày 09/11. Xem [DECISIONS](DECISIONS.md).

Cập nhật phạm vi 15/11/2026: người dùng xác nhận skincare thuộc MVP (D-007). Nhận định C01 và đề xuất bước 1 bên dưới là snapshot cũ về điểm chưa rõ tại 01/11; phạm vi đã được giải quyết, tiêu chí nghiệm thu skincare còn mở. Chưa rà lại mã nguồn ngày 15/11.

## Kết luận

Sản phẩm đã có nền catalog, tài khoản, review đọc, ABSA, cửa hàng shop và adapter chatbot công khai. Chưa chứng minh được một MVP đầu cuối tạo đơn–review hợp lệ–phân tích–xử lý phản hồi. Phạm vi triển khai đang rộng hơn son môi và có AR/Skin Lab, trong khi các nghĩa vụ đề cương như spam/nghi vấn, hỏi đáp dữ liệu người bán và đánh giá độc lập chưa có bằng chứng hoàn tất trong lần rà này. Không đủ cơ sở công bố tỷ lệ hoàn thành hay nghiệm thu sprint.

## Bằng chứng hiện thực

| ID | Hạng mục và kết luận có giới hạn | Nguồn đã kiểm tra |
|---|---|---|
| E01 | Đề cương nêu ba vai trò, ba tầng AI, ban đầu beauty là son môi, COD+sandbox, CSV, baseline và thử 3–5 người thật. Các thông tin hành chính/nhân sự/ngưỡng đánh giá còn chỗ điền; chưa xác minh bản được duyệt | [Đề cương §1, §3–5, §9](../../DE_CUONG_CHI_TIET_DACN2.md) |
| E02 | Scrum có MVP dự thảo, UC-01…20, GAP-01…10 và S1-01…09; 7 sprint đến 30/11 là dự báo, chưa có năng lực nhóm. Không thấy board Sprint 2/3 trong `docs/scrum` | [MVP](../scrum/MVP.md), [plan](../scrum/SPRINT_PLAN.md), [S1](../scrum/SPRINT_01.md), [UC](../scrum/USE_CASES.md), [audit](../scrum/MONGODB_API_AUDIT.md), [wireframes](../scrum/WIREFRAMES.md) |
| E03 | Auth/register/login/logout/me, mở shop và dashboard review theo ownership có controller/service và được đăng ký. Không suy ra đã nghiệm thu toàn bộ auth | [AppModule](../../backend/src/app.module.ts), [auth controller](../../backend/src/auth/auth.controller.ts), [AUTH](../AUTH.md) |
| E04 | Catalog đọc có kiểm tra shop active; tools tìm/tra SKU; hồ sơ mỹ phẩm, catalog tham khảo và storefront có hiện thực. `SellerProductsController` có POST/PATCH trong file nhưng không có trong đăng ký `AppModule`; chưa có cơ sở coi CRUD sản phẩm được expose | [catalog controller](../../backend/src/catalog/catalog.controller.ts), [tools](../../backend/src/catalog/catalog-tools.service.ts), [seller products](../../backend/src/catalog/seller-products.controller.ts), [AppModule](../../backend/src/app.module.ts), [storefront](../../backend/src/catalog/storefront.controller.ts) |
| E05 | Giỏ ở localStorage, UI ghi rõ chưa đặt hàng/thanh toán. Có schema carts/orders nhưng không thấy controller checkout/order/payment được đăng ký | [UI giỏ](../../frontend/src/store/main.jsx), [schema đơn](../../backend/src/order/order.schema.ts), [AppModule](../../backend/src/app.module.ts) |
| E06 | Review có API đọc công khai/seller/demo, schema revision/provenance; controller đã đọc chỉ có GET. Chưa có API gửi/sửa review/phản hồi được đăng ký; schema không chứng minh người dùng đã tạo review hợp lệ | [review controller](../../backend/src/review/review.controller.ts), [schema](../../backend/src/review/review.schema.ts), [AppModule](../../backend/src/app.module.ts) |
| E07 | Worker NestJS gọi FastAPI, ghi theo revision/model/taxonomy `absa-13-v1`; summary dùng cache. Dashboard đọc analysis gần nhất theo thời điểm, cần xác minh sự nhất quán khi nhiều model. Chưa phải Redis queue | [AI service](../../backend/src/analytics/product-ai.service.ts), [review controller](../../backend/src/review/review.controller.ts), [PRODUCT_AI](../PRODUCT_AI.md) |
| E08 | Checkpoint nguồn có cấu hình BamiBERT 13 đầu, `smoke:false`, model card có `training_complete:true` và test metrics; API chọn model qua `ABSA_MODEL_DIR`/thư mục mặc định nên không khẳng định checkpoint đang phục vụ. Metadata này không chứng minh chất lượng trên người dùng thật | [config](../../bamibert_source_sqrt_capped/config.json), [model card](../../bamibert_source_sqrt_capped/model_card.json), [run](../../bamibert_source_sqrt_capped/run.json), [FastAPI](../../review_lab/api.py) |
| E09 | Skincare 17 đầu có checkpoint khởi tạo; tài liệu gọi rõ chưa train. Gói Qwen hỗ trợ 10.616 câu ghi reviewed/gold/eligible false và chưa kiểm chứng độ chính xác; chưa có bằng chứng chạy full pilot trong phiên này | [17 heads](../BAMIBERT_SKINCARE_17_HEADS.md), [batch README](../../artifacts/skincare35000_llm_batch_20261031/README.md) |
| E10 | Chat cài adapter Gemini và ba tools catalog đọc; cấu hình có OpenAI/Claude nhưng tài liệu chỉ lưu lựa chọn. Chat theo shopId vẫn là catalog công khai của shop, không phải dữ liệu review/đơn riêng của người bán. Chưa xác minh key/quota hoặc gọi thật | [chat controller](../../backend/src/chat/chat.controller.ts), [Gemini](../../backend/src/chat/gemini.ts), [settings](../CHATBOT_PROVIDER_SETTINGS.md) |
| E11 | Có UI AR thử son và Skin Lab ngoài MVP Scrum. Tài liệu AR ghi camera live chưa được xác nhận end-to-end; không coi prototype là nghiệm thu | [AR](../LIPSTICK_AR.md), [UI](../../frontend/src/store/lipstick-ar.jsx), [Skin Lab](../../skin_lab/README.md) |
| E12 | Chưa thấy implementation spam/nghi vấn, AI draft reply, điểm ưu tiên xử lý hay admin moderation được đăng ký trong NestJS. Có trường schema hoặc kế hoạch không đồng nghĩa chức năng đã hoạt động | [AppModule](../../backend/src/app.module.ts), [review controller](../../backend/src/review/review.controller.ts), [UC-14/16/19/20](../scrum/USE_CASES.md) |

## Mâu thuẫn và khoảng trống cần quyết định

| ID | Hai phía cần đối chiếu | Tác động và đề xuất |
|---|---|---|
| C01 | Đề cương §3.3: beauty ban đầu son môi; hiện có catalog skincare, dữ liệu 35k, 17 đầu, Skin Lab; MVP Scrum loại selfie/AR | Rủi ro mở rộng trước luồng cốt lõi. Ghi skincare/AR là nhánh mở rộng đề xuất, không xóa công sức hay mặc định nhập MVP; hỏi Q02 |
| C02 | Đề cương §3.2/4.3: hỏi đáp số liệu/review theo shop; MVP/plan thiên catalog công khai; code Gemini chỉ có tools catalog | Tư vấn mua hàng chưa đáp ứng hỏi đáp dữ liệu cho người bán. Tách hai mục tiêu/AC; chọn lát cắt seller Q&A tối thiểu, không đánh dấu UC-18 xong chỉ vì chat được |
| C03 | Scrum MVP/plan ghi chọn OpenAI 12/10; code/tài liệu settings chỉ Gemini có adapter | Cần quyết định provider và cập nhật dự báo; chưa có bằng chứng quyết định thay thế OpenAI. Chưa cần viết adapter mới trước khi chốt Q03 |
| C04 | Đề cương §3.4 nêu COD và cổng sandbox; MVP Scrum nói đơn thử nghiệm nhưng không chốt sandbox; code chưa checkout | Khoảng trống cam kết, không tự diễn giải “không tiền thật” thành bỏ sandbox. Chốt mức bắt buộc và quy tắc đơn/review với nhóm/GVHD |
| C05 | Đề cương chọn PhoBERT, baseline TF-IDF/BiLSTM và queue Redis; hiện có BamiBERT và worker một tiến trình | Có thể là thay đổi hợp lý nhưng cần lập luận, bằng chứng thí nghiệm và chấp thuận tương ứng; không đổi tên mô hình trong báo cáo như đã được duyệt |
| C06 | UC/audit có dòng chưa auth, chưa chatbot, 8 collection; nhật ký cuối S1 ghi auth đã có; code có nhiều phần mới | Tài liệu trộn snapshot cũ và bổ sung mới. Lần cập nhật tới giữ lịch sử, bổ sung ngày rà/trạng thái từng UC/GAP sau review, không sửa lịch sử test |
| C07 | Plan đặt sprint 3 kết thúc 01/11 với checkout/review; chưa thấy hai API; S1 vẫn chờ nhóm review | Lịch không phản ánh bằng chứng nghiệm thu hiện có. Cần đội cung cấp việc ở nhánh khác và năng lực còn lại trước khi reforecast, không tự ghi nhóm đã trễ cam kết |
| C08 | Đề cương yêu cầu test độc lập/baseline/300–500 review mỗi ngành; demo và nhãn hỗ trợ LLM đang phong phú | Demo, metadata metrics và pseudo-label không thay gold độc lập. Lập sổ dữ liệu đánh giá và giữ test khỏi vòng phát triển; chưa tuyên bố đã đủ mẫu |
| C09 | Đề cương có admin, CSV độc lập có kiểm soát quyền, ưu tiên xử lý, spam/nghi vấn; MVP Scrum mô tả chưa đầy đủ | Giữ hiển thị trong Product Backlog, làm rõ acceptance tối thiểu trước cắt giảm; Review Lab local không chứng minh import đa người dùng |

C01–C09 là xung đột tài liệu/hiện thực hoặc thiếu bằng chứng, không phải kết luận nhóm đã vi phạm yêu cầu. Quyết định và câu hỏi tại [DECISIONS](DECISIONS.md), [DISCOVERY](DISCOVERY.md).

## Đề xuất năm bước tiếp theo

1. Chốt nguồn đề cương đã duyệt, deadline, người quyết định và phạm vi son/skincare/AR; giải quyết C01–C05 trước khi tạo thêm hạng mục triển khai.
2. Đối soát UC/GAP/S1 với người phụ trách, mã ở nhánh khác nếu có, test và review thực tế; cập nhật tài liệu Scrum chung và dự báo 02–30/11 theo năng lực thật.
3. Làm rõ một lát cắt mua–đơn–review hợp lệ và catalog ghi, với ngoại lệ ownership, tồn kho, retry, revision; sau đó mới giao triển khai. Đây là đường tới dữ liệu sản phẩm có nguồn hợp lệ.
4. Cố định giao thức đánh giá ABSA và seller Q&A tối thiểu; đồng thời xác định dữ liệu/nhãn và baseline spam để không phát hiện quá muộn việc thiếu dữ liệu. Không cần train lại chỉ để làm chatbot.
5. Thu phản hồi có đồng ý sử dụng từ người bán/người mua thật, kiểm tra họ tìm được vấn đề và bằng chứng; dùng phản hồi chỉnh backlog, không tăng đầu việc chỉ vì có thêm model.

Không có ước lượng/điểm số giả cho các bước trên. Ngưỡng nghiệm thu và lịch triển khai cần nhóm xác nhận. Lần này chỉ tạo hồ sơ, chưa cập nhật trạng thái/đóng task trên Scrum board.

## Giới hạn kiểm chứng

Không có `.git` tại workspace/cha để dùng `git status/diff`; chưa kiểm tra nhánh từ xa. Không đọc bí mật `.env`, không xác minh trạng thái Colab/Drive, dữ liệu MongoDB hay các dịch vụ live. Không tìm thấy bằng chứng khảo sát/nghiệm thu trong các nguồn đã rà không có nghĩa chúng không tồn tại ở nơi khác. Chưa kích hoạt BMad runtime; xem [README](README.md).
