# BA — Luồng đặt hàng đến đánh giá DACN2

Ngày 15/11/2026. Nguồn: Product Brief, đề cương §3.4, D-009–D-022. Đây là đặc tả nghiệp vụ để refinement, chưa xác nhận tính năng đã được triển khai hay nghiệm thu. Các quy tắc kỹ thuật trong `docs/scrum/USE_CASES.md` là đề xuất cũ khi chưa có D-010–D-022; nếu khác, dùng quyết định mới và cần cập nhật use case trước khi phát triển.

## Luồng và ranh giới

Người mua chọn sản phẩm/SKU → giỏ → xác nhận đặt hàng → theo dõi đơn → **buyer xác nhận đã nhận hoặc hệ thống tự hoàn tất sau 3 ngày Đang giao** → viết đánh giá cho dòng sản phẩm trong đơn → có thể sửa đánh giá. Chủ shop xem đơn và phản hồi của shop mình; phân tích AI chạy sau khi review được lưu và không quyết định quyền đánh giá.

D-013 làm rõ D-012: COD chỉ để demo, cổng thanh toán dùng sandbox, không thu tiền thật. Người mua dùng giỏ chung, chọn hàng từ nhiều shop và đặt một lần; hệ thống tạo đơn riêng cho từng shop. D-014 cho phép đơn của shop còn hàng thành công dù shop khác hết hàng. D-015 chọn mô hình phí vận chuyển tính riêng theo shop, dựa trên nơi gửi/nhận, khối lượng và phương thức vận chuyển; bảng giá là dữ liệu mô phỏng của nhóm. Trạng thái thanh toán, nhà cung cấp sandbox và bảng giá demo cụ thể còn cần chốt.

## Danh mục quy tắc

