# Kế hoạch mở rộng BamiBERT sang skincare

Ngày: 20/10/2026. Trạng thái: kế hoạch triển khai; chưa train, chưa sửa model đang phục vụ.

Cập nhật 21/10/2026: người dùng đã chốt 8 khía cạnh skincare. Thay `skincare_overall` trong đề xuất ban đầu bằng `skin_suitability`; định nghĩa ở `docs/SKINCARE_ANNOTATION_GUIDE.md`. Chưa thay taxonomy của checkpoint hoặc code train hiện tại.

## 1. Mục tiêu và nguyên tắc

Thêm khả năng đọc review kem dưỡng, serum, chống nắng trong khi duy trì các khía cạnh thời trang và son đã có. Xử lý toàn bộ nguồn mới để tuyển chọn, nhưng không đưa mọi dòng vào train bằng mọi giá. Đích là chất lượng trên review tiếng Việt thật, không phải số mẫu lớn hoặc điểm trên nhãn suy từ sao.

Ba loại dữ liệu phải phân biệt:
- Gold: nhóm tự gán nhãn từ nội dung, có quy trình kiểm tra/phân xử.
- Weak/silver: nhãn suy từ điểm hoặc model/LLM, chưa được người kiểm tra đầy đủ.
- Unlabeled: review chưa đủ nhãn; vẫn có giá trị cho tuyển mẫu/annotation, không giả thành not_mentioned.

Không ghi đè checkpoint cũ. Không thay bộ test để chạy theo kết quả. Không dùng số sao/điểm khía cạnh làm đầu vào model phân tích văn bản.

## 2. Hiện trạng đã xác minh trong dự án

Checkpoint `bamibert_source_sqrt_capped`:
- Encoder Qualcomm-AI-Research/BamiBERT; 13 khía cạnh, 4 lớp: not_mentioned/negative/neutral/positive.
- Max length 256, word_segmenter none, batch vật lý 4, gradient accumulation 4, hiệu dụng 16.
- 88.890 review train: FashionReviews 71.151, ViCloABSA 4.990, son 12.749.
- Sampling bằng nhau giữa các nguồn, có hoàn lại; class balance source_sqrt_capped.
- Best epoch 4, validation balanced domain score 0,8135765 theo cấu hình lưu; không so trực tiếp con số này với bộ gold mới nếu khác dữ liệu/metric.

**Điều chỉnh nhận định trước:** code đã cân bằng nguồn, nên số dòng lớn không tự biến thành 90% lượt học. Thêm nguồn thứ tư vào sampler hiện tại sẽ cho kỳ vọng 25% mỗi nguồn; vẫn cần kiểm soát chất lượng nhãn và ảnh hưởng gradient.

Dữ liệu mới:
- Raw 834.251 dòng; 824.459 văn bản chuẩn hóa khác nhau; 426 item_id không rỗng (chưa xác minh mọi nhóm là skincare hoặc sản phẩm khác nhau).
- Nhãn 0 positive / 1 negative / 2 neutral suy ra từ điểm nguồn, không có lớp not_mentioned riêng.
- Chưa xác minh người/quy trình tạo điểm nguồn và giấy phép sử dụng.
- Audit và điều tra: `docs/SKINCARE_DATA_AUDIT.md`, `docs/SKINCARE_LABEL_FINDINGS.md`.

## 3. Phạm vi nhãn v2 đã chốt

Giữ nguyên tên, thứ tự và định nghĩa 13 khía cạnh cũ. Chốt danh sách mới ngày 21/10/2026; pilot dùng để kiểm tra hướng dẫn gán nhãn và độ thống nhất. Mọi thay đổi sau pilot phải có version và quyết định rõ, không sửa âm thầm giữa các run so sánh.

| Review skincare | Khía cạnh | Quy tắc |
|---|---|---|
| Độ phù hợp với da | skin_suitability | Cần nhận xét hợp/không hợp; chỉ nêu loại da không đủ để suy cảm xúc |
| Kết cấu, độ thấm, nhờn rít, vón | skincare_texture | Không đồng nhất lipstick_texture |
| Hiệu quả sau sử dụng do reviewer nhận xét | skincare_effectiveness | Chưa dùng/chưa biết hiệu quả không phải positive; không khẳng định hiệu quả y khoa |
| Phản ứng khi dùng: rát, ngứa, châm chích... | skin_reaction | Phân tích trải nghiệm được kể, không kết luận nguyên nhân hay chẩn đoán |
| Giá | price | Dùng chung chỉ theo cùng định nghĩa gold |
| Mùi | smell | Dùng chung chỉ theo cùng định nghĩa gold |
| Đóng gói | packing | Pilot phân định vận chuyển/bao bì sản phẩm trước khi dùng chung |
| Giao hàng | shipping | Chỉ nội dung giao hàng rõ ràng |

