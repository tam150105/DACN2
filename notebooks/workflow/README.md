# Quy trình huấn luyện ABSA trên Colab

Bộ này kế thừa cách chia notebook theo bước trong ảnh dự án e-sport; chưa đọc được code repo riêng tư nên không phải bản chuyển đổi trực tiếp từ repo cũ. Phạm vi chỉ gồm **quy trình dữ liệu → huấn luyện → đánh giá → xuất mô hình**, chưa làm sàn, chatbot hoặc mô hình spam.

## Thứ tự chạy

| Notebook | Việc thực hiện | Mức ưu tiên |
|---|---|---|
| 01 Protocol and Environment | Chốt câu hỏi nghiên cứu, nhãn, seed, giao thức đánh giá | Chính |
| 02 Public Data Audit and Freeze | Tải ba nguồn, ánh xạ, kiểm tra trùng, cố định split | Chính |
| 03 TFIDF Baselines | Logistic Regression và SVM, fit trên train | Chính |
| 04 BiLSTM Baseline | Baseline mạng nơ-ron đa khía cạnh | Sau khi baseline đơn giản chạy ổn |
| 05 Stage1 PhoBERT Train | Fine-tune lần 1, chọn checkpoint bằng validation | Chính |
| 06 Stage1 Evaluation | Đánh giá các mô hình trên cùng test public | Sau khi chốt cấu hình |
| 07 Own Data Annotation and Split | Gán nhãn tay hai người, phân xử, chia theo sản phẩm | Khi có dữ liệu thật |
| 08 Stage2 Domain Adaptation | Nạp checkpoint lần 1, fine-tune dữ liệu riêng | Khi hoàn tất 07 |
| 09 Before After and Forgetting | Cùng test riêng trước/sau; kiểm tra giảm điểm public | Chính cho lần 2 |
| 10 Optional Ablation Validation | Bỏ FashionReviews hoặc train riêng từng ngành | Nâng cao, tốn GPU |
| 11 Unified Comparison and Error Analysis | Bảng so sánh thống nhất, phân tích lỗi | Chính |
| 12 Export and Inference Demo | Đóng gói checkpoint, ví dụ suy luận | Chính |

Notebook 10 phục vụ lựa chọn bằng **validation**, nên thực hiện trước khi mở test ở 06/09 nếu dùng để chọn cấu hình cuối. Số thứ tự biểu diễn nhóm công việc, không cho phép dùng test để tune. Notebook 07 có thể chuẩn bị song song với 02–05; nếu đã có test riêng, kiểm tra giao nhau với public trước lần 1.

## Chạy thế nào?

1. Upload từng `.ipynb` lên Colab. Mỗi notebook chứa code module cần thiết, không cần upload cả repo.
2. Dùng cùng tài khoản Drive. Thư mục mới là `MyDrive/DACN2_ABSA_WORKFLOW`, tách khỏi kết quả smoke cũ.
3. Chạy từ trên xuống. `SMOKE=True` chỉ kiểm tra luồng với 16 review/nguồn; toàn bộ điểm và checkpoint smoke nằm riêng trong `runs/smoke`.
4. Sau khi kiểm tra luồng, chọn GPU và đổi `SMOKE=False` ở **tất cả** notebook của thí nghiệm đầy đủ. Kết quả đi vào `runs/full`.
5. Notebook 02 và 07 dừng trước khi khóa snapshot để bạn đọc audit. Đổi cờ audit sau khi kiểm tra; đây là điểm kiểm soát dữ liệu, không phải bước huấn luyện.
6. Không ghi đè snapshot/run. Khi thay dữ liệu hoặc tham số, dùng phiên bản/thư mục và run ID mới. Với lỗi giữa chừng, kiểm tra kết quả đã lưu trước khi chủ động xóa/thay run ID; code không tự xóa.
7. Nếu evaluation đã có, đọc các JSON trong `evaluations/` hoặc dùng tag mới để chạy lại. Không cần train lại khi chỉ muốn vẽ/đọc kết quả.

## Điểm nâng cấp thực chất