| ID | Quy tắc và ý nghĩa | Loại | Nguồn | Trạng thái |
|---|---|---|---|---|
| BR-OR-01 | Chỉ người mua là chủ đơn được đánh giá dòng sản phẩm thuộc đơn đó. Backend xác minh từ đơn, không tin ID hoặc nhãn “đã mua” do client gửi. | Phân quyền | D-009; đề cương §3.4 | Đã chốt |
| BR-OR-02 | Quyền đánh giá bắt đầu khi đơn “Hoàn tất” do **buyer bấm “Đã nhận hàng”** hoặc **hệ thống tự hoàn tất sau 3 ngày Đang giao**. Phải lưu nguồn hoàn tất `buyer`/`auto` và thời điểm; không ghi buyer xác nhận khi nguồn là `auto`. Shop chuyển sang “Đang giao” tự nó chưa cấp quyền. | Ràng buộc/phân quyền | D-010/018, mở rộng bởi D-020 | Đã chốt hai căn cứ; quy ước 72 giờ cần đối chiếu nếu dùng ngày lịch |
| BR-OR-03 | Mỗi dòng sản phẩm trong mỗi đơn chỉ có một đánh giá gốc. Cùng sản phẩm mua ở đơn khác là một lượt mua khác. | Ràng buộc | D-010 | Đã chốt |
| BR-OR-04 | Chủ đánh giá được sửa **một lần**; sửa cập nhật cùng đánh giá, không tạo lượt đánh giá thứ hai. Backend kiểm tra số lần sửa và phiên bản nguyên tử để hai yêu cầu đồng thời không cùng thành công. Phiên bản phân tích AI cũ không được tính như kết quả cho nội dung mới. | Phân quyền/ràng buộc | D-010/011; UC-11 đề xuất revision | Đã chốt số lần; thời hạn sửa và review bị ẩn chờ làm rõ |
| BR-OR-05 | Đơn bị hủy trước khi hoàn tất không cấp quyền đánh giá. Nếu đơn đã hoàn tất do buyer hoặc tự động rồi mới trả hàng, quyền đánh giá vẫn còn. | Ràng buộc | D-009/010/020 | Đã chốt về quyền; quy trình trả/hoàn tiền ngoài phạm vi đề cương |
| BR-OR-06 | Review từ CSV hoặc dữ liệu mồi giữ nguồn riêng; không gắn nhãn mua hàng xác thực hay cộng vào điểm sao của review mua hàng trên sàn. | Nguồn gốc/ràng buộc | Đề cương §3.4; D-009 | Đã chốt |
| BR-OR-07 | Thanh toán cho demo gồm COD giả lập và cổng sandbox; không thu tiền thật. | Ràng buộc | D-013; đề cương §3.4 | Đã chốt mức demo; nhà cung cấp và chi tiết trạng thái thanh toán chờ làm rõ |
| BR-OR-08 | Một giỏ có thể chứa hàng nhiều shop. Một thao tác đặt hàng tạo đơn riêng cho từng shop, mỗi shop chỉ thấy/xử lý đơn của mình. | Ràng buộc/phân quyền | D-013 | Đã chốt |
| BR-OR-09 | Nếu một shop không thể đặt vì hết hàng, các shop khác đủ điều kiện vẫn tạo đơn. Kết quả phải nêu riêng shop thành công/thất bại và tổng tiền của phần thành công; không tạo đơn/trừ kho cho shop lỗi. | Ràng buộc/tính toán | D-014 | Đã chốt hành vi hết hàng; lỗi sandbox và lỗi hệ thống còn cần phân tích |
| BR-OR-10 | Phí vận chuyển demo được tính riêng cho từng shop từ nơi gửi, nơi nhận, tổng khối lượng và phương thức vận chuyển theo bảng giá mô phỏng; tổng phí bằng tổng phí của các shop đặt thành công. Phí từng shop và tổng phí phải hiển thị trước khi buyer xác nhận. | Tính toán | D-015; khảo sát Shopee 15/11 | Đã chốt mô hình; bảng giá, bậc khối lượng/khu vực và phương thức demo cần định nghĩa |
| BR-OR-11 | Chỉ chủ shop của đơn được chuyển đơn của shop mình sang “Đang giao”; thao tác và thời điểm phải được lưu. Không cho chủ shop khác sửa trạng thái. | Phân quyền | D-017 | Đã chốt quyền; điều kiện trạng thái nguồn còn cần thiết kế |
| BR-OR-12 | Người mua là chủ đơn chỉ được hủy **trước khi shop xác nhận**. Sau khi shop xác nhận, người mua không còn quyền hủy qua luồng này. Hủy và xác nhận đồng thời phải giải quyết theo trạng thái được lưu trước, không để đơn vừa hủy vừa xác nhận. | Phân quyền/ràng buộc | D-017 | Đã chốt |
| BR-OR-13 | Nếu buyer không bấm “Đã nhận”, đơn “Đang giao” sẽ tự chuyển “Hoàn tất” sau 3 ngày, tính từ lúc vào “Đang giao” (BA diễn đạt thành 72 giờ để kiểm thử). Lưu nguồn `auto` và thời điểm; mở quyền đánh giá. Tác vụ chạy lại không hoàn tất hoặc cấp quyền lần hai. | Ràng buộc | D-019/020 | Đã chốt; cần đối chiếu cách hiểu 72 giờ so với ngày lịch |
| BR-OR-14 | Buyer đã bấm “Đã nhận” không tự hoàn tác trên giao diện; nếu bấm nhầm phải liên hệ shop/admin. Shop kiểm tra hàng hoàn trước khi xử lý hoàn tiền theo nhu cầu người dùng. | Quy trình ngoại lệ | D-019 | Đã chốt kênh xử lý; luồng hoàn tiền ngoài phạm vi đề cương, chưa đặc tả/triển khai |
| BR-OR-15 | Khi sandbox thanh toán thất bại, các đơn đã tạo được giữ với trạng thái thanh toán `Chờ thanh toán`; buyer có thể thử lại trên chính các đơn đó. Retry không tạo đơn hoặc trừ kho lần hai. | Ràng buộc | D-021 | Đã chốt giữ đơn; hạn thanh toán và quyền shop xử lý trước khi thanh toán còn mở |
| BR-OR-16 | Với đơn chọn thanh toán trước qua sandbox, chủ shop chỉ được xác nhận và chuyển đơn sang các bước xử lý sau khi thanh toán thành công. Backend kiểm tra trạng thái thanh toán khi chuyển trạng thái; giao diện ẩn/vô hiệu nút không thay thế kiểm tra này. COD demo không chịu điều kiện thanh toán trước này. | Phân quyền/ràng buộc | D-022 | Đã chốt; hạn chờ thanh toán còn mở |

