"""Evidence-bearing proposals for all expansion reviews; never manufacture gold.

No heldout labels, star ratings or model-score threshold fitting are used. This is
an automatic rule revision, not 15,000 independent semantic/human reviews.
"""
import argparse
import hashlib
import json
import random
import re
import unicodedata
from collections import Counter
from pathlib import Path

from ai.skincare_teacher_draft import ASPECTS, CLASSES

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT/'data/processed/skincare_20000_candidates_20261025/weak_drafts_15000.jsonl'
OUT = ROOT/'data/processed/skincare_15000_rule_revision_v3_20261025'

# Patterns operate on accented Vietnamese, avoiding hộp/hợp, rất/rát,
# đánh giá/giá, thâm/thấm homographs introduced by accent stripping.
RULES = {
 'skincare_texture': {
  'positive': [r'(?:thấm|thẩm thấu|thấm thấu)(?: vào da)? (?:khá |rất |siêu )?nhanh', r'dễ (?:tán|thoa)', r'không (?:hề |bị |gây |có )*(?:bết(?: dính| rít)?|nhờn(?: rít)?|bí da|bí tắc|vón(?: cục)?|nặng mặt|dính)', r'(?:chất kem|kết cấu|kem|gel) (?:rất |khá |siêu )?(?:mịn|mỏng nhẹ|mát|mướt)', r'(?:mỏng nhẹ|nhẹ tênh|ráo nhanh|khô ráo|mịn mát)', r'(?:thấm|thẩm thấu|tán)\s*:\s*(?:tốt|ok|ổn)'],
  'negative': [r'(?:khó|lâu|chậm) thấm', r'thấm (?:rất |hơi |quá )?(?:lâu|chậm)', r'không (?:thấm|dễ tán)', r'(?:bết dính|bết rít|nhờn rít|vón cục|bí da|bí tắc|nặng mặt)', r'(?:hơi|cảm giác|vẫn|bị) (?:dính|bết|vón)', r'(?:chất kem|kem) (?:quá đặc|quá lỏng)'],
  'neutral': [r'(?:dạng|kết cấu|chất kem)\s*:?\s*(?:gel|sữa|lỏng|đặc)', r'kem (?:đặc|lỏng)', r'(?:thấm|kết cấu|chất kem).{0,12}?(?:bình thường|tạm được)'],
 },
 'skincare_effectiveness': {
  'positive': [r'(?:dưỡng ẩm|cấp ẩm|kiềm dầu|chống nắng|giữ ẩm)(?:\s*:\s*|\s+)(?:rất |khá |siêu )?(?:tốt|ổn|ok|oke|hiệu quả)', r'(?:dưỡng ẩm|cấp ẩm|kiềm dầu).{0,10}?(?:nữa|lắm|rất thích)', r'(?:da|mặt) (?:đã |thấy |cũng |rất |khá )*(?:ẩm mịn|mềm mịn|căng bóng|mịn màng|sáng hơn|đẹp hơn|đều màu hơn|mềm hơn)', r'(?:đã |thấy |có |giúp |dùng |xài )+(?:sáng hơn|trắng hơn|giảm mụn|giảm thâm|mờ thâm|mờ nám|sáng da|trắng da|hết mụn|hết thâm)', r'(?:xài|dùng) (?:sáng da|trắng da|đỡ mụn|đỡ thâm)', r'(?:trị thâm|giảm mụn|giảm thâm|phục hồi|cải thiện).{0,15}?(?:ok|tốt|hiệu quả|rõ rệt)', r'(?:đỡ|bớt|hết) (?:bong tróc|khô da|thâm|mụn)', r'có (?:hiệu quả|tác dụng)', r'(?:hiệu quả|công dụng|tác dụng)\s*:\s*(?:rất |khá )?(?:tốt|ổn|ok)', r'nâng (?:tông|tone).{0,12}?(?:đẹp|tự nhiên|thích)'],
  'negative': [r'không (?:có |thấy |hề |được )*(?:hiệu quả|tác dụng|cải thiện|thay đổi|kiềm dầu|dưỡng ẩm|cấp ẩm)', r'(?:dưỡng ẩm|cấp ẩm|kiềm dầu|chống nắng).{0,15}?(?:kém|không tốt|không hiệu quả|chẳng được)', r'không (?:giảm|hết|mờ) (?:mụn|thâm|nám)', r'(?:xuống tone|xuống tông).{0,12}?(?:nhanh|quá|liền)'],
  'neutral': [r'(?:chưa|không) (?:biết|rõ|đánh giá được).{0,25}?(?:hiệu quả|tác dụng|công dụng|chất lượng)', r'chưa (?:sử dụng|dùng|xài|thử)', r'(?:công dụng|lợi ích|làm đẹp)\s*:\s*[^\n.!?]{1,45}', r'(?:mong|hy vọng|hi vọng).{0,25}?(?:hiệu quả|sáng da|trắng da|giảm mụn|tác dụng)'],
 },
 'skin_suitability': {
  'positive': [r'(?:phù |thích )?hợp (?:với )?(?:da (?:của )?(?:mình|tôi|tui|em)|da mình|mình|tôi|tui|em|bản thân)', r'(?:da|sản phẩm).{0,8}?(?:rất |khá |quá )hợp', r'(?:mình|tôi|tui) (?:dùng|xài) (?:rất |khá )?hợp'],
  'negative': [r'không (?:được |hề )?(?:phù hợp|hợp)(?: da| với| mình| lắm)?', r'không dành cho da (?:mình|tôi)'],
  'neutral': [r'(?:chưa|không) (?:biết|rõ).{0,20}?(?:có )?hợp', r'(?:hy vọng|hi vọng|mong).{0,25}?(?:phù hợp|hợp da|hợp với|hợp mình)', r'có lẽ hợp'],
 },
 'skin_reaction': {
  'positive': [r'(?:không|chưa) (?:thấy |bị |hề |gây |có )*(?:kích ứng|dị ứng|châm chích|ngứa|rát|lên mụn|nổi mụn|bị mụn|nóng rát|đỏ da|cay mắt)'],
  'negative': [r'(?:bị|gây) (?:kích ứng|dị ứng|châm chích|nóng rát|nổi mẩn|ngứa)', r'(?:dùng|xài|bôi|thoa).{0,35}?(?:lên mụn|nổi mụn|bị mụn|bị ngứa|nóng rát|rát da|cay mắt|châm chích)', r'(?:da|mặt).{0,10}?(?:nổi mụn|lên mụn|nổi mẩn|nóng rát)', r'(?:bôi|thoa).{0,15}?(?:hơi |bị )?(?:rát|ngứa)(?: da| mặt)?'],
  'neutral': [r'(?:chưa|không) (?:biết|rõ).{0,20}?(?:kích ứng|dị ứng|rát|ngứa)', r'(?:sợ|lo|mong|hy vọng|hi vọng).{0,15}?(?:kích ứng|dị ứng|lên mụn|nổi mụn)'],
 },
 'smell': {
  'positive': [r'(?:mùi|hương).{0,14}?(?:dễ chịu|dịu nhẹ|thơm nhẹ|thơm lắm|thơm quá|rất thích)', r'\bthơm\b', r'không (?:bị |có )?(?:mùi )?(?:hôi|hắc|khó chịu)', r'mùi(?: hương)?\s*:\s*(?:tốt|ok|ổn)'],
  'negative': [r'(?:mùi|hương).{0,15}?(?:khó chịu|khó ngửi|hôi|hắc|không thích|quá nồng|rất nồng)', r'không thơm', r'(?:mùi|hương).{0,8}?nồng.{0,8}?(?:quá|lắm|khó chịu)', r'không (?:quen|thích|chịu được).{0,12}?mùi'],
  'neutral': [r'không (?:có )?mùi', r'mùi(?: hương)?\s*:\s*(?:bình thường|nhẹ|cồn|nồng|không mùi|chưa biết)', r'mùi (?:nhẹ|nồng|cồn)'],
 },
 'price': {
  'positive': [r'giá\b.{0,10}?(?:rẻ|tốt|hợp lý|hợp lí|hời|phải chăng|ổn|ok)', r'\brẻ\b', r'(?:rất |quá |mua |khá )hời', r'(?:săn|mua|được).{0,15}?sale', r'(?:đáng|xứng đáng|đáng đồng) tiền'],
  'negative': [r'giá\b.{0,10}?(?:đắt|cao|chát|không hợp lý)', r'(?:quá đắt|đắt quá|đắt hơn|phí tiền|không đáng tiền)', r'không rẻ'],
  'neutral': [r'giá\s*:\s*\d+', r'giá (?:bình thường|tương đối)', r'(?:mua|giá) (?:hết |là )?\d+\s*(?:k|nghìn|ngàn|đồng)\b'],
 },
 'packing': {
  'positive': [r'(?:đóng gói|gói hàng|bọc hàng|bọc|đóng hàng).{0,22}?(?:cẩn thận|kỹ càng|kĩ càng|kỹ|kĩ|đẹp|chắc chắn|tốt|xốp)', r'(?:hàng|hộp|sản phẩm).{0,10}?(?:nguyên vẹn|nguyên đai nguyên kiện)', r'(?:có|bọc|lót|được).{0,12}?(?:chống sốc|xốp)'],
  'negative': [r'(?:đóng gói|gói hàng|bọc hàng|đóng hàng).{0,22}?(?:sơ sài|cẩu thả|thất vọng|không kỹ|không kĩ|không cẩn thận)', r'(?:đóng gói|gói hàng|bọc hàng) (?:rất |quá )?(?:kém|tệ|chán)', r'(?:hộp|hàng|sản phẩm).{0,10}?(?:bị )?(?:móp|vỡ nát|bẹp|rách|móp méo)', r'(?:không|chẳng) (?:có )?bọc(?: gì| chống sốc| xốp)'],
  'neutral': [r'(?:đóng gói|gói hàng)\s*:?\s*(?:bình thường|tạm được)'],
 },
 'shipping': {
  'positive': [r'(?:giao|ship|vận chuyển|gửi)(?: hàng)?.{0,16}?(?:nhanh|đúng hẹn|đúng ngày|đúng mẫu|đúng sản phẩm)', r'(?:nhận|có) hàng.{0,12}?nhanh'],
  'negative': [r'(?:giao|ship|vận chuyển|gửi|chuẩn bị)(?: hàng)?.{0,18}?(?:chậm|lâu|trễ|thiếu|sai|nhầm|không đủ)', r'(?:chờ|đợi) (?:hàng|shop).{0,12}?(?:lâu|tuần|tháng)', r'(?:giao|ship).{0,10}?(?:không nhận được|không đúng)'],
  'neutral': [r'(?:giao|ship|vận chuyển)(?: hàng)?.{0,10}?(?:bình thường|bthg|bth|tạm được)'],
 },
}