Đã chốt 4 đầu mới → tổng 17 đầu trong thiết kế v2. `skincare_overall` không nằm trong danh sách được chọn; lời khen/chê chung có thể giữ làm metadata, không tự chuyển thành hiệu quả/phù hợp da. Ba cột nhãn công khai product_quality/service/delivery giữ thành metadata/proxy để tuyển mẫu; không tự ánh xạ chúng thành 8 đầu skincare trên. Đặc biệt service không tự bằng shipping hoặc service_combined.

Mỗi đầu có 4 lớp. Khía cạnh đã được người kiểm tra và không có trong nội dung → not_mentioned. Khía cạnh chưa gán → -100. Nếu cùng đầu có nhiều polarity không thể phân xử theo guideline, gắn mixed trong metadata và mask -100 cho MVP; không ép thành neutral.

## 4. Các giai đoạn và đầu ra

### A. Chốt baseline, quyền dùng và manifest (1–2 ngày công)

- Ghi hash config/classifier, revision encoder/tokenizer, taxonomy và metric baseline; giữ checkpoint read-only theo quy trình.
- Tạo manifest cho cả ba nguồn cũ và nguồn mới, tách raw/read-only và derived.
- Đọc giấy phép đầy đủ hoặc chờ xác nhận quyền sử dụng từ chủ dữ liệu trước huấn luyện trên nguồn này. Có thể tiếp tục audit/thiết kế trong lúc chờ; không tự nhắn tác giả khi chưa được user yêu cầu.
- Ghi nhận original published train/validation/test, không gọi các tập công khai là gold gán tay.

Nghiệm thu: tái lập inference checkpoint cũ, có baseline theo nguồn/khía cạnh và danh sách file/hash; trạng thái quyền sử dụng rõ.

### B. Audit và tuyển review từ toàn bộ raw (1–3 ngày công)

- Lọc nhóm sản phẩm bằng tên/metadata, xác minh mẫu; mỗi record có original id, source, product/item, text hash, nhóm, quyết định giữ/loại và lý do.
- Tách rỗng, spam, review chép quảng cáo, không đúng ngành, mâu thuẫn/không nối nguồn rõ. Review ngắn thật không tự loại chỉ vì ngắn.
- NFC + chuẩn hóa khoảng trắng để so trùng; giữ nguyên text gốc. Không xóa từ phủ định hoặc emoji có ý nghĩa.
- Gom exact/near duplicates và biến thể cùng sản phẩm trước chia tập; không ghép gần trùng chỉ vì một số từ phổ biến.
- Quarantine văn bản published validation/test và các bản gần trùng khỏi train; giữ nguyên nguồn công khai để truy vết.
- Hai tập published validation/test có union 246.354 normalized texts; vì đều nằm trong raw, trần train pool ngoài chúng là 578.105 text trước các lọc khác. Đây là trần audit, không phải cam kết dữ liệu train cuối.
- Lập bảng số review, sản phẩm, độ dài, sao theo từng nhóm, và tần suất dấu hiệu negative; sao chỉ hỗ trợ phân tầng tuyển mẫu.

Nghiệm thu: báo cáo flow 834.251 → từng lý do loại/quarantine/giữ, sample inspection và manifest sạch. Chưa suy nhãn từ số sao.

### C. Pilot guideline và gold (pilot 2–4 ngày công; mở rộng tùy tốc độ thực tế)

- Pilot 300–500 review: ưu tiên ba nhóm kem dưỡng/serum/chống nắng, nhưng quota cuối dựa số sản phẩm thật có trong nguồn.
- Hai người gán độc lập toàn bộ pilot; giải quyết bất đồng, cập nhật ví dụ ranh giới không đề cập/chưa dùng/neutral/mixed.
- Đo agreement về aspect presence và sentiment riêng; báo cáo theo khía cạnh, không chỉ một số gộp. Mục tiêu vận hành ban đầu kappa khoảng 0,70 hoặc hơn; luôn xem confusion/support vì imbalance ảnh hưởng agreement. Chưa đạt thì sửa guideline và thử lại trên mẫu mới.
- Sau pilot, gán khoảng 5.000 review duy nhất nếu nguồn đủ đa dạng và quyền sử dụng rõ.
- Chia dự kiến 3.500 train / 750 validation / 750 test theo nhóm sản phẩm và cụm trùng; số thực tế được lệch để bảo vệ nhóm, không ép đủ từng số bằng cách làm rò rỉ.
- Quota nhóm và rare class chủ yếu áp dụng train; validation/test giữ phân phối phản ánh pool mục tiêu. Có thể thêm challenge set riêng, không trộn âm thầm vào metric tự nhiên.
- 20–30% phần mở rộng được gán độc lập hai người, mọi ca không chắc cần phân xử; các mẫu eval kiểm tra kỹ. Lưu annotator, version guideline, trạng thái reviewed và evidence span khi khả thi.
- Nhóm test: giấu nhãn khỏi người chỉnh model/prompt, chỉ mở khi chốt ứng viên. Vì đã duyệt mẫu public test trong audit, gold test mới chưa được dùng để tune là đánh giá xác nhận chính.