Theo D-016, chi tiết bảng giá và phương thức vận chuyển demo được **hoãn làm rõ**, không gán con số giả trong giai đoạn BA hiện tại.

Trạng thái giao hàng và thanh toán là hai trục riêng. Với cổng sandbox, lần thanh toán thất bại giữ `paymentStatus=Chờ thanh toán` cho các đơn đã tạo; người mua thử lại dùng cùng mã đơn. Theo D-022, shop không được xác nhận/xử lý đơn trả trước đến khi sandbox báo thành công. COD demo đi theo nhánh không trả trước; hạn chờ thanh toán vẫn cần chốt.

## Trạng thái đơn và quyền thao tác

Với **mỗi đơn của một shop**, khung luồng là: `Chờ shop xác nhận → Shop xác nhận → [bước chuẩn bị nếu có] → Đang giao → Hoàn tất`. Từ “Đang giao”, buyer có thể bấm “Đã nhận” hoặc hệ thống tự hoàn tất sau 3 ngày. Hai nguyên nhân hoàn tất phải được lưu khác nhau và đều mở quyền đánh giá. Người mua được hủy từ `Chờ shop xác nhận` sang `Đã hủy`; sau xác nhận của shop thì không. Chủ shop đúng quyền tự chuyển đơn sang `Đang giao`. Tên trạng thái trung gian còn cần thiết kế; không suy ra có giao hàng thật. Trạng thái thanh toán COD demo/sandbox được ghi riêng với trạng thái giao hàng.

Quyền và ngưỡng hủy đã chốt ở D-017; buyer bấm “Đã nhận” từ `Đang giao` đã chốt ở D-018. D-020 chốt tự hoàn tất sau 3 ngày và cũng mở quyền đánh giá. Bấm nhầm cần liên hệ shop/admin; không có nút tự hoàn tác.

| Trạng thái hiện tại | Hành động | Người thao tác | Kết quả |
|---|---|---|---|
| Chờ shop xác nhận | Hủy đơn | Buyer là chủ đơn | Đã hủy; hoàn kho đúng một lần |
| Chờ shop xác nhận | Xác nhận đơn | Chủ shop đúng đơn | Shop đã xác nhận; từ đây buyer không hủy qua luồng này |
| Sau shop xác nhận | Chuyển sang Đang giao | Chủ shop đúng đơn | Đang giao; điều kiện trạng thái nguồn cụ thể còn thiết kế |
| Đang giao | Bấm Đã nhận | Buyer là chủ đơn | Hoàn tất, lưu người/thời điểm xác nhận và mở quyền đánh giá theo D-018 |
| Đang giao đủ 3 ngày | Tự hoàn tất | Hệ thống | Hoàn tất, lưu nguồn `auto` và thời điểm; mở quyền đánh giá |

Hai yêu cầu `Hủy` và `Shop xác nhận` trên cùng đơn phải được cập nhật có điều kiện: thao tác thành công trước quyết định trạng thái, thao tác sau bị từ chối với trạng thái mới.

### Bảng quyết định quyền tạo đánh giá

Xét theo thứ tự dưới đây; mỗi đơn/dòng chỉ tạo một review. Quyền đánh giá dựa vào đơn “Hoàn tất” từ buyer xác nhận **hoặc** tự động sau 3 ngày. Nguồn hoàn tất phải lưu trong lịch sử đơn; trả hàng sau hoàn tất không đảo ngược quyền này.