SCOPES = {
 'skincare_texture':r'thấm|thẩm thấu|thấm thấu|kết cấu|chất kem|bết|nhờn|bí da|bí tắc|vón|kem đặc|kem lỏng|khô ráo|dính|mỏng nhẹ|nặng mặt|mướt|dễ tán|khó tán',
 'skincare_effectiveness':r'hiệu quả|công dụng|tác dụng|dưỡng|cấp ẩm|kiềm dầu|sáng da|trắng da|sáng hơn|trắng hơn|mềm da|mịn da|da mịn|da ẩm|da khô|da mềm|chống nắng|nâng tông|nâng tone|giảm (?:mụn|thâm|nám)|đỡ mụn|đỡ thâm|hết mụn|hết thâm|phục hồi|cải thiện|làm dịu da|chưa dùng|chưa sử dụng|chưa xài|chưa thử',
 'skin_suitability':r'hợp|phù hợp|thích hợp',
 'skin_reaction':r'rát|ngứa|kích ứng|dị ứng|châm chích|nổi mụn|lên mụn|bị mụn|nóng da|nóng mặt|cay mắt|đỏ da|nổi mẩn',
 'smell':r'mùi|hương|thơm|hắc|hôi|nồng',
 'price':r'giá|đắt|rẻ|tiền|sale|deal|khuyến mại|khuyến mãi|ưu đãi|hời',
 'packing':r'đóng gói|gói hàng|đóng hàng|bọc|chống sốc|móp|bẹp|rách|nguyên vẹn|băng dính|vỡ|xốp|đóng hộp|seal|rò rỉ',
 'shipping':r'giao|ship|vận chuyển|nhận hàng|thiếu hàng|sai hàng|nhầm hàng|chuẩn bị hàng|đợi hàng|chờ hàng',
}


