# Khởi đầu Scrum cho sàn DACN2 mới

Ngày 15/11/2026. Căn cứ D-023/024: hệ thống web/code hiện có là **nguyên mẫu đưa sản phẩm và bình luận lên để thử model**, không phải một phần sàn mới đã nghiệm thu. Giữ nguyên nguyên mẫu; **model AI hiện tại sẽ được tái sử dụng trong sàn mới** sau khi kiểm tra hợp đồng/chất lượng. Chưa chuyển hay xóa mã. Sản phẩm mới là sàn nhiều shop theo Product Brief và đề cương đã duyệt.

## Vị trí hiện tại

**Bắt đầu với Product Goal và Product Backlog của sàn mới.** Các quyết định nghiệp vụ D-009…D-022 vẫn là đầu vào có giá trị, nhưng chưa cần biến tất cả thành task. Không lấy lịch 7 sprint cũ làm lịch sử hay cam kết của dự án mới.

**Product Goal chính thức (đã chốt theo D-026, D-027, D-028):**
Xây dựng sàn thương mại điện tử nhiều shop ngành thời trang và mỹ phẩm (son môi, skincare) trên **Website** (Người mua, Chủ shop, Admin) và **App điện thoại Android/iOS** (Người mua) dùng chung nền tảng API:
1. **Giao dịch & Đánh giá xác thực đa shop:** Người mua tìm hàng, đặt giỏ chung tách đơn từng shop, thanh toán COD demo/sandbox và chỉ đánh giá khi đơn hoàn tất; xem phân tích khen/chê theo khía cạnh kèm review gốc.
2. **Tái sử dụng Model AI chuyên biệt (Tầng 1 & 2):** Phân tích đánh giá theo khía cạnh/cảm xúc (hiển thị trên sản phẩm, Dashboard shop và dịch vụ CSV) kết hợp gắn cờ đánh giá nghi vấn/spam và xếp hạng ưu tiên xử lý.
3. **AI Agent có Harness 7 lớp kiểm soát an toàn (Tầng 3):** Xây dựng bộ khung bảo vệ và điều phối quanh model (*System Prompt, RAG, Tool/MCP nối kho/đơn/review, Phân quyền theo vai trò & shop, Guardrails chống bịa sale/chặn dò dữ liệu nội bộ shop/chặn yêu cầu hoàn tiền & prompt injection, cơ chế Chủ shop duyệt nháp phản hồi đánh giá, Prompt Caching và Orchestrator*) phục vụ cả khách mua hàng lẫn chủ shop trên sàn, kèm bộ kịch bản kiểm thử "AI gây chuyện". (Không có chức năng hoàn tiền qua chatbot theo D-028).

## Product Backlog khởi đầu theo hành trình

Dùng một backlog chính tại `docs/product/PRODUCT_BACKLOG.md`; thứ tự PB-ID hiện là đề xuất, sẽ được PO/nhóm sắp lại cho sản phẩm mới.

1. **Nền sàn dùng chung:** tài khoản/đăng nhập, vai trò buyer/seller/admin, shop riêng, catalog/SKU (có giá bán công khai, tồn kho, trạng thái hiển thị `ACTIVE`/`INACTIVE` và phân quyền cô lập dữ liệu nội bộ shop) và API phục vụ website lẫn ứng dụng điện thoại.
2. **Mua hàng:** tìm sản phẩm → giỏ nhiều shop → COD demo hoặc sandbox → đơn riêng từng shop → theo dõi/hủy/xác nhận nhận hàng.
3. **Phản hồi & AI Tầng 1–2:** buyer đủ điều kiện viết/sửa review → review có nguồn giao dịch → tích hợp model AI hiện tại qua API/worker phù hợp → người mua xem phân tích trên sản phẩm, shop xem dashboard, lọc nghi vấn/spam và xếp hạng ưu tiên. Việc tích hợp cần kiểm tra phiên bản/nhãn/ngành/chất lượng; không tính bản demo cũ là tính năng sàn.
4. **AI Agent có Harness 7 lớp (Tầng 3):** phục vụ cả khách mua hàng tại shop lẫn chủ shop; kiểm chứng bằng bộ kịch bản test "AI gây chuyện" (dò dữ liệu nội bộ shop, bịa sale 1.000đ, gài lệnh hoàn tiền, hỏi dữ liệu shop khác).
5. **Hai giao diện sản phẩm (D-026):** **Website** cho đầy đủ Người mua + Chủ shop + Admin; **App điện thoại đa nền tảng Android/iOS** cho Người mua. Không coi web responsive là app riêng.
6. **Các nghĩa vụ còn lại của đề cương:** admin, dữ liệu CSV, kiểm thử/nghiên cứu mô hình và báo cáo. Không tự bỏ khỏi backlog vì ưu tiên các hành trình đầu.

## Các bước Scrum trước khi chia việc

1. **PO cùng nhóm rà Product Goal/MVP với đề cương:** xác nhận sàn mới có đúng các vai trò và hành trình trên; ghi thay đổi phạm vi nếu có. Bản Product Brief hiện là tài liệu đầu vào.
2. **Product Backlog refinement:** chọn một số item đầu, tách story vừa đủ, nêu phụ thuộc và để nhóm ước lượng. Story PB-02/03/04 viết trước đây chỉ là nháp tham khảo; không tính demo nguyên mẫu là đã làm xong.
3. **Sprint Planning:** khi nhóm biết giờ khả dụng và story đã đủ rõ, cả nhóm chọn Sprint Goal và lượng việc có thể làm. **Chia task cho thành viên tại đây**; nhóm tự thống nhất người phụ trách và người review.
4. **Trong sprint:** Daily Scrum để điều chỉnh kế hoạch; cuối sprint Sprint Review trình diễn Increment chạy được, rồi Retrospective cải tiến cách làm.

## Việc ngay tiếp theo

PO/nhóm rà Product Goal dự thảo và ranh giới sàn mới với nguyên mẫu. D-024 đã chốt **đưa model AI hiện tại vào sàn mới**; nhóm cần kiểm kê model/artefact/API và xác định điều kiện tích hợp trước khi ước lượng story AI. Chưa tạo Sprint Backlog, gán người, hoặc dựng code sàn mới ở bước này.