| Chủ đơn? | Dòng thuộc đơn? | Đơn hoàn tất (`buyer` hoặc `auto`)? | Đã có review cho dòng? | Kết quả |
|---|---|---|---|---|
| Không | Bất kỳ | Bất kỳ | Bất kỳ | Từ chối; không lộ thông tin đơn người khác |
| Có | Không | Bất kỳ | Bất kỳ | Từ chối: dòng không thuộc đơn |
| Có | Có | Không | Bất kỳ | Từ chối: chưa đủ điều kiện, gồm đơn hủy trước hoàn tất |
| Có | Có | Có | Có | Từ chối tạo trùng; cho phép đi luồng sửa của chính người viết |
| Có | Có | Có | Không | Cho tạo review, kể cả sau khi trả hàng |

## User stories và tiêu chí nghiệm thu

### US-OR-01 — Đặt và theo dõi đơn (PB-03; UC-04/05/06)

Là người mua, tôi muốn xác nhận giỏ và theo dõi đơn của mình để biết đã mua gì, với giá nào và đơn đang ở bước nào.

- **Given** tôi đã đăng nhập và chọn SKU còn bán; **When** tôi xem bước xác nhận; **Then** hệ thống hiển thị lại giá, số lượng, shop và tổng tiền từ dữ liệu máy chủ trước khi tôi đặt.
- **Given** tôi chọn hàng của hai shop trong một giỏ; **When** tôi đặt một lần thành công; **Then** hệ thống tạo đơn riêng cho từng shop, hiển thị mã đơn/trạng thái của từng shop cho tôi, và mỗi shop chỉ xem/xử lý đơn của mình.
- **Given** giỏ có shop A còn hàng và shop B hết hàng; **When** tôi đặt một lần; **Then** chỉ đơn A được tạo và trừ kho, B không có đơn/trừ kho; kết quả nêu rõ B thất bại và tổng tiền chỉ tính phần A.
- **Given** tôi chọn hàng của nhiều shop, mỗi shop có nơi gửi, khối lượng và phương thức vận chuyển demo; **When** tôi xem trang xác nhận; **Then** hệ thống hiển thị phí mô phỏng riêng từng shop, tổng phí bằng tổng các phí đó và tổng tiền phải trả trước khi tôi xác nhận.
- **Given** một shop không tạo được đơn do hết hàng; **When** hệ thống trả kết quả đặt hàng; **Then** phí và tổng tiền cuối chỉ gồm các shop tạo đơn thành công, đồng thời hiển thị thay đổi so với số tiền tôi vừa xem để xử lý theo chính sách xác nhận lại còn cần chốt.
- **Given** tôi chọn COD demo hoặc cổng sandbox; **When** tôi đến bước thanh toán; **Then** hệ thống thể hiện rõ đây là giao dịch thử nghiệm và không phát sinh tiền thật.
- **Given** các đơn theo shop đã được tạo và thanh toán sandbox thất bại; **When** tôi xem kết quả; **Then** các đơn vẫn tồn tại với trạng thái thanh toán “Chờ thanh toán” và có cách thử lại; không hiển thị là đã thanh toán.
- **Given** tôi thử lại thanh toán sandbox cho các đơn đang chờ; **When** yêu cầu được gửi lại; **Then** hệ thống dùng các mã đơn/snapshot hiện có, không tạo đơn mới và không trừ kho lần hai.
- **Given** đơn trả trước còn “Chờ thanh toán”; **When** chủ shop yêu cầu xác nhận hoặc chuyển sang “Đang giao”; **Then** backend từ chối, giữ nguyên trạng thái đơn.
- **Given** sandbox xác nhận thanh toán thành công cho đơn trả trước; **When** chủ shop đúng quyền xác nhận đơn; **Then** hệ thống cho xử lý đơn theo luồng trạng thái đã chốt và lưu căn cứ thanh toán.
- **Given** giá hoặc tồn kho thay đổi; **When** tôi đặt; **Then** hệ thống báo thay đổi và yêu cầu xác nhận lại hoặc từ chối tạo đơn; không tạo đơn một phần hay trừ kho sai.
- **Given** tôi đã có đơn; **When** tôi mở lịch sử; **Then** tôi chỉ xem được đơn của mình cùng trạng thái và các dòng hàng đã chốt.
- **Ngoại lệ:** SKU ngừng bán/hết hàng (D-014 đã chốt xử lý theo shop), yêu cầu gửi lặp, lỗi hệ thống khi tạo một đơn con, sandbox thất bại (giữ đơn theo D-021), thiếu nơi gửi/nhận/khối lượng hoặc bảng phí, truy cập đơn của shop khác. Cần chốt bảng phí demo, xử lý khi tổng thay đổi và thời hạn chờ thanh toán trước khi story **sẵn sàng nhận sprint**.