def normalize(text):
    # Length-preserving header masking keeps evidence offsets tied to NFC input.
    text = unicodedata.normalize('NFC', text).lower()
    text = re.sub(r'\b(?:ko|k|kh|kg|khum|hong|hok)\b', 'không', text)
    for before,after in [('khong','không'),('thom nhe','thơm nhẹ'),('duong am','dưỡng ẩm'),('moi loai da','mọi loại da'),('mui','mùi')]:
        text=re.sub(r'\b'+before+r'\b',after,text)
    text = re.sub(r'hương thơm(?=\s*:)', 'mùi hương', text)
    return text


# Additional expressions observed in TRAIN candidate texts, not heldout errors.
RULES['skincare_texture']['positive'] += [r'nhanh thấm(?: vào da)?',r'không (?:gây |bị )?bít tắc',r'không rít',r'(?:thoáng mịn|chất mịn|mỏng, nhẹ)']
RULES['skincare_texture']['negative'] += [r'(?:da|mặt) bí',r'(?:bị |cảm thấy )?bí (?:á|lắm|nhiều)',r'(?:kem|nó) (?:dày|bí)']
RULES['skincare_effectiveness']['positive'] += [r'(?:làm |có làm )?(?:giảm mụn|giảm thâm)',r'(?:da|mặt) (?:mướt|mềm|ẩm mượt)',r'(?:dưỡng ẩm|cấp ẩm) (?:khá|tạm ổn|dịu nhẹ)',r'hiệu quả dưỡng ẩm\s*:\s*(?:khá |rất )?tốt',r'không gây khô da']
RULES['skincare_effectiveness']['neutral'] += [r'nâng (?:tone|tông) (?:nhẹ|nhẹ nhàng)',r'(?:công dụng|hiệu quả).{0,20}?(?:cần thời gian|chưa biết|chưa rõ|chưa bt)',r'chưa (?:biết|bt) (?:tdung|tác dụng)',r'(?:chống nắng|dưỡng ẩm|cấp ẩm)\s*\(?bình thường']
RULES['skin_suitability']['positive'] += [r'(?:phù |thích )?hợp (?:với )?da (?:dầu|khô|hỗn hợp|thường|nhạy cảm)',r'(?:do |vì )?hợp da']
RULES['skin_reaction']['negative'] += [r'(?:da|mặt).{0,15}?(?:nóng đỏ ngứa|bị ngứa|nóng đỏ)']
RULES['smell']['neutral'] += [r'(?:mùi|hương) nhẹ',r'mùi(?: hương)?\s*:\s*(?:như mô tả|chưa rõ|chưa thử)']
RULES['price']['positive'] += [r'giá hạt dẻ',r'giá cả (?:hợp lý|phù hợp)',r'giá.{0,12}?chấp nhận được']
RULES['packing']['positive'] += [r'(?:bao|bọc).{0,16}?(?:rất kĩ|rất kỹ|cẩn thận)',r'đóng gói.{0,15}?caanr thận']
RULES['packing']['negative'] += [r'(?:bao bì|hộp) rách',r'đóng gói.{0,10}?không có chống sốc']
RULES['shipping']['positive'] += [r'(?:giao|hàng) (?:đủ số lượng|đúng số lượng)',r'giao hàng cẩn thận']

