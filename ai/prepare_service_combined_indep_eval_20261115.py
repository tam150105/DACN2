"""Build and verify the 120-item independent evaluation set for service_combined."""

from __future__ import annotations

import csv
import hashlib
import json
import zipfile
from collections import Counter
from pathlib import Path

from ai.combined_data import CLASSES, EXPANDED_ASPECT_NAMES as ASPECT_NAMES
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_evaluation import PrefixNearIndex
from ai.prepare_skincare_pilot import tokens

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT_DIR = ROOT / "data/processed/bamibert_skincare_50k_v2_audit_20261112"
OUT_DIR = ROOT / "artifacts/service_combined_indep_eval_20261115"
GUIDE_PATH = ROOT / "docs/SERVICE_COMBINED_EVAL_GUIDE_20261115.md"

CLASS_NAMES = {idx: name for idx, name in enumerate(CLASSES)}
SERVICE_IDX = ASPECT_NAMES.index("service_combined")
assert len(ASPECT_NAMES) == 17, f"Expected 17 aspects, got {len(ASPECT_NAMES)}"
assert SERVICE_IDX == 5, f"Expected service_combined at index 5, got {SERVICE_IDX}"

# 120 hand-adjudicated items following docs/SERVICE_COMBINED_EVAL_GUIDE_20261115.md
# Format: (origin, stratum, label_int, guideline_rule, rationale)
CURATED_SPEC: list[tuple[str, str, int, str, str]] = [
    # --- Stratum 1: praise_service (25 items, label=3 positive) ---
    ("fashionreviews_unused:2295", "praise_service", 3, "praise_direct_support", "Khen nhân viên tư vấn rất nhiệt tình, bảng size dễ lựa chọn."),
    ("fashionreviews_unused:4996", "praise_service", 3, "praise_direct_shipping_packaging", "Khen shop giao hàng nhanh và đóng gói bằng hộp rất đẹp."),
    ("fashionreviews_unused:8357", "praise_service", 3, "praise_direct_packaging", "Khen shop đóng gói sản phẩm rất chuyên nghiệp."),
    ("fashionreviews_unused:10750", "praise_service", 3, "praise_direct_support_packaging", "Khen shop phục vụ nhiệt tình và đóng gói hàng hóa rất cẩn thận."),
    ("fashionreviews_unused:11212", "praise_service", 3, "praise_direct_packaging", "Khen shop đóng gói hàng rất đẹp, phù hợp để làm quà tặng."),
    ("fashionreviews_unused:16786", "praise_service", 3, "praise_direct_packaging", "Khen đóng gói kín đáo và lịch sự nên người mua hài lòng."),
    ("fashionreviews_unused:23594", "praise_service", 3, "praise_direct_support", "Khen cực kỳ thích cách phục vụ của shop khi mua đến cái thứ 6."),
    ("fashionreviews_unused:33006", "praise_service", 3, "praise_direct_shipping", "Áo hơi chật do bảng size nhỏ nhưng khen giao hàng rất nhanh chóng."),
    ("fashionreviews_unused:35538", "praise_service", 3, "praise_direct_exchange_support", "Khen shop hỗ trợ đổi size rất nhiệt tình."),
    ("fashionreviews_unused:43435", "praise_service", 3, "praise_direct_shipping", "Khen dịch vụ giao hàng của cửa hàng rất uy tín và đúng giờ."),
    ("fashionreviews_unused:46173", "praise_service", 3, "praise_direct_fulfillment", "Khen shop giao hàng đúng mẫu mã và màu sắc đã đặt từ trước."),
    ("fashionreviews_unused:61374", "praise_service", 3, "praise_direct_shipping", "Khen giao nhanh kèm chất lượng sản phẩm tốt."),
    ("fashionreviews_unused:66603", "praise_service", 3, "praise_direct_shipping", "Khen giao hàng nhanh."),
    ("fashionreviews_unused:70742", "praise_service", 3, "praise_direct_shipping", "Khen giao hàng nhanh."),
    ("fashionreviews_unused:76622", "praise_service", 3, "praise_direct_support", "Khen shop nhiệt tình trả lời mọi thắc mắc, rất dễ thương, chấm 10 điểm cho shop."),
    ("fashionreviews_unused:78689", "praise_service", 3, "praise_direct_packaging", "Khen đóng gói rất cẩn thận."),
    ("shopee_unseen_item:23456978556:row_2760", "praise_service", 3, "praise_direct_fulfillment_shipping", "Khen giao đúng sản phẩm, đóng gói cẩn thận, giao hàng nhanh và cảm ơn shop."),
    ("shopee_unseen_item:18852122597:row_4046", "praise_service", 3, "praise_direct_fulfillment_shipper", "Khen giao đúng mẫu, cảm ơn shop và khen shipper thân thiện."),
    ("shopee_unseen_item:18852122597:row_5753", "praise_service", 3, "praise_direct_fulfillment_shipping", "Khen đóng gói cẩn thận, giao hàng nhanh, đúng thời gian, đúng mẫu."),
    ("shopee_unseen_item:18852122597:row_5784", "praise_service", 3, "praise_direct_fulfillment_shipping", "Khen giao đủ sản phẩm, đủ quà tặng, đóng gói cẩn thận, giao hàng nhanh."),
    ("shopee_unseen_item:29973129377:row_230", "praise_service", 3, "praise_direct_shipping_packaging", "Khen giao hàng nhanh chóng, đóng gói gọn gàng, shipper thân thiện."),
    ("shopee_unseen_item:29973129377:row_342", "praise_service", 3, "praise_direct_shipping_packaging", "Khen shop đóng gói cẩn thận, giao hàng nhanh."),
    ("shopee_unseen_item:29973129377:row_470", "praise_service", 3, "praise_direct_shipping_support", "Khen sản phẩm giao nhanh, gói hàng cẩn thận, shop tư vấn nhiệt tình."),
    ("shopee_unseen_item:26112807459:row_682", "praise_service", 3, "praise_direct_all_service", "Khen shop uy tín, giao nhanh, đóng gói cẩn thận, nhân viên tư vấn nhiệt tình, phản hồi nhanh."),
    ("shopee_unseen_item:8056493042:row_7170", "praise_service", 3, "praise_direct_all_service", "Khen đóng gói cẩn thận, giao hàng nhanh chóng và hỗ trợ khách hàng rất nhiệt tình."),

    # --- Stratum 2: complaint_service (25 items, label=1 negative) ---
    ("fashionreviews_unused:7308", "complaint_service", 1, "complaint_exchange_policy", "Muốn đổi sang size lớn hơn nhưng bị báo quá hạn đổi trả gây thất vọng."),
    ("fashionreviews_unused:12422", "complaint_service", 1, "complaint_wrong_item_return_hassle", "Shop giao nhầm mẫu mã/kích cỡ và quy trình đổi trả sản phẩm quá rắc rối."),
    ("fashionreviews_unused:40206", "complaint_service", 1, "complaint_wrong_size_delivered", "Đặt size 32 nhưng shop giao nhầm size 30 gây mất thời gian của khách."),
    ("fashionreviews_unused:62770", "complaint_service", 1, "complaint_return_label_hassle", "Gặp rắc rối với nhãn trả hàng khi cố gắng trả lại sản phẩm."),
    ("fashionreviews_unused:80406", "complaint_service", 1, "complaint_wrong_color_delivered", "Shop giao nhầm màu khiến khách mất công đổi trả."),
    ("shopee_unseen_item:8056493042:row_6082", "complaint_service", 1, "complaint_slow_shipping_bad_packaging", "Chê trực tiếp giao hàng lâu và đóng gói quá sơ sài."),
    ("shopee_unseen_item:25779169863:row_10973", "complaint_service", 1, "complaint_rude_shipper", "Phản ánh shipper thái độ khó nghe với khách khi muốn kiểm hàng."),
    ("shopee_unseen_item:22821394608:row_22426", "complaint_service", 1, "complaint_bad_packaging_damage", "Đóng gói quá sơ sài làm gãy nắp đổ ra ngoài, nhiều khách phản ánh nhưng shop chưa cải thiện."),
    ("shopee_unseen_item:22821394608:row_22521", "complaint_service", 1, "complaint_bad_packaging_damage", "Shop mall đóng gói quá sơ sài, băng dính bong làm hàng rơi ra ngoài, hộp móp méo."),
    ("shopee_unseen_item:6759366865:row_27195", "complaint_service", 1, "complaint_rude_shipper", "Đánh giá 1 sao vì thái độ giao hàng của shipper."),
    ("shopee_unseen_item:21979888742:row_30346", "complaint_service", 1, "complaint_bad_packaging_damage", "Đóng gói quá sơ sài, vận chuyển tới tay hộp nát bét lòi cả sản phẩm bên trong."),
    ("shopee_unseen_item:10804975247:row_33706", "complaint_service", 1, "complaint_bad_packaging_damage", "Shop đóng gói cẩu thả, không bọc chống sốc làm hộp méo mó, rách."),
    ("shopee_unseen_item:3854824846:row_37363", "complaint_service", 1, "complaint_order_cancelled_by_shop", "Ngâm hàng hơn 2 tháng rồi tự ý hủy đơn không giao cho bên vận chuyển."),
    ("shopee_unseen_item:3854824846:row_37513", "complaint_service", 1, "complaint_rude_shipper", "Trừ sao vì thái độ shipper giao hàng quá khó khăn, nói như chửi khách."),
    ("shopee_unseen_item:3854824846:row_37570", "complaint_service", 1, "complaint_slow_rude_missing_gift", "Giao hàng chậm, shipper thái độ khó chịu, ghi tặng túi mà không có."),
    ("shopee_unseen_item:3854824846:row_38089", "complaint_service", 1, "complaint_rude_shipper_dominant", "Giao nhanh nhưng nhấn mạnh sự bức xúc vì ghét thái độ shipper."),
    ("shopee_unseen_item:41952191926:row_47078", "complaint_service", 1, "complaint_bad_packaging_damage", "Shop mall đóng gói cẩu thả, không bọc chống sốc, hộp bị rách một bên."),
    ("shopee_unseen_item:6668188365:row_73444", "complaint_service", 1, "complaint_rude_shipper_dominant", "Đóng gói chắc và giao khá nhanh nhưng shipper thái độ không tốt, nạt khách trong điện thoại."),
    ("shopee_unseen_item:1566957408:row_88552", "complaint_service", 1, "complaint_shipper_false_report", "Không hài lòng về vận chuyển vì shipper 3 lần khai gian là khách muốn hủy đơn mà không gọi."),
    ("shopee_unseen_item:1566947800:row_91806", "complaint_service", 1, "complaint_wrong_item_bad_support", "Shop giao mẫu cũ, đóng gói cẩu thả, trả lời thắc mắc khách hàng không hợp lý gây thất vọng."),
    ("shopee_unseen_item:4317253529:row_95642", "complaint_service", 1, "complaint_rude_shipper_dominant", "Đóng gói cẩn thận nhưng kết luận thái độ giao hàng của nhân viên không chấp nhận được."),
    ("shopee_unseen_item:4819028193:row_102458", "complaint_service", 1, "complaint_unresponsive_support_damage", "Thất vọng với đội ngũ CSKH không rep tin nhắn, đóng gói sơ sài làm vỡ nắp khi vận chuyển."),
    ("shopee_unseen_item:4819028193:row_102618", "complaint_service", 1, "complaint_bad_packaging_bad_support", "Đóng gói quá sơ sài làm đổ ướt hộp, chăm sóc khách hàng thiếu chuyên nghiệp."),
    ("shopee_unseen_item:4819028193:row_102961", "complaint_service", 1, "complaint_bad_packaging_lost_gift", "Khâu đóng gói quá sơ sài, hộp bị hở keo một bên làm rớt mất 2 sản phẩm tặng kèm."),
    ("shopee_unseen_item:4819028193:row_103706", "complaint_service", 1, "complaint_rude_shipper", "Sản phẩm tốt nhưng shipper thái độ đáng ghét, nghĩ lại vẫn thấy bực nên trừ sao."),

    # --- Stratum 3: recovery_resolution (25 items: 9 positive=3, 7 neutral=2, 9 negative=1) ---
    ("shopee_unseen_item:23456978556:row_2739", "recovery_resolution", 3, "recovery_resolved_satisfied", "Shop giao thiếu hàng nhưng đã phản hồi và bổ sung đủ, hỗ trợ ok, khách cảm ơn."),
    ("shopee_unseen_item:3812186778:row_101358", "recovery_resolution", 3, "recovery_resolved_satisfied", "Quà tặng giao nhầm nhưng bộ phận CSKH đã gửi bù, đóng gói chắc chắn, giao khá nhanh."),
    ("shopee_unseen_item:1335573348:row_146591", "recovery_resolution", 3, "recovery_resolved_satisfied", "Shop giải quyết nhanh khi khách phản hồi về việc thiếu hàng."),
    ("shopee_unseen_item:9248045316:row_337727", "recovery_resolution", 3, "recovery_resolved_satisfied", "Shop giao thiếu 10m nhưng đã phản hồi và giao bù, khách cảm ơn shop."),
    ("shopee_unseen_item:25333233851:row_420185", "recovery_resolution", 3, "recovery_resolved_satisfied", "Đơn dịp sale có sự cố nhưng shop liên lạc giải quyết nhanh gọn lẹ, khách rất thích CSKH."),
    ("shopee_unseen_item:28028130966:row_724043", "recovery_resolution", 3, "recovery_resolved_satisfied", "Bị giao nhầm nhưng được shop hỗ trợ nhiệt tình."),
    ("shopee_unseen_item:2357216222:row_694045", "recovery_resolution", 3, "recovery_resolved_satisfied", "Giao thiếu quà, nhắn hỏi thì shop xin lỗi và gửi bù ngay, khách khen uy tín dễ thương 5 sao."),
    ("shopee_unseen_item:18852122597:row_3409", "recovery_resolution", 3, "recovery_resolved_satisfied", "Giao hàng nhanh, đóng gói kỹ, xử lý hàng lỗi đền bù rất nhiệt tình."),
    ("shopee_unseen_item:8356106681:row_10675", "recovery_resolution", 3, "recovery_resolved_satisfied", "Giao nhầm 2 combo giống nhau nhưng nhân viên nói chuyện dễ thương và tận tình đổi ngay, 10 điểm."),
    ("shopee_unseen_item:21979888742:row_33219", "recovery_resolution", 2, "recovery_mixed_neutral", "Chuẩn bị hàng lâu và giao thiếu hàng nhưng đã hoàn tiền nhanh chóng -> cân bằng trung tính."),
    ("shopee_unseen_item:2277911962:row_761101", "recovery_resolution", 2, "recovery_tentative_neutral", "Shop giao thiếu hàng nhưng đã giải quyết và giao bù nên khách tạm đánh giá 4 sao."),
    ("shopee_unseen_item:2536146518:row_831157", "recovery_resolution", 2, "recovery_pending_promise_neutral", "Shop nhiệt tình nhưng giao thiếu quà tặng, mới ở bước hứa sẽ giao bù."),
    ("shopee_unseen_item:1566947800:row_94136", "recovery_resolution", 2, "recovery_refunded_epidemic_neutral", "Chưa nhận được hàng do dịch nhưng đã được hoàn tiền khi đơn không thành công, hết dịch sẽ đặt lại."),
    ("shopee_unseen_item:24216112146:row_755145", "recovery_resolution", 2, "recovery_concession_accept_wrong_item", "Shop giao sai hàng nhưng khách chấp nhận dùng tạm và nhắc nhẹ shop chú ý hơn."),
    ("shopee_unseen_item:531577271:row_758255", "recovery_resolution", 2, "recovery_concession_accept_wrong_item", "Giao sai hàng hơi khó chịu nhưng khách nói rõ 'thôi không sao, mong shop rút kinh nghiệm'."),
    ("shopee_unseen_item:864259092:row_537533", "recovery_resolution", 2, "recovery_mixed_neutral", "Shop giao nhầm hàng, khen xử lý tạm ok nhưng ngại rắc rối nên trung tính."),
    ("shopee_unseen_item:1335573348:row_143106", "recovery_resolution", 1, "recovery_failed_no_resend", "Giao sai mẫu và thiếu quà tặng, ngoài xin lỗi ra không giao bù khiến khách bức xúc không mua lại."),
    ("shopee_unseen_item:1335573348:row_143649", "recovery_resolution", 1, "recovery_failed_no_policy", "Giao thiếu hàng tặng kèm nhưng không có chính sách giao bù sản phẩm thiếu."),
    ("shopee_unseen_item:8356106681:row_7780", "recovery_resolution", 1, "recovery_failed_slow_hassle", "Hết sản phẩm không báo mà giao sai, hỗ trợ trả hàng rắc rối và trả lời tin nhắn chậm."),
    ("shopee_unseen_item:3854824846:row_37172", "recovery_resolution", 1, "recovery_failed_repeat_error", "Đơn trước hỏng không tới, đặt lại thì giao sai hàng, đổi trả rắc rối nên trải nghiệm cực kỳ tệ."),
    ("shopee_unseen_item:2403837026:row_378539", "recovery_resolution", 1, "recovery_failed_blaming_customer", "Giao thiếu hàng nhưng xử lý quanh co bắt bẻ quy tắc, CSKH và dịch vụ sau bán quá tệ."),
    ("shopee_unseen_item:5386949803:row_442149", "recovery_resolution", 1, "recovery_failed_blaming_customer", "Trả lời chậm, khi hỏi việc giao thiếu hàng thì đổ lỗi cho khách, mãi mới xin lỗi gây bực mình."),
    ("shopee_unseen_item:2041024269:row_558274", "recovery_resolution", 1, "recovery_failed_unreasonable_return", "Giao sai hàng không xin lỗi, bắt hoàn full đơn chứ không hỗ trợ đổi hàng sai, cách xử lý tệ."),
    ("shopee_unseen_item:6067666440:row_617580", "recovery_resolution", 1, "recovery_failed_apology_only", "Giao thiếu hàng tặng kèm nhưng chỉ nhận được lời xin lỗi suông, khách tuyên bố không đặt lại."),
    ("shopee_unseen_item:8587034871:row_651196", "recovery_resolution", 1, "recovery_failed_slow_refund", "Đóng gói sơ sài, giao thiếu hàng, dù đã hoàn tiền nhưng giải quyết vấn đề lâu."),

    # --- Stratum 4: mixed_concession (25 items, label=2 neutral) ---
    ("shopee_unseen_item:18852122597:row_5828", "mixed_concession", 2, "concession_minor_shipping_issue", "Đóng gói cẩn thận, đủ hàng, giao hàng có chút trục trặc nhưng khách nói 'không sao'."),
    ("shopee_unseen_item:8356106681:row_8822", "mixed_concession", 2, "concession_storm_delay", "Nhận hàng hơi lâu do bão, đóng gói hơi sơ sài mức nhẹ."),
    ("shopee_unseen_item:8356106681:row_10434", "mixed_concession", 2, "mixed_epidemic_delay_good_packaging", "Do dịch bệnh nên giao hàng hơi lâu nhưng khen shop gói hàng kỹ."),
    ("shopee_unseen_item:8356106681:row_10457", "mixed_concession", 2, "concession_epidemic_delay_dented_box", "Hộp hơi nhàu do vận chuyển và chờ hơi lâu do dịch, giọng điệu ghi nhận trung tính."),
    ("shopee_unseen_item:8356106681:row_10478", "mixed_concession", 2, "concession_epidemic_delay_accepted", "Do dịch nên vận chuyển hơi lâu, kiện hàng biến dạng nhưng không ảnh hưởng bên trong nên tạm chấp nhận."),
    ("shopee_unseen_item:8356106681:row_10486", "mixed_concession", 2, "concession_epidemic_delay_excused", "Giao hàng quá lâu (1 tháng) nhưng khách nói rõ vì dịch nên có thể thông cảm được."),
    ("shopee_unseen_item:8356106681:row_10494", "mixed_concession", 2, "concession_epidemic_delay_excused", "Giao hàng hơi chậm nhưng tình hình dịch thế này nhận được cũng mừng rồi."),
    ("shopee_unseen_item:8356106681:row_10503", "mixed_concession", 2, "mixed_slow_shipping_good_packaging", "Giao hàng hơi chậm nhưng 'hong sao', bù lại đóng gói kỹ."),
    ("shopee_unseen_item:6065001847:row_15401", "mixed_concession", 2, "concession_epidemic_delay_mild_packaging", "Giao hàng khá lâu nhưng thông cảm vì dịch bệnh không sao cả, gói hàng hơi mỏng nhưng may không bị sao."),
    ("shopee_unseen_item:6759366865:row_27360", "mixed_concession", 2, "mixed_missing_gift_good_packaging", "Không có quà tặng kèm và giao lâu do dịch, bù lại đóng gói ổn."),
    ("shopee_unseen_item:6759366865:row_29254", "mixed_concession", 2, "mixed_good_packaging_epidemic_delay", "Shop gói bọc hàng khá kỹ, cẩn thận, nhưng do dịch nên ship hơi lâu."),
    ("shopee_unseen_item:6759366865:row_29371", "mixed_concession", 2, "mixed_good_packaging_epidemic_delay", "Hàng đóng gói chắc chắn, giao hàng hơi lâu chút do dịch."),
    ("shopee_unseen_item:6759366865:row_29549", "mixed_concession", 2, "mixed_dented_box_careful_wrap", "Nhận hàng lâu do dịch bệnh, thùng giấy móp méo nhưng shop bọc cẩn thận nên không sao."),
    ("shopee_unseen_item:6759366865:row_29629", "mixed_concession", 2, "concession_epidemic_delay_good_packaging", "Dịch nên giao hàng hơi lâu thông cảm cho shop, đóng gói rất cẩn thận."),
    ("shopee_unseen_item:6759366865:row_29740", "mixed_concession", 2, "mixed_epidemic_delay_good_packaging", "Hàng giao hơi lâu nhưng do dịch bệnh, shop đóng gói hàng cũng khá kỹ."),
    ("shopee_unseen_item:6759366865:row_30190", "mixed_concession", 2, "concession_sale_delay_excused", "Giao hơi lâu xíu nhưng thông cảm vì đợt sale."),
    ("shopee_unseen_item:6759366865:row_30197", "mixed_concession", 2, "concession_epidemic_delay_good_packaging", "Đóng gói rất cẩn thận, vì dịch bệnh nên giao hàng hơi chậm nhưng chấp nhận được."),
    ("shopee_unseen_item:21979888742:row_30652", "mixed_concession", 2, "concession_holiday_delay_excused", "Lần này giao hơi lâu nhưng không sao chắc vào dịp lễ."),
    ("shopee_unseen_item:3854824846:row_38146", "mixed_concession", 2, "concession_mild_packaging_4star", "Hàng giao hơi lâu tí nhưng không sao, đóng gói không có chống sốc nên chấm 4 sao nhẹ nhàng."),
    ("shopee_unseen_item:23561673463:row_54900", "mixed_concession", 2, "concession_storm_delay_excused", "Chắc do bão lũ nên ship hơi chậm xíu nhưng 'khum saooo'."),
    ("shopee_unseen_item:6592049320:row_88481", "mixed_concession", 2, "concession_epidemic_delay_impatient", "1 tháng rưỡi mới nhận được hàng, dịch nên thông cảm nhưng hơi sốt ruột."),
    ("shopee_unseen_item:1566957408:row_90125", "mixed_concession", 2, "mixed_good_packaging_epidemic_delay", "Sản phẩm đóng gói cẩn thận, chắc do dịch nên giao hàng hơi chậm."),
    ("shopee_unseen_item:4317253529:row_97646", "mixed_concession", 2, "concession_epidemic_delay_good_packaging", "Đóng gói rất cẩn thận, giao hàng lâu nhưng chắc do dịch nên thông cảm."),
    ("shopee_unseen_item:3812186778:row_98904", "mixed_concession", 2, "mixed_good_packaging_slow_shipping", "Đóng gói cẩn thận nhưng giao hàng quá lâu hơn 1 tuần -> hai vế dịch vụ trái chiều cân bằng."),
    ("shopee_unseen_item:3812186778:row_101372", "mixed_concession", 2, "concession_sale_delay_good_packaging", "Đóng gói chắc chắn, hàng giao hơi lâu nhưng có thể thông cảm vì mua vào dịp sale."),

    # --- Stratum 5: not_mentioned_control (20 items, label=0 not_mentioned) ---
    ("fashionreviews_unused:798", "not_mentioned_control", 0, "control_product_only_pos", "Chỉ khen kiểu dáng váy, độ thoải mái và kích cỡ S, không nhắc tới dịch vụ."),
    ("fashionreviews_unused:2378", "not_mentioned_control", 0, "control_product_only_pos", "Chỉ nhận xét chất vải, giá tiền và ý định mua lại, không đề cập giao hàng/đóng gói/tư vấn."),
    ("fashionreviews_unused:4917", "not_mentioned_control", 0, "control_product_only_neg", "Chê chất lượng giày nhăn và khâu lệch, không đề cập dịch vụ hay vận chuyển."),
    ("fashionreviews_unused:6030", "not_mentioned_control", 0, "control_product_only_mixed", "Nhận xét chi tiết về số đo size XS/S và chất vải, không nhắc tới dịch vụ."),
    ("fashionreviews_unused:9177", "not_mentioned_control", 0, "control_product_only_neg", "Nhận xét móc khóa quá to và nặng, chất liệu không tệ, không nhắc dịch vụ."),
    ("fashionreviews_unused:12168", "not_mentioned_control", 0, "control_product_only_pos", "Khen màu sắc, lớp lót và độ vừa vặn của váy size 6, không nhắc dịch vụ."),
    ("fashionreviews_unused:17167", "not_mentioned_control", 0, "control_product_only_neg", "Chê gọng kính và viên ngọc trai dễ rơi sau vài lần mua, không nhắc dịch vụ."),
    ("fashionreviews_unused:22109", "not_mentioned_control", 0, "control_product_only_pos", "Khen tính đa năng của trang phục khi phối đồ và sửa gấu quần, không nhắc dịch vụ."),
    ("fashionreviews_unused:23089", "not_mentioned_control", 0, "control_product_only_neg", "Chê chất lượng dây đồng hồ cứng và mỏng dễ tuột, không nhắc dịch vụ."),
    ("fashionreviews_unused:28941", "not_mentioned_control", 0, "control_product_only_pos", "Khen quần đẹp, vải dày dặn, mặc ấm và dễ phối đồ, không nhắc dịch vụ."),
    ("fashionreviews_unused:30882", "not_mentioned_control", 0, "control_product_only_neg", "Nhận xét form áo quá rộng so với size S/M thường mặc, không nhắc dịch vụ."),
    ("fashionreviews_unused:37689", "not_mentioned_control", 0, "control_product_only_pos", "Khen chất liệu mềm mại, lấp lánh và phom dáng thon gọn của áo thun, không nhắc dịch vụ."),
    ("fashionreviews_unused:40452", "not_mentioned_control", 0, "control_product_only_neg", "Chê vòng cổ ọp ẹp không hợp người lớn, không nhắc dịch vụ."),
    ("fashionreviews_unused:43475", "not_mentioned_control", 0, "control_product_only_neg", "Chê phần nhựa giữ khuy tai bị lỏng sau hai lần đeo, không nhắc dịch vụ."),
    ("fashionreviews_unused:55620", "not_mentioned_control", 0, "control_product_only_pos", "Khen vải mềm mịn, mát và mặc thoải mái, không nhắc dịch vụ."),
    ("fashionreviews_unused:58051", "not_mentioned_control", 0, "control_product_only_neg", "Chê form dáng quần áo trẻ em quá bé so với độ tuổi, không nhắc dịch vụ."),
    ("fashionreviews_unused:63824", "not_mentioned_control", 0, "control_product_only_pos", "Khen chất lượng vải và đường may chắc chắn, không nhắc dịch vụ."),
    ("fashionreviews_unused:64785", "not_mentioned_control", 0, "control_product_only_neg", "Chê form cực kỳ nhỏ hơn 2 size so với bình thường, không nhắc dịch vụ."),
    ("fashionreviews_unused:71278", "not_mentioned_control", 0, "control_product_only_pos", "Khen áo đẹp, chất vải mát, đáng mua, không nhắc dịch vụ."),
    ("fashionreviews_unused:84271", "not_mentioned_control", 0, "control_product_only_neg", "Chê đường may ở vai váy bị rách chỉ sau 2 lần mặc, không nhắc dịch vụ."),
]