### US-OR-02 — Xác nhận nhận hàng (PB-03; UC-06)

Là người mua, tôi muốn xác nhận đã nhận đơn để ghi nhận việc hoàn tất và mở quyền đánh giá sản phẩm tôi đã mua.

- **Given** đơn thuộc tôi và đang ở trạng thái “Đang giao”; **When** tôi bấm “Đã nhận hàng”; **Then** hệ thống chuyển đơn sang “Hoàn tất”, lưu người xác nhận và thời điểm, rồi mở quyền đánh giá các dòng của đơn.
- **Given** shop vừa chuyển đơn sang “Đang giao” và chưa đủ 3 ngày; **When** tôi chưa bấm “Đã nhận hàng”; **Then** tôi chưa thể viết review.
- **Given** đơn không thuộc tôi hoặc đã bị hủy trước xác nhận; **When** tôi yêu cầu xác nhận; **Then** hệ thống từ chối, không cấp quyền đánh giá.
- **Given** đơn đã “Đang giao” đủ 3 ngày và buyer chưa xác nhận; **When** tác vụ tự hoàn tất chạy; **Then** đơn chuyển “Hoàn tất”, lưu nguồn `auto` và thời điểm, không ghi buyer đã bấm “Đã nhận”, đồng thời mở quyền đánh giá.
- **Given** buyer bấm “Đã nhận” gần lúc tác vụ tự hoàn tất; **When** hai yêu cầu xử lý cùng đơn; **Then** chỉ một chuyển trạng thái thành công, nguồn hoàn tất khớp thao tác thắng và quyền đánh giá chỉ được cấp một lần.
- **Given** buyer đã bấm “Đã nhận”; **When** buyer muốn hoàn tác; **Then** giao diện không cho tự hoàn tác và hướng dẫn liên hệ shop/admin để xem xét.
- **Ngoại lệ/chưa chốt:** không cho xác nhận khi đơn chưa vào “Đang giao” hoặc đã hủy; chi tiết trạng thái trung gian và trường hợp tranh chấp/nhận nhầm còn cần làm rõ.

### US-OR-03 — Viết đánh giá cho dòng đơn (PB-04; UC-11)

Là người mua có đơn đã hoàn tất, tôi muốn đánh giá từng dòng sản phẩm trong đơn để chia sẻ trải nghiệm mua thật của mình.

- **Given** tôi là chủ đơn, dòng thuộc đơn, đơn đã hoàn tất do tôi xác nhận hoặc hệ thống tự hoàn tất sau 3 ngày, và dòng chưa có review; **When** tôi gửi đánh giá hợp lệ; **Then** hệ thống tạo đúng một review gắn đơn, dòng hàng, sản phẩm, shop và nguồn mua xác thực lấy từ máy chủ.
- **Given** đơn chưa hoàn tất; **When** tôi gửi đánh giá; **Then** hệ thống từ chối và không tạo review, dù shop đã chuyển sang “Đang giao”.
- **Given** tôi đã đánh giá dòng đó; **When** tôi gửi tạo mới lần nữa, kể cả hai yêu cầu đồng thời; **Then** chỉ một review tồn tại và yêu cầu còn lại nhận thông báo trùng.
- **Given** đơn đã hoàn tất rồi sau đó trả hàng; **When** tôi gửi đánh giá cho dòng chưa đánh giá; **Then** tôi vẫn có quyền gửi.
- **Given** review được nhập CSV hoặc tạo làm dữ liệu mồi; **When** hiển thị điểm sao mua hàng xác thực; **Then** review đó không được tính hay gắn nhãn đã mua.
- **Ngoại lệ:** đơn của người khác, dòng sai đơn, đơn hủy trước xác nhận, nội dung không hợp lệ, lỗi xử lý AI. Review đã lưu vẫn tồn tại nếu AI chưa phân tích xong theo đề cương.

