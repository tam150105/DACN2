# Kiểm tra model ABSA bên ngoài — 01/11/2026

Mục tiêu: thay cấu hình Qwen3-8B gán nhãn không đạt yêu cầu bằng checkpoint đã train, nếu phù hợp. Phạm vi thay là bộ hỗ trợ đề xuất nhãn, không phải model BamiBERT trên web.

## Kết quả

| Ứng viên | Phạm vi đã train được công bố | Quyết định |
|---|---|---|
| DucAnh204/vietnamese-phobert-sentiment-absa | Có file best_phobert_absa_3class_balanced.pt cùng tác giả dataset skincare; dữ liệu ABSA có product_quality, service, delivery | Tải để kiểm tra metadata. Chưa chấp nhận làm teacher. Thiếu code inference/config/label map ABSA trong danh sách file. |
| Tamir39/causasent-phobert-ate | Tiếng Việt: delivery, packaging, product_quality, price, customer_service, usability, appearance; chỉ positive/negative | Có best.pt nhưng thiếu neutral và bốn đầu chuyên sâu; không thay toàn bộ pipeline. |
| PhoBERT-base-v2, bài PACLIC 2025 beauty social listening | Son môi: colour, texture, smell, price, packing, staying power, shipping, others | Sát ngành; chưa tìm thấy link checkpoint trong bài. Texture son không mặc định bằng texture skincare. |
| MiruYandex/phobert-absa-vietnamese | 10 khía cạnh điện thoại | Không chọn cho skincare. |
| JarBenjaporn/phayathaibert-skincare-absa | 10 khía cạnh mỹ phẩm tiếng Thái | Model card nói không host trọng số. Không dùng trực tiếp cho review Việt. |

Chưa tìm thấy checkpoint công khai đã xác minh đủ tám khía cạnh skincare của dự án trong lượt tìm này. Không suy rằng mọi model mang tên ABSA đều nhận khía cạnh bất kỳ.

## Hạn chế của ứng viên cùng nguồn

Tài liệu nội bộ docs/SKINCARE_LABEL_FINDINGS.md đã xác định mapping dữ liệu vận hành 0=positive,1=negative,2=neutral qua đối chiếu điểm nguồn; đây không phải label map chính thức của checkpoint. Dữ liệu không có not_mentioned riêng và có nhãn gán cho khía cạnh không được đề cập. Vì vậy không dùng checkpoint này tự chốt nhãn dự án ngay cả khi chạy được.

Không đồng nhất product_quality với hiệu quả, kết cấu, phù hợp da hoặc phản ứng da. Chỉ kiểm thử sau khi xác định kiến trúc, cách đưa khía cạnh vào input và thứ tự nhãn. Điểm thử phải đo trên mẫu phù hợp đã rà, không dùng điểm dataset khác làm bằng chứng tốt hơn R15.

## Nguồn

- https://huggingface.co/DucAnh204/vietnamese-phobert-sentiment-absa
- https://huggingface.co/datasets/DucAnh204/vietnamese-skincare-reviews
- https://huggingface.co/Tamir39/causasent-phobert-ate
- https://aclanthology.org/2025.paclic-1.76/
- https://github.com/linh222/Aspect-based-Sentiment-Analysis-for-Vietnamese-Reviews-about-Beauty-Product-on-E-commerce-Websites
- https://huggingface.co/JarBenjaporn/phayathaibert-skincare-absa
- https://huggingface.co/MiruYandex/phobert-absa-vietnamese

Không train, không đọc test, không sửa nhãn canonical, không thay model web.
