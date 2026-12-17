# Mốc skincare 20.000 — chuẩn bị ngày 25/10/2026

Mục tiêu là 20.000 review train duy nhất: giữ 5.000 trong snapshot `bamibert_skincare_coverage_v4_20261024`, tuyển thêm 15.000 từ raw. Đây chưa phải snapshot train mới đã được chấp nhận.

## Quy trình

1. Chạy `python -m ai.prepare_skincare_20000`: ưu tiên 5.000 ứng viên mới mỗi nhóm kem dưỡng, serum, chống nắng; nếu một nhóm thiếu mẫu hợp lệ thì tuyển bù từ nhóm khác và ghi đúng phân bố thực tế. Giới hạn 200 review/sản phẩm (1% mục tiêu 20.000) tính cả 5.000 cũ. Không dùng sao hoặc nhãn nguồn để suy ra cảm xúc.
2. Bảo vệ văn bản của các split công khai, snapshot hiện tại, dữ liệu cũ, reservation, quarantine và các lô tuyển trước. Lọc trùng chính xác và token-set Jaccard >=0,9. Câu gắn cờ không tự trở thành “không đề cập”. Loại mẫu quảng cáo rõ; lọc theo tên sản phẩm và từ khóa chỉ là heuristic.
3. Xuất 30 lô, mỗi lô 500 review với nhãn yếu/quy tắc và bằng chứng. `reviewed`, `gold`, `eligible_for_training` đều False.
4. Chạy notebook 08 trên Colab: dùng checkpoint tốt nhất của run `skincare5000_coverage_v4_seed42` làm teacher. Chỉ suy luận 15.000 ứng viên; không train hay chấm test.
5. Bất đồng model/quy tắc, điểm model thấp, quy tắc bỏ phiếu trắng hoặc nội dung cần rà đều để `uncertain`. Ngay cả khi đồng ý và điểm cao, nhãn vẫn chỉ là đề xuất. Mặc định ngưỡng 0,90 là điều kiện ưu tiên rà, không phải độ chính xác được chứng minh.
6. Xuất `summary.json`, `review_sample.json` (300 mẫu ngẫu nhiên + tối đa 300 mẫu ưu tiên) và đầy đủ 30 batch để kiểm tra, sửa nhãn và tuyển lại nếu cần. Không dùng bộ test để chỉnh nhãn/prompt.
7. Chỉ sau bước rà mới chốt snapshot train 20.000 và quyết định tỷ lệ lấy mẫu, loss và ngân sách GPU cho thí nghiệm mới. Bộ đánh giá độc lập do người kiểm tra là công việc riêng; tập validation hiện tại đã được dùng để điều chỉnh nhiều lần.

## File

- Ứng viên/nguồn gốc/bản nháp: `data/processed/skincare_20000_candidates_20261025/`.
- Notebook: `notebooks/train_only/08_Preannotate_Skincare20000.ipynb`.
- Gói upload: `artifacts/skincare_20000_preannotation_20261025/skincare20000_candidates.zip`.
- Kết quả Colab: `MyDrive/DACN2_ABSA_TRAIN/annotation/skincare20000_20261025/teacher_coverage_v4_pass1/`.

Giữ nguyên dữ liệu 5.000, validation/test và checkpoint đã train. Không tạo khẳng định chất lượng hay nhãn người duyệt từ sự tin tưởng của người dùng hoặc điểm tự tin của model.