### US-OR-04 — Sửa đánh giá của mình (PB-04; UC-11)

Là người mua đã viết đánh giá, tôi muốn sửa nội dung hoặc điểm sao để phản ánh trải nghiệm chính xác hơn.

- **Given** review thuộc tôi và chưa từng sửa; **When** tôi sửa hợp lệ; **Then** hệ thống cập nhật review hiện có, ghi đã dùng một lượt sửa, tăng phiên bản và yêu cầu phân tích lại nội dung mới; không tạo lượt đánh giá thứ hai.
- **Given** review của tôi đã sửa một lần; **When** tôi yêu cầu sửa tiếp; **Then** hệ thống từ chối và giữ nguyên nội dung, điểm sao và phiên bản.
- **Given** review thuộc người khác; **When** tôi yêu cầu sửa; **Then** hệ thống từ chối, không tiết lộ dữ liệu riêng.
- **Given** hai yêu cầu sửa dựa trên cùng một phiên bản và review chưa từng sửa; **When** xử lý đồng thời; **Then** tối đa một yêu cầu thành công, yêu cầu còn lại bị báo xung đột hoặc hết lượt sửa.
- **Given** nội dung mới chưa được AI phân tích; **When** xem tổng hợp; **Then** kết quả AI của phiên bản cũ không được trình bày là kết quả của phiên bản mới.
- **Ngoại lệ/chưa chốt:** review bị admin ẩn, thời hạn cho lượt sửa và cách hiển thị lịch sử sửa còn cần chốt. Số lần sửa đã chốt là một.

### US-OR-05 — Hủy và xử lý trạng thái đơn (PB-03; UC-06/09)

Là người mua, tôi muốn hủy đơn trước khi shop xác nhận để không phải nhận món mình không còn muốn mua. Là chủ shop, tôi muốn xác nhận và chuyển đơn của shop mình sang “Đang giao” để người mua theo dõi tiến độ.

- **Given** đơn của tôi chưa được shop xác nhận; **When** tôi hủy; **Then** đơn chuyển sang Đã hủy, tồn kho được hoàn đúng một lần và đơn không còn quyền đánh giá.
- **Given** shop đã xác nhận đơn; **When** tôi yêu cầu hủy; **Then** hệ thống từ chối và giữ nguyên đơn/kho.
- **Given** tôi gửi hủy gần cùng lúc shop xác nhận; **When** hệ thống xử lý; **Then** chỉ một chuyển trạng thái thắng, thao tác còn lại nhận trạng thái mới và không có đơn vừa hủy vừa xác nhận.
- **Given** đơn thuộc shop của tôi và đã được xác nhận; **When** tôi chuyển sang “Đang giao”; **Then** hệ thống lưu trạng thái, người thao tác và thời điểm; người mua thấy trạng thái mới.
- **Given** đơn thuộc shop khác; **When** tôi yêu cầu xác nhận hoặc chuyển sang “Đang giao”; **Then** hệ thống từ chối, không thay đổi đơn.
- **Ngoại lệ/chưa chốt:** chuyển sang “Đang giao” từ trạng thái trung gian nào, hủy do shop/admin và lỗi sandbox xử lý riêng; không suy ra người bán được hủy sau xác nhận.

## Câu hỏi còn mở cho vòng refinement kế tiếp

1. D-020 đã chốt 3 ngày và quyền đánh giá; cần đối chiếu “3 ngày” là 72 giờ liên tục hay theo ngày lịch nếu nhóm có cách hiểu khác.
2. Một lượt sửa có thời hạn không; review đã bị admin ẩn có được sửa không?
3. Bảng giá demo hoãn theo D-016. Còn mở: khi một shop hết hàng làm tổng thay đổi, có cần buyer xác nhận lại trước sandbox; đơn chờ thanh toán bao lâu?

Sau khi chốt các điểm mở, đối chiếu `docs/scrum/USE_CASES.md`, backlog và API; chưa coi các story trên là bằng chứng tính năng đã hoàn thành.
