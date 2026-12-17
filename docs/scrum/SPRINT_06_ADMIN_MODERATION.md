# Sprint 6 — Cổng Quản trị Sàn & Kiểm duyệt

**Lịch dự kiến:** 03–07/12/2026 (giờ Việt Nam), nối sau mốc kết thúc Sprint 5 ngày 02/12.  
**Năng lực dự kiến:** giả định 18 giờ/người theo mức phân bổ Sprint 5, tổng 54 giờ; 44 giờ cho 9 ticket chính, 10 giờ dự phòng (khoảng 19%). Giờ là ước lượng lập kế hoạch, chưa có xác nhận lịch rảnh của từng thành viên. Ticket Copilot 4 giờ là mở rộng và chưa tính vào 44 giờ.

**Linear:** [P-DAC-6 — Sprint 6 — Cổng Quản trị Sàn & Kiểm duyệt](https://linear.app/nghianee/project/sprint-6-cong-quan-tri-san-and-kiem-duyet-115cd3668f5e)  
**Truy vết:** [D-053](../product/DECISIONS.md), PB-08, PB-11, UC-20 và BR-CAT-02.

## Mục tiêu

Admin xử lý được một hồ sơ vi phạm hoặc review nghi vấn có bằng chứng, Seller nhận thông báo đúng shop, và Buyer thấy hiệu lực của quyết định trên catalog, trợ lý và checkout.

## Phạm vi

- **Trong sprint:** Platform Pulse gọn, hồ sơ xử lý shop/sản phẩm, review nghi vấn, audit log chỉ ghi thêm, thông báo Seller, chặn hiển thị/mua ở Buyer.
- **Mở rộng nếu còn thời gian:** Admin Copilot chỉ đọc.
- **Để backlog:** /audit-csv (PB-10), đồ thị seeding, Mall, voucher sàn hai tầng, banner toàn sàn, giám sát sâu bốn động cơ AI, duyệt review hàng loạt. Không thay đổi cam kết đề cương.

## Phân công

| Mã | Công việc | Phụ trách | Review | Ước lượng | Phụ thuộc | Mốc dự kiến |
|---|---|---|---|---:|---|---|
| [DAC-52](https://linear.app/nghianee/issue/DAC-52/s6-01-nen-tang-admin-api-ho-so-xu-ly-va-nhat-ky) | Nền tảng Admin API, hồ sơ xử lý và nhật ký | Tâm | Nguyên | 4h | — | 03/12 |
| [DAC-54](https://linear.app/nghianee/issue/DAC-54/s6-02-canh-bao-tam-go-va-mo-lai-shopsan-pham) | Cảnh báo, tạm gỡ và mở lại shop/sản phẩm | Tâm | Nghĩa | 6h | DAC-52 | 05/12 |
| [DAC-56](https://linear.app/nghianee/issue/DAC-56/s6-03-api-kiem-duyet-review-tinh-lai-trustscore-va-tong-hop-pulse) | API kiểm duyệt review, tính lại TrustScore và tổng hợp Pulse | Tâm | Nguyên | 5h | DAC-52 | 05/12 |
| [DAC-53](https://linear.app/nghianee/issue/DAC-53/s6-04-khung-admin-va-platform-pulse) | Khung /admin và Platform Pulse | Nguyên | Nghĩa | 5h | DAC-52 | 05/12 |
| [DAC-57](https://linear.app/nghianee/issue/DAC-57/s6-05-man-xu-ly-vi-pham-kiem-duyet-review-va-tra-nhat-ky) | Màn xử lý vi phạm, kiểm duyệt review và tra nhật ký | Nguyên | Tâm | 5h | DAC-52, DAC-54, DAC-56, DAC-55 | 06/12 |
| [DAC-58](https://linear.app/nghianee/issue/DAC-58/s6-06-thong-bao-seller-va-trai-nghiem-buyer-khi-san-pham-bi-go) | Thông báo Seller và trải nghiệm Buyer khi sản phẩm bị gỡ | Nguyên | Nghĩa | 5h | DAC-52, DAC-54 | 06/12 |
| [DAC-59](https://linear.app/nghianee/issue/DAC-59/s6-07-djong-bo-chinh-sach-hien-thi-cho-buyer-ai) | Đồng bộ chính sách hiển thị cho Buyer AI | Nghĩa | Tâm | 5h | DAC-52, DAC-54 | 06/12 |
| [DAC-55](https://linear.app/nghianee/issue/DAC-55/s6-08-chuan-hoa-bang-chung-ai-va-phan-muc-hang-djoi) | Chuẩn hóa bằng chứng AI và phân mức hàng đợi | Nghĩa | Nguyên | 4h | DAC-52 | 05/12 |
| [DAC-60](https://linear.app/nghianee/issue/DAC-60/s6-09-kiem-thu-atlas-va-ban-giao-demo-admin-seller-buyer) | Kiểm thử Atlas và bàn giao demo Admin ↔ Seller ↔ Buyer | Nghĩa | Tâm | 5h | DAC-54, DAC-56, DAC-53, DAC-57, DAC-58, DAC-59, DAC-55 | 07/12 |
| [DAC-61](https://linear.app/nghianee/issue/DAC-61/s6-10-mo-rong-admin-copilot-chi-djoc) | Mở rộng: Admin Copilot chỉ đọc | Nghĩa | Tâm | 4h | DAC-60 | Mở rộng |

- **Tâm:** 15h, NestJS, dữ liệu, quyền và kiểm thử backend.
- **Nguyên:** 15h, Web Admin, Seller và Buyer. Dựng shell ngay khi có hợp đồng DTO, sau đó nối API.
- **Nghĩa:** 14h, bằng chứng ABSA, kiểm tra hiển thị Buyer AI, dữ liệu Atlas và nghiệm thu xuyên vai trò.

## Trình tự thực hiện

1. Ngày đầu chốt DTO, trạng thái, mã lý do, dữ liệu fixture và quyền truy cập. Tâm làm nền API, Nguyên làm UI shell, Nghĩa chuẩn bị fixture và đường đọc AI.
2. Hoàn thành quyền và các lệnh ghi, kết nối hàng đợi, thông báo và chính sách đọc. Cảnh báo và lệnh tạm gỡ phải độc lập với trạng thái bán của Seller.
3. Nghiệm thu cả hai ca trên Atlas riêng. Ưu tiên luồng duyệt từng review và Top 3 điều hướng được đến hồ sơ nếu tải công việc cao.

### S6-01 · DAC-52 · Nền tảng Admin API, hồ sơ xử lý và nhật ký

- [ ] Đăng ký API quản trị NestJS và chặn Buyer/Seller tại backend. Lấy danh tính Admin từ phiên xác thực.
- [ ] Chốt DTO cho hồ sơ, mã lý do, lịch sử, cảnh báo Seller; lưu các sự kiện chỉ ghi thêm với người thao tác, đối tượng, thời gian và trước/sau.
- [ ] Có kiểm thử 401/403 và quyết định + nhật ký cùng thành công hoặc cùng thất bại. Không có API sửa/xóa audit log.

### S6-02 · DAC-54 · Cảnh báo, tạm gỡ và mở lại shop/sản phẩm

- [ ] Nhắc nhở, khóa/mở có lý do bắt buộc. Cảnh báo tách khỏi trạng thái bán; lệnh Admin tách khỏi trạng thái ẩn do Seller đặt.
- [ ] Seller không tự gỡ lệnh. Chặn đơn mới ở checkout kể cả giỏ đã lưu; các đơn đã tạo vẫn truy cập được theo quyền.
- [ ] Kiểm tra catalog, trang trực tiếp, Visual Search và so sánh NestJS. Mở khóa không bật lại listing Seller đã tự ẩn. Tạo thông báo đúng shop.

### S6-03 · DAC-56 · API kiểm duyệt review, tính lại TrustScore và tổng hợp Pulse

- [ ] Gỡ cờ, ẩn và khôi phục một review bằng mã lý do chuẩn. Lưu quyết định người duyệt riêng với đầu ra AI và gắn đúng revision.
- [ ] Tính lại Sao thực/TrustScore từ tập review hợp lệ; tránh race khi review sửa trong lúc duyệt, kiểm thử cả phục hồi hiển thị.
- [ ] Cấp số liệu 14 ngày theo ngành và Top 3 ca dựa trên dữ liệu thật, tách review bị gắn cờ với quyết định đã duyệt; trả số mẫu và trạng thái thiếu dữ liệu.

### S6-04 · DAC-53 · Khung /admin và Platform Pulse

- [ ] Route Admin, shell, trạng thái lỗi/rỗng/không có quyền; dùng DTO sớm để xây UI song song.
- [ ] Hiện review chờ duyệt, shop hạn chế, xu hướng 14 ngày, lọc ba ngành và số mẫu; không tự sinh chỉ số thiếu.
- [ ] Top 3 điều hướng trực tiếp đến hồ sơ. Nếu tổng hợp chưa sẵn sàng, UI thể hiện rõ dữ liệu đang thiếu.

### S6-05 · DAC-57 · Màn xử lý vi phạm, kiểm duyệt review và tra nhật ký

- [ ] Lọc danh sách hồ sơ, xem chi tiết trước khi quyết định, yêu cầu chọn mã lý do khi nhắc nhở/khóa/mở/duyệt review.
- [ ] Hiện 3 lớp bằng chứng, trạng thái cũ/mới và hành động khôi phục; chỉ xác nhận thành công sau khi API lưu.
- [ ] Bộ lọc audit theo thời gian/hành động, cập nhật view sau thao tác. Không hiển thị dữ liệu định danh buyer ngoài phạm vi nghiệp vụ.

### S6-06 · DAC-58 · Thông báo Seller và trải nghiệm Buyer khi sản phẩm bị gỡ

- [ ] Chuông Seller mở hồ sơ của chính shop, hiển thị lý do/trạng thái và đánh dấu đã đọc. Không mở hồ sơ chéo shop.
- [ ] Thông báo rõ khi sản phẩm bị gỡ hoặc giỏ không còn khả dụng; giữ truy cập đơn cũ, xử lý lỗi từ checkout đúng cách.
- [ ] Web build qua và xác minh trên màn hình Admin, Seller, Buyer trong một ca demo.

### S6-07 · DAC-59 · Đồng bộ chính sách hiển thị cho Buyer AI

- [ ] Buyer AI kiểm tra đồng thời shop và sản phẩm có quyền hiển thị trước khi trả card, liên kết hoặc lời tư vấn.
- [ ] Áp dụng cho tìm kiếm, truy vấn theo ID, so sánh, tìm ảnh trong chat và kết quả cache liên quan.
- [ ] Test khóa shop, tạm gỡ một sản phẩm, mở lại đúng trạng thái và bảo đảm Buyer/Seller không thể dùng quyền Admin.

### S6-08 · DAC-55 · Chuẩn hóa bằng chứng AI và phân mức hàng đợi

- [ ] Cung cấp DTO minh chứng theo review revision: lý do/điểm nghi vấn, trạng thái đơn xác thực, khía cạnh/cảm xúc BamiBERT và phiên bản phân tích.
- [ ] Phân mức theo quy tắc giải thích được, hỗ trợ thiếu dữ liệu hoặc phân tích đang chờ; không suy kết luận spam từ cảm xúc tiêu cực.
- [ ] Kiểm thử ca review có đơn thật, review import, thiếu dữ liệu và review đã sửa; dữ liệu hiển thị đã lọc thông tin không cần thiết.

### S6-09 · DAC-60 · Kiểm thử Atlas và bàn giao demo Admin ↔ Seller ↔ Buyer

- [ ] Dùng database Atlas riêng và fixture, không seed vào dữ liệu vận hành. Chạy một ca cảnh báo → gỡ → chặn mua → mở lại và một ca review → ẩn → đổi TrustScore → khôi phục.
- [ ] Xác minh Seller nhận đúng thông báo; checkout chặn giỏ cũ nhưng đơn cũ vẫn xử lý được; audit có đầy đủ người/lý do và trước/sau.
- [ ] Ghi kết quả web + Atlas, ca quyền 401/403 và build/test phù hợp; đối chiếu lỗi nền Buyer Concierge với main.

### S6-10 · DAC-61 · Mở rộng: Admin Copilot chỉ đọc

- [ ] Chỉ kéo vào sau khi nghiệm thu luồng chính và nhóm còn năng lực. Hai câu hỏi: shop tăng tỷ lệ review bị gắn cờ và sản phẩm skincare có phản ánh kích ứng.
- [ ] Backend xác minh vai trò Admin. Trả kỳ đo, số mẫu, liên kết hồ sơ; giữ nguyên quy trình người duyệt, không có công cụ ghi dữ liệu.
- [ ] Hiện thiếu dữ liệu nếu không đủ mẫu; kiểm thử 401/403 và tính nhất quán với số liệu Pulse.

## Nghiệm thu

- **Ca 1 — Vi phạm sản phẩm:** Admin thấy hồ sơ trên Pulse → gửi nhắc → Seller thấy chuông và lý do → Admin tạm gỡ → Buyer không thấy ở catalog, link trực tiếp, Visual Search, so sánh và chat; giỏ đã lưu bị chặn lúc checkout → Admin mở lại với lý do. Sản phẩm Seller đã ẩn vẫn ẩn và đơn cũ vẫn xử lý được.
- **Ca 2 — Review:** Admin xem điểm/lý do nghi vấn, bằng chứng mua và khía cạnh BamiBERT → ẩn review theo mã lý do → review biến mất công khai và Sao thực/TrustScore được tính lại → khôi phục và kiểm tra cả hai sự kiện trong audit.
- **Quyền:** Người chưa đăng nhập nhận 401, Buyer/Seller nhận 403 ở API Admin; Seller A không đọc hồ sơ/thông báo của Seller B. Người duyệt không thể sửa/xóa nhật ký qua API. Không coi toàn bộ review bị gắn cờ là spam.
- **DoD:** review chéo, build theo phần thay đổi, kiểm thử API và web trên Atlas riêng, ghi kết quả theo commit và các lỗi nền đã đối chiếu với `main`.