- **ABSA đa khía cạnh** thay vì chỉ phân loại cảm xúc toàn câu. Một review có thể đồng thời khen vải và chê size.
- **Nhãn thiếu được mask**: nguồn không gán một khía cạnh không có nghĩa khách không nhắc đến nó. Tránh tạo nhãn âm giả khi gộp ba bộ.
- **Snapshot có checksum và không ghi đè**, cùng ID test cho mọi mô hình; kiểm tra exact duplicate liên split và rà soát gần trùng có giới hạn.
- **Train/evaluation tách riêng**. TF-IDF, BiLSTM và PhoBERT không đọc test để fit/chọn checkpoint.
- **Fine-tune lần 2 nạp cả encoder và head của lần 1**, learning rate nhỏ hơn, optimizer mới; có tùy chọn rehearsal từ public train. Đây là thích nghi miền, không phải train lại hai lần từ mô hình gốc.
- **So sánh trước/sau trên cùng test riêng**, đồng thời đánh giá public test để quan sát quên kiến thức. Chặn đánh giá nếu test đã xuất hiện trong train/validation của checkpoint hoặc checkpoint cha.
- **Gán tay hai người và phân xử bất đồng**, không biến nhãn model thành gold; raw agreement được báo cáo đúng tên, chưa thay thế Cohen kappa.
- **Đánh giá từng ngành/khía cạnh/lớp** với support, confusion matrix và danh sách lỗi; không chỉ báo cáo accuracy.

## Giới hạn cần ghi rõ

- FashionReviews train-only; nguồn gốc từng dòng/nhãn và dữ liệu tăng cường chưa đủ rõ. Khía cạnh `fashion_style` và `fashion_design` giữ riêng do chưa chứng minh tương đương.
- Dữ liệu làm đẹp chủ yếu **son môi**. Không tuyên bố hỗ trợ mọi mỹ phẩm hoặc các khía cạnh kích ứng/hạn dùng/chính hãng khi chưa có nhãn phù hợp.
- TF-IDF/BiLSTM dùng tách khoảng trắng, PhoBERT dùng underthesea. BiLSTM dùng sampling tự nhiên, PhoBERT cân bằng nguồn. Bảng hiện tại so sánh pipeline, chưa cô lập hoàn toàn lợi ích kiến trúc.
- Bộ tìm gần trùng có giới hạn bucket/số cặp và có thể bỏ sót; không bảo đảm không còn rò rỉ ngữ nghĩa. Public không có product ID đầy đủ nên không thể bảo đảm group split theo sản phẩm cho public.
- Dữ liệu riêng chia nhóm khoảng 70/15/15, không bảo đảm đúng tỷ lệ số review. Cần nhiều nhóm và kiểm tra số lượng test từng ngành. Thu thập đủ để đáp ứng mục tiêu 300–500 review test/ ngành; không tự nhận đạt mục tiêu.
- Hệ thống xác minh khai báo nguồn/gán nhãn và kiểm tra cấu trúc; không tự chứng minh nhãn đúng hoặc người gán là người thật. Cần nhóm đọc và kiểm soát chất lượng.
- Softmax chưa hiệu chuẩn; chưa có confidence interval/kiểm định thống kê. Chạy nhiều seed nếu đủ tài nguyên, báo cáo mean±std đúng dữ liệu thực tế.
- Full PhoBERT mặc định tối đa 30.000 lượt lấy mẫu có hoàn lại/epoch. Không đồng nghĩa mỗi epoch duyệt toàn bộ dữ liệu. Early stopping dựa validation; chưa hỗ trợ resume optimizer chính xác sau mất phiên Colab.
- Rehearsal mặc định tắt; bật cần thí nghiệm validation với tỷ lệ nguồn rõ ràng. Việc public train đã thấy dữ liệu gần trùng own test cần rà soát thêm ngoài exact hash.
- Không có mã cào Shopee/TikTok; dùng shop tự xuất/người dùng thử/nguồn có quyền. Không phát hành dữ liệu khách hoặc dữ liệu nguồn trái điều kiện sử dụng.
- **Chưa train thật bộ quy trình này.** Notebook được sinh với output rỗng. Chạy test kỹ thuật offline không chứng minh chất lượng mô hình.

## Tài liệu nguồn

- [FashionReviews](https://huggingface.co/datasets/vinhplaykennen/FashionReviews)
- [Vi-CloABSA repository](https://github.com/quochungvnu24/ViCloABSA), [PACLIC 2024](https://aclanthology.org/2024.paclic-1.22/)
- [ABSA son môi repository](https://github.com/linh222/Aspect-based-Sentiment-Analysis-for-Vietnamese-Reviews-about-Beauty-Product-on-E-commerce-Websites), [PACLIC 2022](https://aclanthology.org/2022.paclic-1.84/)
- [LogisticRegression](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html), [PyTorch LSTM](https://docs.pytorch.org/docs/stable/generated/torch.nn.LSTM.html)

Muốn sửa code chung, sửa `ai/workflow_data.py`, `ai/workflow_models.py`, `ai/train_absa.py`, rồi chạy `python create_workflow_notebooks.py` để đóng gói lại. Không cần sửa cùng một module trong 12 notebook thủ công. Notebook 01/02 cũ vẫn giữ nguyên; bộ mới nằm trong thư mục `workflow`.