Nghiệm thu: taxonomy version cố định, gold manifest, agreement, support theo aspect/class. Nếu lớp ít mẫu, không tuyên bố metric ổn định; tuyển bổ sung có truy vết, không nhân bản eval.

### D. Cập nhật pipeline an toàn (2–4 ngày công)

Các thay đổi cần làm, chưa có sẵn:
1. Taxonomy v2, adapter và mask: cập nhật schema không làm record cũ đổi nghĩa.
2. Warm start mở rộng head: code hiện từ chối taxonomy khác. Copy encoder/tokenizer và đúng block 4 logits của 13 đầu cũ theo TÊN; khởi tạo 4 đầu mới, không bật strict=False rồi hy vọng mapping đúng. Kiểm tra trong eval mode logits 13 đầu cũ giữ nguyên trước khi cập nhật trọng số.
3. Không word-segment dữ liệu mới vì checkpoint BamiBERT dùng word_segmenter none; audit token toàn pool và mọi nhóm trước khi chọn length.
4. Sampler phân cấp: chọn nhóm nguồn trước, sau đó gold/weak và review; hỗ trợ quota cùng manifest vòng quay không hoàn lại cho skincare.
5. Theo dõi số lần mỗi review được lấy, số nhãn được giám sát trên mỗi head và khối lượng loss theo nguồn. Tỷ lệ review không bằng tỷ lệ gradient tuyệt đối.
6. Loss gold=1; weak thử hệ số nhỏ (ví dụ 0,25) chỉ khi qua QC. Chuẩn hóa theo số đầu được giám sát trong từng review. Class weights chỉ tính train, cap như cơ chế cũ; không tự tăng trọng số lớp không có support.
7. Validation tách fashion/lipstick/skincare và theo từng nguồn cũ; không gộp son và skincare vào một beauty score làm che suy giảm.
8. Coverage sampler: WeightedRandomSampler có hoàn lại hiện tại không đảm bảo dùng hết. Vòng quay nguồn mới phải giữ seed, cursor, manifest checksum, seen IDs, loại bỏ holdout.
9. Export/inference tương thích taxonomy version; backend chỉ hiển thị đầu skincare cho ngành phù hợp. Giữ đường rollback.

Kiểm thử có ý nghĩa: copy đúng trọng số cũ; mapping source 0 không lẫn model not_mentioned 0; unknown=-100 không tham gia loss; quota/coverage; không giao train-holdout; export-load giữ predictions; API đọc đúng taxonomy cũ/mới. Smoke 32–64 review kiểm tra kỹ thuật, không dùng điểm smoke để đánh giá AI.

### E. Fine-tune pilot bằng gold (1–3 run, thời gian theo GPU)

- Baseline B0: checkpoint cũ trên khía cạnh cũ và các đầu chung có định nghĩa tương thích. Không báo F1 đầu mới chưa tồn tại là baseline 0 giả tạo.
- Ứng viên B1: cùng initialization v2, gold mới + replay cũ, skincare 25% / dữ liệu cũ 75% (mỗi nguồn cũ 25%).
- Nếu B1 qua cổng, B2: skincare 50% / dữ liệu cũ 50% (mỗi nguồn cũ khoảng 16,67%). B1/B2 bắt đầu từ cùng checkpoint baseline, không nối B2 từ B1 khi muốn so sampling.
- Gợi ý đầu tiên: max_length 256 nếu audit đạt yêu cầu; effective batch 16; LR encoder 1e-5, LR head mới 2e-5 như giả thuyết thử; tối đa 3 epoch, patience 2, clip 1, weight decay 0,01. Không bảo đảm đây là tối ưu. Giữ số lượt học/ngân sách so sánh tương đương.
- Epoch demo 20.000 lượt: với 25% skincare là 5.000 lượt skincare và 5.000 mỗi nguồn cũ; đây có hoàn lại nếu gold pool nhỏ. Theo dõi overfit do lặp; epoch_samples không đồng nghĩa review duy nhất.
- Chọn trên validation có ràng buộc giữ chất lượng cũ; không train tiếp chỉ vì train loss giảm.

