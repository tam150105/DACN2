# Bắt đầu DACN2 từ đầu với bốn kit — 10/11/2026

Đây là **khởi động lại quy trình sản phẩm**, không phải tạo mã nguồn mới. Đề cương đã duyệt là ràng buộc; tài liệu và mã hiện có là bằng chứng để kiểm tra giả thuyết và mức đã triển khai. Không dựng lại lịch sử sprint hoặc coi phỏng vấn mô phỏng là khảo sát thật. Product Backlog chung vẫn là `docs/product/PRODUCT_BACKLOG.md`.

## Trình tự sử dụng

| Bước | Kit / skill | Đầu ra và điều kiện chuyển bước |
|---|---|---|
| 1. Discovery | PM Skills `pm-interview-script`, `pm-identify-assumptions-new`; BA-Kit `ba-questioning` | Câu hỏi phỏng vấn, giả thuyết và bằng chứng từ người mua/chủ shop. Bản nháp ban đầu: `PRODUCT_DISCOVERY_2026-11-10.md`. Không tạo persona đã xác nhận từ dữ liệu giả lập. |
| 2. Định hướng | BMad `bmad-product-brief`; PM Skills `pm-product-vision`, `pm-user-personas` | Problem Statement, Product Vision, Product Goal, nhóm người dùng, giả định và ranh giới đề cương. Nhóm/đầu mối sản phẩm kiểm tra trước khi chốt. |
| 3. Yêu cầu | BMad `bmad-prd`, BA-Kit `ba-elicitation`, `ba-business-rules`, `ba-writing` | PRD vừa đủ, luồng, quy tắc, user story, AC và ngoại lệ; liên kết UC/PB. |
| 4. Product Backlog | BMad `bmad-agent-po` (Sofia), PM Skills `pm-prioritize-features` | Ưu tiên và tách story trong backlog chung; nếu BMad tạo ticket store, liên kết ID với PB, không coi đó là backlog cạnh tranh. |
| 5. Sprint và triển khai | Spec Kit `speckit-constitution`, `speckit-specify`, `speckit-clarify`, `speckit-plan`, `speckit-tasks`, `speckit-implement`, `speckit-converge` | Chỉ chọn lát cắt đã rõ AC và đủ năng lực. Tài liệu `.specify` áp dụng cho thay đổi mới, không viết lại đặc tả toàn bộ mã đã tồn tại. Sprint Goal, review, retro theo `docs/scrum`. |

## Prompt bắt đầu ngay

> Dùng `pm-interview-script`, `ba-questioning` và `bmad-product-brief` để hướng dẫn tôi khởi động DACN2 từ đầu theo `docs/product/START_FROM_ZERO_2026-11-10.md`. Đọc đề cương đã duyệt và `PRODUCT_DISCOVERY_2026-11-10.md`. Tôi mới học PO/BA; hãy hỏi từng nhóm câu ngắn, giải thích vì sao hỏi. Trước tiên làm rõ người dùng trọng tâm, vấn đề thực tế và bằng chứng; chưa tạo persona như sự thật hay chốt MVP thay tôi. Ghi bản nháp và câu hỏi còn mở trong `docs/product`.

Sau bước 1–2, dùng prompt: “Dùng `bmad-prd` và BA-Kit chuyển product brief đã xác nhận thành user story/AC có truy vết.” Sau bước 3–4, dùng Spec Kit cho **một** story đã sẵn sàng. Mỗi lần thay đổi phạm vi/ưu tiên ghi vào `DECISIONS.md` hoặc `PRODUCT_BACKLOG.md` với trạng thái rõ.

## Tình trạng công cụ

BMad `_bmad` và Spec Kit `.specify` đã khởi tạo ngày 10/11/2026; toàn bộ 31 skill chọn lọc của cả 4 bộ Kit (`Spec Kit`, `BA-Kit`, `PM Skills`, `BMad`, `dacn2-po`, `dacn2-ba`) đã được đồng bộ vào `.agents/skills` (ngày 15/11/2026) để Antigravity tự động nhận diện, đồng thời vẫn giữ bản ở `.codex/skills`. BMad là bản preview `6.13.0-next`. Các kit không tự quyết thay nhóm và không chạy nền khi đóng chat.
