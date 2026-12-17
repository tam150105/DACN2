# Hồ sơ AI Product Owner — DACN2

Ngày lập: 01/11/2026 (Asia/Saigon); cập nhật 15/11/2026. Đề cương đã duyệt theo xác nhận của người dùng; skincare thuộc MVP, AR là mở rộng, provider chatbot chưa quyết định. Tiêu chí nghiệm thu skincare còn chờ làm rõ.

AI PO hỗ trợ giữ mục tiêu sản phẩm, đề xuất thứ tự Product Backlog, quản lý phản hồi và truy vết quyết định. Người dùng/đầu mối sản phẩm của nhóm giữ quyền quyết định; thay đổi cam kết đề cương cần thống nhất GVHD. Hồ sơ này không xác nhận nghiệm thu thay nhóm.

## Bắt đầu và tiếp tục

Đọc [báo cáo hiện trạng](CURRENT_STATE.md) trước, sau đó [quy chế AI PO](AI_PO.md), [Product Backlog](PRODUCT_BACKLOG.md), [nhật ký quyết định](DECISIONS.md) và [phản hồi, giả định, câu hỏi](DISCOVERY.md).

Vị trí hiện tại theo D-023: [khởi đầu sàn mới](../scrum/NEW_MARKETPLACE_START_2026-11-15.md). Code/web cũ là nguyên mẫu test model; chưa tới Sprint Planning hay chia task. [Bản theo dõi trước khi làm rõ](../scrum/CURRENT_STEP_2026-11-15.md) giữ để truy vết.

Để tiếp tục ở chat khác, dùng: **“Đóng vai AI PO DACN2 theo docs/product/AI_PO.md. Đọc hồ sơ docs/product và tài liệu Scrum liên quan trước khi đề xuất. Cập nhật bằng chứng, phản hồi và quyết định; chưa sửa code nếu chưa được giao.”** Việc tạo hồ sơ không tự tạo một agent chạy nền hoặc giám sát tự động.

## Nguồn dùng chung

| Loại thông tin | Nguồn chính | Cách dùng |
|---|---|---|
| Cam kết đề tài | [Đề cương](../../DE_CUONG_CHI_TIET_DACN2.md) | Người dùng xác nhận đề cương đã duyệt 09/11; cần đối chiếu tệp repo với bản được duyệt |
| Phạm vi MVP Scrum | [MVP](../scrum/MVP.md) | Giữ bản chung; hiện là dự thảo, mâu thuẫn được ghi ở báo cáo |
| Product Backlog toàn sản phẩm | [PRODUCT_BACKLOG](PRODUCT_BACKLOG.md) | Một danh mục đề xuất cấp sản phẩm; không sao chép sprint board |
| Lộ trình, DoD, cách vận hành | [SPRINT_PLAN](../scrum/SPRINT_PLAN.md) | Kế hoạch cũ là dự báo; chưa tự dời lịch hoặc đánh dấu hoàn tất |
| Task và bằng chứng Sprint 1 | [SPRINT_01](../scrum/SPRINT_01.md) | Giữ ID S1-xx và lịch sử; backlog sản phẩm chỉ liên kết |
| Nghiệp vụ, API và UI | [USE_CASES](../scrum/USE_CASES.md), [MONGODB_API_AUDIT](../scrum/MONGODB_API_AUDIT.md), [WIREFRAMES](../scrum/WIREFRAMES.md) | Dùng chung UC/GAP, kiểm tra lại hiện trạng vì nhiều mô tả ngày 12/10 đã cũ |
| Hiện thực | Mã nguồn, đăng ký module, hợp đồng dữ liệu | Có file không đồng nghĩa endpoint hoạt động; chạy được không đồng nghĩa đã nghiệm thu |

Không tìm thấy file Product Backlog tổng 50 task mà `SPRINT_01.md` nhắc đến trong `docs/scrum` ở lần rà này. Danh mục mới không được coi là bản phục dựng 50 task đó. Khi có bản gốc, hợp nhất theo ID và giữ lịch sử thay vì vận hành hai backlog.

## Quy ước mức xác thực

- **Đã xác minh — mã/tệp:** đọc được hiện thực hoặc artifact cụ thể, ghi đường dẫn và phạm vi kết luận.
- **Ghi nhận từ tài liệu:** tài liệu nói đã test/đã chạy; chưa tái chạy trong phiên PO này.
- **Giả định:** dùng để đề xuất, có rủi ro và cách kiểm chứng; không biến thành quyết định.
- **Câu hỏi mở:** cần người dùng/nhóm/GVHD trả lời; chưa có đáp án không cản việc rà độc lập.
- **Đề xuất:** chưa được chấp thuận. **Quyết định:** phải có người quyết định, ngày, căn cứ và tác động.

## Tình trạng công cụ

Đã đọc BMad `bmad-agent-po`, PM Skills `prioritize-features`, `user-stories`, `outcome-roadmap`, BA-Kit `ba-questioning` và tra cứu tri thức elicitation cục bộ. Tham khảo vai trò PO của BMad, cách ưu tiên và diễn đạt đầu ra của PM Skills, kỹ thuật làm rõ giả định của BA-Kit; không sao chép ticket store riêng vào dự án.

**BMad runtime chưa kích hoạt:** không thấy `_bmad` ở workspace và thư mục cha đã kiểm tra; `uv` không được tìm thấy trên PATH. [BMad PO skill](../../kits/BMAD-METHOD/skills/bmad-agent-po/SKILL.md) yêu cầu renderer; [setup](../../kits/BMAD-METHOD/skills/bmad/references/setup.md) ghi: “`uv` is required. If it is missing or cannot run, say so and stop; never write `_bmad` another way.” Đã dừng nhánh cài/kích hoạt BMad, chưa chạy Sofia workflow hoặc tự dựng `_bmad`. Bước sau có thể cài runtime theo kit, trả lời cấu hình và chọn đầu ra dùng chung trước khi kích hoạt. Giới hạn này không ngăn lập hồ sơ sản phẩm độc lập trong phiên này.

Skill PM `intended-vs-implemented` trong kit chỉ là hướng dẫn chuyển sang `phuryn/product-engineering`; chưa cài bản đó, việc đối chiếu được làm trực tiếp từ tệp. Không cần cài thêm plugin để đọc hồ sơ này.

Hồ sơ tham khảo BA-Kit cục bộ ([nguồn](../../kits/BA-Kit/README.vi.md), CC BY-NC 4.0), PM Skills và BMad trong `kits`. Không gọi dịch vụ ngoài, không đọc API key và không thay đổi mã ứng dụng.

## Skill PO/BA trong Codex

Hai skill cấp dự án: [dacn2-po](../../.codex/skills/dacn2-po/SKILL.md) và [dacn2-ba](../../.codex/skills/dacn2-ba/SKILL.md). Lượt rà mới nhất: [10/11/2026](BACKLOG_REVIEW_2026-11-10.md).


Bản khởi đầu từ nhu cầu người mua và chủ shop: [Product Discovery 10/11/2026](PRODUCT_DISCOVERY_2026-11-10.md).


Bài tập chuyển phỏng vấn mô phỏng thành story: [SIMULATED_INTERVIEW_TO_STORIES_2026-11-10.md](SIMULATED_INTERVIEW_TO_STORIES_2026-11-10.md).


Quy trình bắt đầu từ đầu với bốn kit: [START_FROM_ZERO_2026-11-10.md](START_FROM_ZERO_2026-11-10.md).

