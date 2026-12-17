# Thu thập mẫu cho fine-tune lần 2

Upload `00_Collect_Shopee_Pilot.ipynb` lên Colab, chạy CPU. Link TOPMEN người dùng cung cấp đã điền sẵn. Thêm link son môi với `industry=beauty` để có đủ hai ngành. Đây chỉ là bước thu thập; không train và không gán nhãn tự động.

Kết quả lưu trong `MyDrive/DACN2_ABSA_TRAIN/stage2_collection/<run>`: JSONL review chưa gán nhãn, CSV gán nhãn nháp và báo cáo. Không ghi tên tác giả; cần rà thông tin cá nhân còn trong văn bản. CSV nháp chưa nhập trực tiếp được vào bước fine-tune có kiểm tra nhãn A/B/final.

Collector kiểm tra robots.txt, không dùng cookie/proxy hay xử lý CAPTCHA. Endpoint website không có bảo đảm hoạt động. Lần thử thực tế trên máy với sản phẩm `998892038/27707238846` chưa lấy được review: endpoint trả lỗi HTTP. Không coi thư mục đã tạo là crawl thành công. Nếu Colab cũng bị chặn, dùng dữ liệu được shop cung cấp/xuất; không có chức năng vượt chặn.

Lấy tối đa 50 review mỗi ngành, 5 trang mỗi sản phẩm; đây là mẫu thuận tiện theo thứ tự website, không ngẫu nhiên. Loại trùng chính xác với snapshot công khai và trong lần thu thập; chưa rà gần trùng. Không đủ để thay tập test chuẩn 300–500 review mỗi ngành.

Hiện chỉ có bộ thử Shopee. Chưa triển khai crawler TikTok hoặc bộ nhập CSV từ shop. Tạo lại notebook sau khi sửa code: `python create_collection_notebook.py`.
