# Khảo sát Shopee: giỏ hàng nhiều shop

Ngày tra cứu: 15/11/2026. Đây là nguồn tham khảo hành vi công khai, không suy ra cấu trúc CSDL hay API nội bộ của Shopee.

## Điều nguồn chính thức nói

- [Shopee: mua từ nhiều người bán trong cùng lần đặt hàng](https://help.shopee.vn/portal/4/article/79474): người mua thêm hàng từ nhiều shop vào giỏ, chọn các sản phẩm cần mua và bấm Đặt hàng ở một trang thanh toán.
- [Shopee: thanh toán nhiều đơn hàng](https://help.shopee.vn/portal/4/article/79596): có thể chọn nhiều sản phẩm hoặc tất cả trong giỏ để thanh toán cùng lúc.
- [Shopee: phí vận chuyển nhiều shop](https://help.shopee.vn/portal/4/article/79531): phí vận chuyển tính riêng cho nhóm hàng của từng shop, sau đó cộng thành tổng phí.
- [Shopee: phương thức vận chuyển](https://help.shopee.vn/portal/4/article/79518): lựa chọn vận chuyển có thể khác nhau giữa các shop, thậm chí hàng cùng shop có thể bị tách do phương thức vận chuyển.
- [Shopee: các yếu tố tính phí](https://help.shopee.vn/portal/4/article/79391): phí phụ thuộc tổng khối lượng, khoảng cách giữa nơi lấy và nhận, cùng quy định của đơn vị vận chuyển.
- [Shopee: hiển thị phí trên trang thanh toán](https://help.shopee.vn/portal/4/article/79573): hiển thị phí cho từng nhóm hàng của shop và tổng phí ở cuối trang.

## Suy luận thiết kế cho DACN2, chưa phải quyết định

Một giỏ chung và một thao tác đặt hàng có thể tạo **một lần thanh toán ở giao diện**, đồng thời quản lý **đơn theo từng shop** để mỗi chủ shop chỉ xử lý phần của mình. D-013 đã chọn mô hình này cho DACN2; đây không phải khẳng định Shopee dùng đúng cấu trúc dữ liệu này. COD chỉ demo và cổng dùng sandbox, không tiền thật. D-014 chốt shop hết hàng không chặn đơn của shop khác; tổng tiền và kết quả phải tính lại cho phần thành công. Phí giao hàng demo, hủy từng đơn và trạng thái thanh toán còn cần chốt.

## Áp dụng phí vận chuyển cho demo

- **Phương án được chọn ở D-015:** mỗi shop có nơi gửi, mỗi SKU có khối lượng, người mua có nơi nhận và phương thức vận chuyển demo. Dùng bảng giá mô phỏng theo khu vực/khoảng cách và bậc khối lượng/phương thức. Hiển thị phí riêng từng shop trước khi xác nhận, cộng thành tổng; khi một shop thất bại chỉ cộng phí shop tạo đơn thành công.

Chưa định nghĩa bảng giá, bậc cân nặng, khu vực, các phương thức demo hoặc con số cụ thể. Đây không phải giá Shopee hay báo giá vận chuyển thật.

## Cần quyết định

1. Đã trả lời ở D-013: COD demo, cổng sandbox, giỏ chung đặt một lần và đơn riêng cho từng shop.
2. Đã trả lời ở D-014: shop còn hàng vẫn tạo đơn khi shop khác hết hàng.
3. Đã chọn mô hình phí ở D-015; còn mở bảng giá/phương thức demo, trạng thái COD/sandbox và nhà cung cấp sandbox.

Đề cương §3.4 ghi thanh toán giả lập và không vận chuyển thật; D-013 đã làm rõ phạm vi demo phù hợp ràng buộc này.