Nghiệm thu: qua các cổng ở mục 6; nếu không qua thì sửa guideline, sampling, loss hoặc LR, không tăng dữ liệu mù quáng.

### F. Mở rộng toàn pool theo đợt (nhiều chu kỳ, chưa hứa thời gian)

Các mốc là số REVIEW TRAIN DUY NHẤT được tuyển tích lũy, không bao gồm holdout: 20k → 50k → 100k → các lô bổ sung tối đa khoảng 100k cho đến hết pool hợp lệ. Gold 3.500 là mốc trước các mốc trên. Tăng dữ liệu chỉ khi có ích, không mặc định mọi mốc cần một run đầy đủ mới.

- Dùng ứng viên đạt cổng làm teacher đề xuất nhãn mới; hoặc LLM hỗ trợ nếu được cấu hình/quyền truyền dữ liệu rõ. Không coi confidence cao là nhãn đúng, không tự gửi dữ liệu cho API ngoài khi chưa có phép phù hợp.
- Nhãn weak công khai chỉ hỗ trợ triage; không tạo skincare_effectiveness/skin_reaction từ product_quality. Không có evidence → unknown hoặc yêu cầu người kiểm tra, không mặc định not_mentioned.
- Ưu tiên người kiểm tra bất đồng teacher/rule, lớp hiếm, review nhiều cảm xúc, chưa dùng và từng nhóm sản phẩm. Không chỉ chọn ca dễ tích cực.
- QC mỗi lô: mẫu ít nhất 300–500 review phân tầng + mẫu tự nhiên độc lập, đủ mỗi head/class xuất hiện để xem lỗi. Khoảng ước lượng và số mẫu phải báo; mục tiêu agreement người–nhãn ít nhất 90% là cổng kỹ thuật tạm thời, không phải chuẩn khoa học cho mọi lớp. Ca rare chưa đủ bằng chứng giữ gold-only/mask; không cho aggregate 90% che lỗi minority.
- Tách skincare gold và skincare weak trong sampler/loss. Ví dụ ở tổng skincare 50% có thể dành 25% lượt toàn run cho gold, 25% weak; ba nguồn cũ chia 50% còn lại. Hệ số weak thử 0,25, theo validation.
- Train có replay cũ ở mọi đợt cập nhật encoder; không có giai đoạn skincare-only kéo dài theo mặc định.
- Dùng manifest vòng quay để mọi mẫu được DUYỆT đều có lượt tiếp xúc; ghi coverage. Nếu pool 500k, quota mới 20k UNIQUE/lượt vòng quay thì khoảng 25 lượt để đọc hết một lần, không tương đương bắt buộc 25 lần train lại hoặc 25 epoch với early stopping bỏ qua. Đây chỉ là phép tính coverage theo giả định.
- Mẫu không đạt QC vẫn giữ trong quarantine/unlabeled, không cố đưa vào train để đủ mục tiêu dùng hết.
- Giữ nhánh pilot gold làm mốc; nếu teacher tự củng cố lỗi thì dừng weak expansion và sửa annotation.

## 5. Ràng buộc cân bằng và không quên

Tỷ lệ là giả thuyết khởi đầu, không cam kết là tối ưu:

| Run | FashionReviews | ViCloABSA | Son | Skincare |
|---|---:|---:|---:|---:|
| Baseline hiện tại | 33,33% | 33,33% | 33,33% | 0% |
| Pilot B1 | 25% | 25% | 25% | 25% |
| Mở rộng B2 | 16,67% | 16,67% | 16,66% | 50% |

Không sample theo tỷ lệ 800k/89k và không nhầm class weights với cân bằng nguồn. Thêm head không ngăn encoder quên; mask loss cũng không làm gradient skincare ngừng ảnh hưởng encoder chung.

Nếu phần cũ giảm: rollback về checkpoint đạt cổng, giảm skincare/weak loss hoặc LR; có thể thử tạm freeze encoder để chẩn đoán hoặc thêm distillation từ teacher cũ. Đây là phương án sau thất bại có bằng chứng, chưa triển khai đồng thời để tránh quá nhiều biến.

## 6. Chỉ số và cổng chuyển giai đoạn