# Targeted assistant semantic overrides after actually reading these candidate
# texts. These are not human gold and do not imply review of the remaining rows.
OVERRIDES = {
 'SKIN-20K-04587':({a:'uncertain' for a in ASPECTS[:5]}, 'So sánh serum với kem dưỡng; cần xác định nhận xét nào thuộc sản phẩm chính.'),
 'SKIN-20K-13327':({a:'uncertain' for a in ASPECTS}, 'Nội dung trò chuyện không liên quan, không biến thành mẫu tám nhãn không đề cập.'),
 'SKIN-20K-09141':({'skincare_texture':'not_mentioned','skincare_effectiveness':'positive'}, 'Dùng nhiều hũ, dưỡng ẩm, sáng dậy da mướt là trải nghiệm tích cực; da mướt không tự chứng minh kết cấu.'),
 'SKIN-20K-03134':({'skincare_effectiveness':'neutral'}, 'Làm dịu da cần dùng thêm thời gian mới biết, chưa có kết luận tốt/xấu.'),
 'SKIN-20K-01178':({'skincare_effectiveness':'uncertain','skincare_texture':'neutral','smell':'neutral'}, 'Kiềm dầu tốt nhưng chưa thấy kháng viêm; cùng khía cạnh có hai công dụng khác nhau. Chất lỏng và mùi đặc trưng là mô tả.'),
 'SKIN-20K-03697':({'skincare_effectiveness':'uncertain','skin_suitability':'not_mentioned'}, 'Cấp ẩm tạm ổn nhưng vẫn khô; không ép đa chiều thành trung lập, cũng không suy hợp da.'),
 'SKIN-20K-08749':({'skincare_effectiveness':'positive'}, 'Hiệu quả dưỡng ẩm khá tốt là đánh giá cụ thể; công dụng chưa rõ không phủ định kết quả dưỡng ẩm đã nêu.'),
 'SKIN-20K-08203':({a:'uncertain' for a in ASPECTS}, 'Cuối câu có chuỗi ký tự nhiễu; cần kiểm tra nội dung mẫu trước khi nhận nhãn.'),
 'SKIN-20K-03233':({'skincare_effectiveness':'neutral'}, 'Chỉ nói nâng tone, không đánh giá tốt/xấu; lời khuyên da sáng chưa phải trải nghiệm hợp da.'),
 'SKIN-20K-13945':({'skin_suitability':'positive'}, 'Nhận xét trực tiếp phù hợp với da dầu.'),
 'SKIN-20K-01429':({'skincare_effectiveness':'positive','skin_suitability':'positive','skincare_texture':'positive'}, 'Chất mịn, không gây khô da và phù hợp da khô được nêu rõ; không suy hiệu lực chống UV.'),
 'SKIN-20K-05432':({'shipping':'positive'}, 'Nhận đúng số lượng hàng là kết quả giao nhận tích cực.'),
 'SKIN-20K-04266':({'skin_suitability':'positive','skincare_effectiveness':'positive'}, 'Người có da hỗn hợp nói sử dụng ổn và không bị đổ dầu; có nhận xét riêng về hợp da và kiểm soát dầu.'),
}


