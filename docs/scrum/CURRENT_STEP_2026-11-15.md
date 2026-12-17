# DACN2 đang ở bước nào trong Scrum?

> **Cập nhật D-023:** người dùng xác nhận web/code hiện tại chỉ là nguyên mẫu sản phẩm và bình luận để test model; mục tiêu là xây **sàn mới từ đầu**. Các dòng bên dưới mô tả quá trình chuẩn bị trước khi biết điều này, không còn là thứ tự ưu tiên hiện hành. Xem [khởi đầu sàn mới](NEW_MARKETPLACE_START_2026-11-15.md).

Vai trò AI Scrum Master hỗ trợ và cách vận hành các lượt tiếp theo: [AI_SCRUM_MASTER](AI_SCRUM_MASTER.md).

Ngày 15/11/2026. Đây là bản định vị quy trình, không phải biên bản họp hay cam kết sprint. Kế hoạch sprint cũ ở `SPRINT_PLAN.md` là dự báo lịch sử; không tự đánh dấu sprint đã xong hoặc khởi động sprint mới theo ngày trong kế hoạch đó.

## Đã có

- **Mục tiêu sản phẩm và phạm vi dự thảo:** Product Brief tại `_bmad-output/brief-dacn2-marketplace/brief-dacn2-marketplace.md`; đề cương đã duyệt theo D-004, nhưng tệp repo chưa được đối chiếu với bản duyệt.
- **Product Backlog cấp sản phẩm:** `docs/product/PRODUCT_BACKLOG.md` có PB-01…PB-15, thứ tự là đề xuất PO. Skincare thuộc MVP; AR là mở rộng. Chưa có ước lượng/năng lực hay nghiệm thu của nhóm cho các mục này.
- **Refinement cho một lát cắt:** `docs/product/ORDER_TO_REVIEW_BA.md` ghi quy tắc và story cho đặt hàng đến đánh giá; các quyết định D-009…D-022 nằm trong `docs/product/DECISIONS.md`. Bảng giá giao hàng demo được hoãn theo D-016. Các story chưa mặc nhiên là Sprint Backlog.
- **Bằng chứng mã cần rà:** `backend/src/app.module.ts` chưa đăng ký controller ghi sản phẩm và chưa có controller checkout/payment; giỏ frontend hiện dùng `localStorage`. Kiểm tra lại với nhóm/nhánh khác trước khi kết luận tình trạng toàn dự án.

## Bước hiện tại: Product Backlog refinement

PO trình bày mục tiêu và thứ tự ưu tiên; nhóm phát triển xem story, đối chiếu mã và bằng chứng, nêu phụ thuộc, làm rõ điểm đủ để ước lượng. Chọn vài mục quan trọng để chuẩn bị, không cần đặc tả hết mọi ngoại lệ của cả sàn trước khi bắt đầu sprint.

Lượt refinement gần nhất nên rà **PB-02 → PB-03 → PB-04**: sản phẩm/SKU do shop quản lý → đơn thử nghiệm nhiều shop → review từ đơn đủ điều kiện. PB-05/06/14 có thể được chuẩn bị dữ liệu và bằng chứng song song. Việc chọn cụ thể và mức hoàn thành do nhóm quyết định sau khi kiểm tra năng lực.

## Khi nào chia việc?

**Tại Sprint Planning**, khi nhóm bắt đầu một sprint mới:

1. PO đề xuất mục tiêu sprint và các Product Backlog Item quan trọng.
2. Nhóm phát triển chọn lượng việc có thể làm dựa trên giờ khả dụng và bằng chứng hiện trạng; thống nhất Sprint Goal.
3. Nhóm phát triển tách các mục đã chọn thành task trong **Sprint Backlog**, tự thống nhất người phụ trách và người review. Có thể đổi người/task trong sprint để đạt mục tiêu; không coi bảng phân công là cam kết cố định của PO.

Chưa có tên, giờ khả dụng và kết quả rà của từng thành viên; vì vậy **chưa lập Sprint Backlog cam kết hoặc gán A/B/C**. Trước Planning, chỉ cần nhóm mang tới: (a) mã/việc đã làm ở nhánh khác, (b) giờ có thể làm trong sprint, (c) vướng mắc chính. Không cần chốt bảng giá vận chuyển để rà PB-02 hoặc chuẩn bị hợp đồng đơn hàng.

## Nhịp Scrum sau Planning

- Trong sprint: nhóm làm việc hướng tới Sprint Goal, Daily Scrum ngắn để điều chỉnh kế hoạch và nêu vướng mắc.
- Cuối sprint: Sprint Review trình diễn phần chạy được, PO/nhóm cập nhật Product Backlog theo phản hồi; Retrospective chọn một cải tiến cách làm cho sprint sau.
- Chỉ ghi “Done” khi có bằng chứng theo Definition of Done trong `SPRINT_PLAN.md`; tài liệu BA hoặc mã chưa chạy chưa phải Increment được nghiệm thu.

**Việc kế tiếp, chưa phải Sprint Planning:** nhóm cùng rà trạng thái PB-02/03/04 và năng lực thực tế. Sau đó mới chọn Sprint Goal và chia task.

AI PO đã chuẩn bị [bảng rà PB-02…04](../product/REFINEMENT_PB02_PB04_2026-11-15.md) từ mã/tài liệu hiện có; nhóm cần xác nhận bằng chứng và ước lượng trong buổi refinement, chưa coi bảng này là kết quả họp.