def sha256_file(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def load_candidate_lookup() -> dict[str, dict]:
    lookup: dict[str, dict] = {}
    needed_origins = {origin for origin, _, _, _, _ in CURATED_SPEC}

    buckets_path = ROOT / "scratch/service_buckets_raw.json"
    if buckets_path.is_file():
        buckets = json.loads(buckets_path.read_text(encoding="utf-8"))
        for items in buckets.values():
            for item in items:
                lookup[item["origin"]] = item

    missing_fr = {
        int(o.split(":")[1]): o
        for o in needed_origins
        if o.startswith("fashionreviews_unused:") and o not in lookup
    }
    if missing_fr:
        fr_csv = ROOT / "data/raw/fashionreviews/54f371b59744_FashionReviews.csv"
        with fr_csv.open(encoding="utf-8-sig", newline="") as f:
            for idx, row in enumerate(csv.DictReader(f), 2):
                if idx in missing_fr:
                    txt = row.get("Nội dung review", "").strip()
                    origin = missing_fr[idx]
                    lookup[origin] = {"origin": origin, "text": txt, "text_hash": fingerprint(txt)}

    missing_shopee = {
        int(o.split(":row_")[1]): o
        for o in needed_origins
        if o.startswith("shopee_unseen_item:") and o not in lookup
    }
    if missing_shopee:
        csv_p = ROOT / "data/raw/vietnamese-skincare-reviews/raw_source/reviews_final_cleaned.csv"
        with csv_p.open(encoding="utf-8", newline="") as f:
            for idx, row in enumerate(csv.DictReader(f), 2):
                if idx in missing_shopee:
                    txt = row["comment"].strip()
                    origin = missing_shopee[idx]
                    lookup[origin] = {"origin": origin, "text": txt, "text_hash": fingerprint(txt)}

    return lookup


def verify_no_leakage(records: list[dict]) -> dict:
    existing_hashes: set[str] = set()
    existing_records: list[dict] = []
    split_counts: dict[str, int] = {}

    for split in ("train", "validation", "test"):
        count = 0
        with (SNAPSHOT_DIR / f"{split}.jsonl").open(encoding="utf-8") as stream:
            for line in stream:
                if not line.strip():
                    continue
                row = json.loads(line)
                existing_hashes.add(row["text_hash"])
                existing_hashes.add(fingerprint(row["text"]))
                existing_records.append({"content": row["text"]})
                count += 1
        split_counts[split] = count

    near_index = PrefixNearIndex(existing_records)
    internal_seen: set[str] = set()
    internal_tokens: list[tuple[str, set[str]]] = []

    for rec in records:
        h = rec["text_hash"]
        assert h == fingerprint(rec["text"]), f"Hash mismatch on {rec['id']}"
        assert h not in existing_hashes, f"Exact hash leak detected for {rec['id']} ({rec['origin']})"
        toks = tokens(rec["text"])
        near_hit = near_index.find(toks)
        assert not near_hit, f"Near-duplicate leak detected for {rec['id']}: {near_hit}"
        assert h not in internal_seen, f"Duplicate item inside eval set: {rec['id']}"
        tset = set(toks)
        for prev_id, prev_tset in internal_tokens:
            union = len(tset | prev_tset)
            jacc = len(tset & prev_tset) / union if union else 0.0
            assert jacc < 0.85, f"Near-duplicate inside eval set ({jacc:.3f}): {rec['id']} vs {prev_id}"
        internal_seen.add(h)
        internal_tokens.append((rec["id"], tset))

    return {
        "checked_against_snapshot": SNAPSHOT_DIR.name,
        "existing_split_rows": split_counts,
        "total_existing_rows_checked": sum(split_counts.values()),
        "exact_hash_overlaps": 0,
        "near_duplicate_overlaps_jaccard_0_90": 0,
        "internal_duplicates": 0,
    }


def main() -> None:
    assert len(CURATED_SPEC) == 120, f"Expected 120 curated items, got {len(CURATED_SPEC)}"
    lookup = load_candidate_lookup()
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    records: list[dict] = []
    blind_rows: list[dict] = []
    stratum_counts: Counter = Counter()
    class_counts: Counter = Counter()
    stratum_class_counts: dict[str, Counter] = {}

    for idx, (origin, stratum, label_int, rule, rationale) in enumerate(CURATED_SPEC, 1):
        assert origin in lookup, f"Origin not found in candidate pool: {origin}"
        raw = lookup[origin]
        text = raw["text"].strip()
        text_hash = fingerprint(text)
        assert label_int in (0, 1, 2, 3), f"Invalid label {label_int}"
        labels = [-100] * len(ASPECT_NAMES)
        labels[SERVICE_IDX] = label_int

        item_id = f"svc_indep_20261115_{idx:04d}"
        record = {
            "id": item_id,
            "origin": origin,
            "stratum": stratum,
            "industry": "fashion",
            "source": "service_combined_indep_eval_20261115",
            "split": "independent_eval",
            "text": text,
            "text_hash": text_hash,
            "labels": labels,
            "service_label": label_int,
            "service_label_name": CLASS_NAMES[label_int],
            "guideline_rule": rule,
            "rationale": rationale,
            "guideline_version": "SERVICE_COMBINED_EVAL_GUIDE_20261115",
            "reviewer_type": "assistant_adjudicated",
            "human_confirmed": False,
        }
        records.append(record)
        blind_rows.append(
            {
                "id": item_id,
                "text": text,
                "human_label_id_0_1_2_3": "",
                "human_notes": "",
            }
        )
        stratum_counts[stratum] += 1
        class_counts[CLASS_NAMES[label_int]] += 1
        stratum_class_counts.setdefault(stratum, Counter())[CLASS_NAMES[label_int]] += 1

    leakage_report = verify_no_leakage(records)

    jsonl_path = OUT_DIR / "service_combined_indep_eval_120.jsonl"
    with jsonl_path.open("w", encoding="utf-8", newline="\n") as stream:
        for rec in records:
            stream.write(json.dumps(rec, ensure_ascii=False) + "\n")

    csv_path = OUT_DIR / "blind_review_sheet.csv"
    with csv_path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(blind_rows[0].keys()))
        writer.writeheader()
        writer.writerows(blind_rows)

    manifest = {
        "dataset_name": "service_combined_indep_eval_20261115",
        "created_at": "2026-11-15",
        "purpose": (
            "Independent evaluation set for vicloabsa:service_combined to compare "
            "baseline (low_lr3e6_e3_retry2_v4 epoch 2) vs 50k candidate "
            "(skincare50k_v2_single_lr3e6_e2_seed42_20261112 epoch 2) on unseen reviews."
        ),
        "guideline_doc": "docs/SERVICE_COMBINED_EVAL_GUIDE_20261115.md",
        "guideline_sha256": sha256_file(GUIDE_PATH),
        "aspect_evaluated": "service_combined",
        "aspect_index": SERVICE_IDX,
        "aspects": list(ASPECT_NAMES),
        "classes": dict(CLASS_NAMES),
        "total_rows": len(records),
        "stratum_counts": dict(stratum_counts),
        "class_counts": dict(class_counts),
        "stratum_class_breakdown": {k: dict(v) for k, v in stratum_class_counts.items()},
        "leakage_verification": leakage_report,
        "files": {
            "eval_jsonl": {
                "name": jsonl_path.name,
                "rows": len(records),
                "sha256": sha256_file(jsonl_path),
            },
            "blind_review_csv": {
                "name": csv_path.name,
                "rows": len(blind_rows),
                "sha256": sha256_file(csv_path),
            },
        },
        "evaluation_limitation": (
            "Adjudicated line-by-line under SERVICE_COMBINED_EVAL_GUIDE_20261115; "
            "Assistant-proposed labels are not independent human gold; "
            "the blind review sheet must be completed before the decision score."
        ),
    }

    manifest_path = OUT_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    zip_path = OUT_DIR / "service_combined_indep_eval_20261115.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(jsonl_path, f"service_combined_indep_eval_20261115/{jsonl_path.name}")
        zf.write(csv_path, f"service_combined_indep_eval_20261115/{csv_path.name}")
        zf.write(manifest_path, f"service_combined_indep_eval_20261115/{manifest_path.name}")
        zf.write(GUIDE_PATH, f"service_combined_indep_eval_20261115/{GUIDE_PATH.name}")

    package_manifest = {
        "eval_archive": {
            "name": zip_path.name,
            "sha256": sha256_file(zip_path),
            "bytes": zip_path.stat().st_size,
        },
        "eval_manifest_sha256": sha256_file(manifest_path),
        "eval_jsonl_sha256": sha256_file(jsonl_path),
        "total_rows": len(records),
        "stratum_counts": dict(stratum_counts),
        "class_counts": dict(class_counts),
    }
    (OUT_DIR / "package_manifest.json").write_text(
        json.dumps(package_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(package_manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