def propose(row):
    text = normalize(row['content'])
    labels, evidence, reasons = {}, {}, []
    flags = row.get('content_qc_flags', [])
    global_qc = set(flags) & {'contact_or_resale', 'possibly_unrelated', 'possible_unrelated_text', 'invalid_or_insufficient_text', 'promotional_hint'}
    for a in ASPECTS:
        scoped = text
        if a == 'price':
            scoped = re.sub(r'đánh giá|giá như', lambda m:' '*len(m[0]), scoped)
        if a == 'skin_suitability':
            scoped = re.sub(r'phù hợp với loại da\s*:', lambda m:' '*len(m[0]), scoped)
            scoped = re.sub(r'hỗn hợp|giá cả phù hợp|phù hợp làm lớp makeup',lambda m:' '*len(m[0]),scoped)
        hits = []
        for value, patterns in RULES[a].items():
            for pat in patterns:
                for m in re.finditer(r'\b(?:'+pat+r')\b', scoped):
                    prefix = scoped[max(0, m.start()-45):m.start()]
                    if value == 'positive' and re.search(r'(?:không|chưa|chẳng|mong|hy vọng|hi vọng)\s+(?:(?:thấy|có|được|sẽ|là|rất)\s+)*$', prefix):
                        continue
                    hits.append((value, m.start(), m.end(), m[0]))
        # Explicit negation / uncertainty dominates a nested lexical trigger.
        hits = [h for h in hits if not any(o[0] != h[0] and o[1] <= h[1] and o[2] >= h[2]
            and o[2]-o[1] > h[2]-h[1] and re.search(r'không|chưa|mong|hy vọng|hi vọng',o[3]) for o in hits)]
        pol = {h[0] for h in hits}
        if {'positive', 'negative'} <= pol:
            label, decision = 'uncertain', 'mixed_polarity_requires_context'
        elif pol:
            label = next(v for v in ['negative','positive','neutral'] if v in pol)
            decision = 'explicit_phrase_rule_proposal'
        else:
            mention = re.search(r'\b(?:'+SCOPES[a]+r')\b', scoped)
            label = 'uncertain' if mention else 'not_mentioned'
            decision = 'scope_without_clear_polarity' if mention else 'no_detected_scope_weak_absence'
        if a in ASPECTS[:4] and label in ('positive', 'negative'):
            pending = re.search(r'chưa (?:sử dụng|dùng|xài|thử)', scoped)
            if pending:
                label, decision = 'uncertain', 'pending_use_or_mixed_timeline'
        # Product comparisons need semantic reference resolution. Shipping,
        # packing and price can remain independently proposed instead of blanking all.
        if 'scope_or_referent' in flags and a in ASPECTS[:5]:
            label, decision = 'uncertain', 'multiple_product_referents'
        if global_qc:
            label, decision = 'uncertain', 'content_qc_requires_review'
        labels[a] = label
        evidence[a] = {'decision':decision, 'normalized_quotes':list(dict.fromkeys(h[3] for h in hits))[:5]}
        if label == 'uncertain': reasons.append(f'{a}:{decision}')
    return labels, evidence, reasons


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--input',type=Path,default=INPUT)
    parser.add_argument('--out',type=Path,default=OUT)
    args=parser.parse_args()
    if args.out.exists():raise FileExistsError('Preserve previous revisions')
    originals=[json.loads(line) for line in args.input.read_text(encoding='utf-8').splitlines()]
    assert len(originals)==15000 and len({r['pilot_id'] for r in originals})==15000
    sample_path=ROOT/'artifacts/skincare_teacher_diagnostics_20261025/review_sample_original.json'
    teachers={r['pilot_id']:r for r in json.loads(sample_path.read_text(encoding='utf-8'))['records']} if sample_path.exists() else {}
    rows=[]
    for original in originals:
        labels, rationale, reasons=propose(original)
        override=OVERRIDES.get(original['pilot_id'])
        if override:
            values,note=override
            for a,value in values.items():
                labels[a]=value
                rationale[a]={'decision':'assistant_targeted_semantic_override_not_human_gold',
                              'normalized_quotes':[], 'explanation':note}
            reasons=[f'{a}:{rationale[a]["decision"]}' for a in ASPECTS if labels[a]=='uncertain']
        teacher=teachers.get(original['pilot_id'])
        if teacher:
            assert teacher['content']==original['content'] and teacher['text_hash']==original['text_hash']
        changes={a:{'before':original['labels'][a],'after':labels[a]} for a in ASPECTS if original['labels'][a]!=labels[a]}
        teacher_conflicts=[]
        if teacher:
            teacher_conflicts=[a for a in ASPECTS if labels[a]!='uncertain' and labels[a]!=teacher['teacher_suggestions'][a]['class']]
        # Agreement/confidence is diagnostic only: it never silently confirms labels.
        row={**original,'labels':labels,'rule_evidence_v2':rationale,'changes_v2':changes,
             'review_reasons':reasons,'teacher_available':bool(teacher),'teacher_conflicts':teacher_conflicts,
             'reviewed':False,'gold':False,'eligible_for_training':False,'requires_review':True,
             'label_origin':'automatic_evidence_rules_v2_not_human_gold',
             'status':'automatic_draft_pending_review','draft_method':'accent_aware_evidence_rules_v2'}
        if override:row['assistant_targeted_review']={'aspects':list(override[0]),'reason':override[1]}
        if teacher:row['teacher_suggestions']=teacher['teacher_suggestions']
        rows.append(row)
    args.out.mkdir(parents=True)
    def write(name,value):
        (args.out/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    (args.out/'revised_15000.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    codes={v:i for i,v in enumerate(CLASSES)}
    # Inspection only, not a frozen training file. Readiness always remains false.
    (args.out/'masked_labels_inspection.jsonl').write_text(''.join(json.dumps({'pilot_id':r['pilot_id'],
        'text_hash':r['text_hash'],'labels':{a:codes.get(r['labels'][a],-100) for a in ASPECTS},
        'eligible_for_training':False},ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    for n,start in enumerate(range(0,len(rows),500),1):
        dataset_id=f'skincare20k-rules-v2-{n:02d}-20261025'
        records=[]
        for r in rows[start:start+500]:
            evidence='\n'.join(a+': '+ '; '.join(v['normalized_quotes']) for a,v in r['rule_evidence_v2'].items() if v['normalized_quotes'])
            notes=('Nháp quy tắc tự động, chưa xác nhận. '+ ('[QC nội dung] '+', '.join(r['content_qc_flags']) if r['content_qc_flags'] else '')
                +'\n'+'; '.join(r['review_reasons']))
            records.append({**r,'evidence':evidence,'notes':notes,'label_origin':'ai_draft',
                            'draft_id':'rules-v2-20261025','reviewer':''})
        write(f'batch_{n:02d}.json',{'schema_version':1,'dataset_id':dataset_id,'taxonomy':'skincare-v1',
            'revision_summary':'15.000 review bổ sung · nháp quy tắc, chưa xác nhận · mỗi lô 500 câu', 'records':records})
    random_rows=random.Random(42).sample(rows,300)
    write('random_audit_300.json',{'sampling':'simple random, seed42, not an accuracy measurement','records':random_rows})
    queue=sorted((r for r in rows if r['review_reasons'] or r['teacher_conflicts']),
        key=lambda r:(-bool(r['content_qc_flags']),-len(r['teacher_conflicts']),-len(r['review_reasons']),r['pilot_id']))
    (args.out/'review_queue.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in queue),encoding='utf-8')
    report={'rows':len(rows),'automatic_processing_complete':True,'human_semantic_review_complete':False,
        'training_started':False,'new_rows_training_ready':False,'source_sha256':hashlib.sha256(args.input.read_bytes()).hexdigest(),
        'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'teacher_rows_available':len(teachers),'teacher_rows_missing':len(rows)-len(teachers),
        'targeted_semantic_override_rows':len(OVERRIDES),
        'original_uncertain_rows':sum('uncertain' in r['labels'].values() for r in originals),
        'revised_uncertain_rows':sum('uncertain' in r['labels'].values() for r in rows),
        'fully_proposed_rows_not_confirmed':sum('uncertain' not in r['labels'].values() for r in rows),
        'uncertain_cells':sum(list(r['labels'].values()).count('uncertain') for r in rows),
        'changed_cells':sum(len(r['changes_v2']) for r in rows),'review_queue_rows':len(queue),
        'distribution':{a:dict(Counter(r['labels'][a] for r in rows)) for a in ASPECTS},
        'limitations':['Automatic rules are not 15,000 independent semantic reviews. No accuracy claim.',
          'Only 598 saved teacher results available locally; no claim of merging all 15,000 teacher outputs.',
          'Not-mentioned is a weak lexical proposal; all cells including absence need quality audit.',
          'Unknown cells retain -100 in inspection only; no train snapshot or readiness flag is created.',
          'No original reviews, labels, checkpoint or heldout files were modified.']}
    write('report.json',report)
    print(json.dumps({k:v for k,v in report.items() if k not in ['distribution','limitations']},ensure_ascii=False,indent=2))

if __name__=='__main__':main()
