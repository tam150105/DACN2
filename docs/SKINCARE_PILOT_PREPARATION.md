# Chuẩn bị pilot skincare — 21/10/2026

Đã chuẩn bị pilot phát triển hướng dẫn, chưa có nhãn tự động và chưa train.

## Kết quả

- Quét đủ 834.251 dòng của reviews_final_cleaned.csv; file gốc không sửa.
- Pool ứng viên tạm thời: 215.369 review (70.579 kem dưỡng, 55.240 serum, 89.550 chống nắng).
- Pilot 300 review: 100 mỗi nhóm, 155 item_id, tối đa 3 review/mã trong mẫu thực tế.
- Mỗi nhóm lấy 30 review mức sao 1–2, 20 review 3 sao, 50 review 4–5 sao. Sao dùng lấy mẫu, không dùng gán sentiment và không hiện trong bảng người gán.
- Seed 42; mỗi bucket nhóm/mức sao/item lấy reservoir tối đa 15 ứng viên, sau đó ưu tiên item ít được chọn. Pilot không đại diện tỷ lệ tự nhiên toàn nguồn, không dùng làm final test.
- Đã loại văn bản trùng chính xác sau NFC/casefold/gộp khoảng trắng với validation/test skincare công khai và holdout cũ có trong data/processed/combined.

## Giới hạn quan trọng

Nhóm sản phẩm suy từ tên, chưa phải phân loại thủ công chuẩn. Khi rà tên đã sửa trường hợp dầu xả bị nhận nhầm là serum do từ dưỡng chất. Các loại dùng đa vùng, sản phẩm lai/treatment và quà tặng vẫn cần duyệt bằng cột Duyệt nhóm. Không xác minh quảng cáo hoặc uy tín sản phẩm.

Chưa rà gần trùng toàn bộ corpus hoặc gần trùng với holdout. Jaccard token set >=0,9 chỉ kiểm tra nội bộ 300 mẫu; heuristic không bảo đảm phát hiện hết paraphrase. Các bộ lọc độ dài, ký tự lỗi, liên kết/liên hệ chỉ là quarantine ứng viên, không kết luận chúng chắc chắn spam.

Không thêm nguồn này vào train trước khi chốt quyền sử dụng và quy trình nhãn. Không tự ánh xạ nhãn điểm nguồn thành 8 khía cạnh.

## Sử dụng bảng

Mở outputs/skincare-pilot-20261021/Skincare_Pilot_300.xlsx. Có hai sheet Huong dan và Gan nhan; 8 cột nhãn có dropdown, 2.400 ô nhãn để trống. Tiến độ tự đếm số dòng đã điền/chưa đủ nhãn/cần phân xử; đã điền không đồng nghĩa đã xác nhận gold.

1. Mỗi người lưu bản riêng, ghi tên ở Người gán.
2. Duyệt nhóm sản phẩm ở cột M trước; sai/không rõ ghi lý do, chưa ép gán tiếp.
3. Gán độc lập 20–30 review đầu trước, ghi bằng chứng cho các ca khó. Đối chiếu để sửa guideline trước khi hoàn tất 300.
4. Không đổi thứ tự/cột ID tùy tiện; giữ nguyên văn. Không dùng kết quả của người còn lại để gán lượt độc lập.
5. Không thay ô chưa gán bằng Không đề cập. Cần phân xử cho ca mixed/không chắc.

## Kiểm tra đã thực hiện

- 6 unit test về phân nhóm, loại tóc/body, combo hỗn hợp và dải sao: pass.
- Đối chiếu đủ 300 nội dung và item_id với đúng raw_row: pass.
- Tất cả trạng thái xử lý cộng lại đúng 834.251 dòng: pass.
- Không có nhãn trong pilot JSON; workbook có 2.400 ô nhãn trống và dropdown.
- Kiểm tra XLSX không diễn giải review bắt đầu bằng dấu bằng thành công thức.
- Workbook render/kiểm tra hiển thị tiếng Việt, quét lỗi công thức; chưa kiểm tra bằng ứng dụng Excel đang mở.

Truy vết máy đọc trong data/processed/skincare_pilot_v1: pilot_300.json (id/item/raw_row/hash), product_inventory.json, candidate_pool.jsonl và preparation_report.json. Không sửa trực tiếp pilot đã được người gán; script mặc định từ chối ghi đè manifest pilot tồn tại. Tùy chọn refresh-unannotated chỉ dành cho tái tạo artifact trước khi giao, không dùng sau khi người dùng bắt đầu gán workbook.