Trên validation cố định:
- Mỗi nguồn/nhóm: joint macro-F1 4 lớp; aspect detection F1; sentiment F1 trên các ca được đề cập; per-class precision/recall/F1 và support. Báo cả phần not_mentioned để tránh che detection yếu.
- Mỗi đầu cũ: so chênh lệch với B0 trên đúng cùng dữ liệu. Son, FashionReviews và ViCloABSA xem riêng, không chỉ mean fashion.
- Threshold vận hành đề xuất chốt TRƯỚC run: mean macro-F1 theo mỗi nguồn cũ giảm không quá 0,01 tuyệt đối; đầu cũ quan trọng có đủ support giảm không quá 0,02. Đây là ngân sách suy giảm, không bảo đảm thống kê; ít support thì cần xem confusion và lấy thêm gold, không kết luận theo một điểm.
- Skincare phải cải thiện so ứng viên gold pilot trên cùng đầu/dataset; cải thiện rất nhỏ phải kiểm tra bất định/seed trước khi chọn model lớn hơn. Không đặt trước một điểm F1 0,9 để hứa kết quả.
- Dùng bootstrap theo nhóm sản phẩm/cụm hoặc 3 seed cho 1–2 ứng viên cuối nếu ngân sách cho phép; không so khác biệt 0,001 như kết luận chắc chắn.
- Cổng QC nhãn, không leakage, không NaN/OOM, latency/RAM/VRAM phù hợp thiết bị phục vụ.

Public test cũ từng được xem/đánh giá là regression/reference, không gọi là test xác nhận hoàn toàn mới. Chọn model bằng validation; gold test mới mở một lần khi chốt, báo thất bại trung thực nếu không qua. Không tune rồi gọi lại cùng test là độc lập.

## 7. Tích hợp và đầu ra đồ án

- Sau final evaluation, xuất model v2 riêng, metadata taxonomy/data revisions/metrics/known limits; model v1 còn dùng để rollback.
- Review mới phân tích bất đồng bộ; lưu model_version, aspect, sentiment, confidence, thời điểm và trạng thái. Confidence không phải độ tin cậy đã kiểm định nếu chưa calibration.
- Phân tích lại review skincare cũ theo batch có retry, không trộn kết quả v1/v2 trong cùng báo cáo mà thiếu version.
- Frontend/customer/seller: tên khía cạnh dễ hiểu, số review có đề cập và phân bố cảm xúc; thiếu bằng chứng thì ghi chưa đủ dữ liệu.
- Chatbot dùng tổng hợp review như trải nghiệm khách hàng, không diễn giải thành công dụng mỹ phẩm được chứng minh.
- Báo cáo đồ án: dataset audit, guideline, agreement, baseline, learning curve, ablation sampling/gold-vs-weak, forgetting theo head, error analysis, giới hạn và giấy phép.

## 8. Backlog ưu tiên và ước lượng

| Thứ tự | Việc | Đầu ra |
|---|---|---|
| P0 | Chốt manifest/checkpoint và quyền dữ liệu | Baseline + provenance |
| P1 | Lọc nhóm và chống trùng toàn raw | Pool/quarantine + thống kê |
| P2 | Pilot 300–500 review, guideline | Bộ mẫu và agreement |
| P3 | Gán/kiểm tra 5.000 và khóa split | Gold train/val/test |
| P4 | Head migration + sampler + metrics | Pipeline v2 có kiểm thử |
| P5 | Smoke và gold pilot B1/B2 | Báo cáo qua/không qua cổng |
| P6 | Mở rộng nhãn theo lô | Coverage + QC từng lô |
| P7 | Final evaluation + phục vụ | Model card + UI + rollback |

Ước lượng gán nhãn phải đo trên pilot. Ví dụ 5.000 review × 1–2 phút/review = 83–167 giờ cho MỘT lượt gán, chưa tính gán độc lập/phân xử. Hai người chia phần mở rộng có thể giảm lịch nhưng không giảm tổng công. Không hứa toàn bộ 800k được gán tay hoặc hoàn thành trong một sprint.

Nhịp Scrum gợi ý sau khi biết capacity: sprint 1 audit + pilot; sprint 2 gold + pipeline; sprint 3 pilot train + một lô mở rộng + quyết định phạm vi; sprint 4 final eval/tích hợp/báo cáo nếu capacity đáp ứng. Gán 5.000 chưa xong thì điều chỉnh scope/lịch, không bỏ kiểm định để kịp sprint. Mở rộng toàn pool có thể vượt 4 sprint và nên là stretch goal.

## 9. Bước có thể triển khai ngay sau kế hoạch

Thực hiện P1: thống kê nhóm sản phẩm trên 834.251 dòng, lập filtered pool/quarantine có truy vết, chuẩn bị pilot 300 review CHƯA gán nhãn tự động. Không chạy fine-tune hoặc sửa model production trong bước này.
