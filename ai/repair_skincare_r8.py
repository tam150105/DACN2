"""Clause-scoped skincare proposals, explicit abstention and content quarantine.

The audit of r7 is development feedback, not an independent test set. No
replacements, heldout labels, score fitting, or training occur in this stage.
"""
import copy
import hashlib
import json
import random
import re
import unicodedata
from collections import Counter
from pathlib import Path

from ai.revise_skincare_15000 import RULES as R4_RULES, SCOPES, ASPECTS

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'data/processed/skincare_15000_resolved_r7_20261025/resolved_15000.jsonl'
AUDIT=ROOT/'artifacts/skincare_r7_semantic_audit_20261025/reviewed_sample_348.jsonl'
OUT=ROOT/'data/processed/skincare_15000_context_r9_20261025'
RULES=copy.deepcopy(R4_RULES)
# Only short, aspect-specific predicates; no rule that every bare mention of
# sunscreen/oil-control means neutral efficacy, nor that every noun means praise.
EXTRA={
 'skincare_texture':{
  'positive':[r'(?:nhanh|dễ) (?:thấm|thẩm thấu)',r'(?:thấm|thẩm thấu|tán) (?:ổn|tốt|ok\w*)',r'(?:chất kem|kem|kết cấu) (?:mỏng|mịn|mướt|mát|mềm mịn)',r'(?:nhẹ|ráo|thoáng) (?:da|mặt)',r'tệp (?:vào )?da',r'không (?:có |bị |gây |hề )*(?:nhờn|dính|bết|bí da|bí tắc|vón|nặng mặt|vệt trắng)',r'không (?:bị |gây )?khô da\s*,?\s*bí da'],
  'negative':[r'(?:hơi|rất|quá) (?:dính|bết|nhờn|nặng mặt)',r'(?:khó|chậm) (?:tán|thẩm thấu)',r'(?:cảm giác|trên da).{0,10}?bột bột'],
  'neutral':[r'(?:chất|dạng|kem|serum|kết cấu) (?:hơi )?(?:lỏng|đặc|sữa|gel|thạch)',r'(?:kết cấu|chất kem)\s*:\s*(?:lỏng|đặc|gel|sữa|nước)']},
 'skincare_effectiveness':{
  'positive':[r'(?:da|mặt) (?:có |đã |thấy |rất |khá )*(?:cải thiện|mịn hơn|mềm hơn|đều màu|căng mượt|căng bóng|mướt|sáng hơn|trắng hơn)',r'(?:dưỡng ẩm|cấp ẩm|phục hồi|kiềm dầu) (?:rất |khá |cực kì |cực kỳ |siêu )?(?:tốt|ổn|đỉnh|ok\w*)',r'(?:thấy |đã |giúp |làm )+(?:giảm mụn|giảm thâm|mờ thâm|sáng da|trắng da|khô mụn|giảm đỏ)',r'(?:nâng tone|nâng tông) (?:rất )?(?:đẹp|tự nhiên|ổn)',r'có (?:hiệu quả|tác dụng)',r'(?:dùng|xài|sử dụng) (?:rất |khá )?hiệu quả',r'(?:đỡ|bớt|giảm) (?:tiết dầu|đổ dầu|mụn|thâm)',r'không (?:bị |gây )?khô da'],
  'negative':[r'(?:không|chưa) (?:hề |có |thấy |quá )*(?:cải thiện|hiệu quả|tác dụng|sáng|trắng|giảm thâm|giảm mụn|kiềm dầu)',r'(?:cấp ẩm|dưỡng ẩm|kiềm dầu) (?:không tốt|không đủ|kém|không được mấy)',r'(?:giảm thâm|mờ thâm) (?:thì )?lâu',r'(?:không|chẳng) nâng (?:tone|tông).{0,8}?mà còn',r'xuống (?:tone|tông) (?:rất |quá )?(?:nhanh|khủng khiếp)'],
  'neutral':[r'(?:chưa|không) (?:biết|rõ).{0,15}?(?:tác dụng|hiệu quả|chất lượng)',r'(?:hiệu quả|công dụng|tác dụng).{0,16}?(?:thời gian|chưa biết|chưa rõ|mới biết|dùng thêm)',r'(?:chưa|mới) (?:dùng|sử dụng|xài|thử)',r'nâng (?:tone|tông) (?:nhẹ|vừa phải)',r'(?:dưỡng ẩm|cấp ẩm|kiềm dầu) (?:bình thường|trung bình)']},
 'skin_suitability':{
  'positive':[r'(?:phù |thích )?hợp (?:với |vs |cho )?(?:da|làn da|mình|tôi|tui|em)',r'(?:mình|da mình|dùng|xài) (?:rất |khá )?hợp'],
  'negative':[r'(?:không|chẳng) (?:phù hợp|hợp)',r'(?:thế mà|lại) (?:lại )?bảo hợp',r'(?:da nhạy cảm).{0,15}?(?:không nên|đừng|né)'],
  'neutral':[r'(?:chưa|không) biết.{0,20}?hợp',r'(?:mong|hy vọng|hi vọng).{0,20}?hợp',r'(?:chắc|sẽ|có lẽ).{0,10}?hợp']},
 'skin_reaction':{
  'positive':[r'không (?:hề |có |bị |gây |thấy )*(?:cảm giác )?(?:kích ứng|dị ứng|châm chích|rát|ngứa|nổi mụn|lên mụn|cay mắt)',r'chưa (?:bị |thấy |có )*(?:lên mụn|nổi mụn|kích ứng)',r'(?:dùng|xài) (?:rất )?lành tính'],
  'negative':[r'(?:bị |gây |làm |đẩy )?(?:nổi mụn|lên mụn|kích ứng|dị ứng|châm chích|nổi mẩn)',r'(?:bôi|thoa|xài|dùng).{0,12}?(?:rát|ngứa|cay mắt)',r'(?:bị|hơi) (?:rát|ngứa)',r'đẩy mụn (?:lên )?(?:kinh khủng|quá trời)',r'cay mắt (?:quá|lắm|nhen)'],
  'neutral':[r'(?:mong|hy vọng|hi vọng|sợ|lo).{0,20}?(?:kích ứng|dị ứng|lên mụn)']},
 'smell':{
  'positive':[r'(?:mùi|hương) (?:thơm|dịu|dễ chịu)',r'không (?:có )?(?:mùi )?(?:hôi|hắc|khó chịu)'],
  'negative':[r'(?:mùi|hương).{0,10}?(?:khó chịu|quá nồng|nồng quá|rất nồng|không thích|không chịu được)',r'hôi (?:như|mùi)',r'mùi hắc'],
  'neutral':[r'mùi (?:cồn|nồng|nhẹ|đặc trưng|xà phòng|ít)',r'không (?:có )?mùi',r'(?:chưa dùng|chưa biết|không biết|không rõ).{0,12}?mùi']},
 'price':{
  'positive':[r'(?:giá|giá cả|giá thành) (?:cũng |khá |rất |hết sức )?(?:mềm|tốt|ổn|rẻ|hợp lí|hợp lý|phải chăng|vừa tầm)',r'phù hợp (?:với )?giá (?:tiền|thành)',r'(?:mua|săn).{0,10}?sale',r'đáng tiền',r'giá hạt dẻ',r'tiền nào của đó.{0,10}?(?:tuyệt|tốt|ổn)'],
  'negative':[r'không (?:hề )?rẻ',r'(?:giá|giá thành) (?:hơi |quá |rất )?(?:cao|đắt|chát)',r'(?:không đáng tiền|tiếc tiền|phí tiền|uổng tiền|tiền mất tật mang)'],
  'neutral':[r'(?:giá|mua|trả tiền)\s*(?:là |hết )?\d+\s*(?:k|nghìn|ngàn|đồng)',r'không (?:mắc|đắt).{0,8}?không rẻ',r'giá (?:trung bình|bình thường)']},
 'packing':{
  'positive':[r'(?:đóng gói|gói hàng|đóng hàng|bọc) (?:hàng |sản phẩm |rất |siêu |cực kỳ |cực kì |khá )*(?:cẩn thận|kỹ|kĩ|kĩ càng|kỹ càng|chắc chắn|tốt|đẹp|ổn|ok\w*)',r'(?:bọc|có|lót).{0,8}?(?:chống sốc|xốp)',r'(?:hộp|hàng) (?:vẫn |còn )?nguyên vẹn',r'không (?:bị )?(?:móp méo|móp|rách|bẹp)'],
  'negative':[r'(?:đóng gói|gói hàng|đóng hàng|bọc).{0,12}?(?:sơ sài|sơ xài|không cẩn thận|không kĩ|không kỹ|tệ|kém|chán)',r'(?:hộp|hộp hàng|kiện hàng) (?:bị |cực kỳ |rất )*(?:móp|rách|bẹp|tan nát)',r'(?:hộp|hàng).{0,8}?(?:móp méo|rách te tua)'],
  'neutral':[r'(?:đóng gói|gói hàng) (?:bình thường|tạm được|tương đối)']},
 'shipping':{
  'positive':[r'(?:giao|ship|gửi|vận chuyển)(?: hàng)? (?:rất |khá |siêu |cực |cực kỳ |cực kì |hơi |cũng |siêu siêu )*(?:nhanh|đúng|đủ)',r'giao (?:hàng )?đầy đủ',r'(?:nhận|giao) (?:đủ|đúng) (?:hàng|sản phẩm|mẫu|số lượng)',r'nhận được (?:đầy đủ )?hàng.{0,12}?(?:đủ|đúng mẫu)'],
  'negative':[r'(?:giao|ship|vận chuyển)(?: hàng)? (?:rất |quá |hơi |hơi hơi |cũng )*(?:chậm|lâu|trễ|nhầm|thiếu|sai)',r'(?:nhận hàng|khui ra).{0,30}?(?:không (?:hề |được )?có (?:một |1 )?(?:sản phẩm )?quà|không được tặng)',r'(?:sản phẩm|hàng) không có quà tặng.{0,25}?(?:quảng cáo|cam kết)',r'không có quà.{0,25}?như.{0,12}?(?:quảng cáo|poster|mô tả)'],
  'neutral':[r'(?:đã |vừa |mới )?nhận (?:được )?hàng',r'(?:giao|ship|vận chuyển)(?: hàng)? (?:bình thường|tạm được)']},
}
for a,values in EXTRA.items():
    for value,patterns in values.items():RULES[a][value]+=patterns
RULES['skincare_texture']['neutral'] += [r'(?:dạng|chất) (?:hơi )?(?:nước|sữa|lỏng|đặc)']
RULES['skincare_effectiveness']['neutral'] += [r'(?:hy vọng|hi vọng|mong).{0,18}?(?:dùng|xài|chất lượng|hiệu quả).{0,10}?(?:ổn|tốt)?',r'chưa (?:bóc|mở).{0,12}?sử dụng',r'(?:chất lượng|tác dụng).{0,16}?(?:thời gian|mới biết|chưa rõ)']
RULES['skincare_effectiveness']['negative'] += [r'(?:thoa|bôi|dùng).{0,20}?khô da']
RULES['skin_suitability']['positive'] += [r'dùng được cho (?:cả )?da nhạy cảm',r'(?:da dầu|da nhạy cảm).{0,8}?(?:đỉnh|xài cũng ok)']
RULES['price']['negative'] += [r'không (?:quá )?hời']
RULES['packing']['positive'] += [r'(?:đóng|gói)(?: gói| hàng)? (?:vô cùng |tương đối |siêu |khá |rất )*(?:chắc chắn|kỹ|kĩ|cẩn thận|ổn)']
RULES['shipping']['negative'] += [r'không (?:được |có )?tặng(?: thêm| kèm)? (?:quà)?.{0,18}?(?:như|chương trình|cam kết)',r'không (?:được |có )?tặng kèm như chương trình',r'giao(?: hàng)? (?:cũng )?thiếu quà']
RULES['shipping']['positive'] += [r'nhận hàng kịp',r'giao (?:hàng )?đúng loại']

HEADERS=r'(?:khả năng thẩm thấu|hiệu quả dưỡng ẩm|phù hợp với loại da|kinh nghiệm sử dụng|kiểm soát dầu|thu nhỏ lỗ chân lông|thành phần|công dụng|mùi hương|hương thơm|mùi thơm|dành cho da|loại da|kết cấu|thấm nhanh|thẩm thấu|nâng tông|nâng tone|dưỡng ẩm|làm dịu da|làm dịu|lợi ích|làm đẹp|bao bì|thiết kế|mẹo|làm sáng da)'
BODY_START=r'\b(?:shop|giao hàng|đóng gói|đóng hàng|gói hàng|gói kỹ|gói cẩn thận|sản phẩm|mình|tôi|tui|mua|đã mua|đã nhận|chưa dùng|chưa sử dụng|dùng|xài|thoa|bôi|nhận hàng|lần đầu|lần thứ|hàng giao|hàng mình|hình ảnh|video|chúng tôi|ngoài ra|hạnh phúc|võ nguyên giáp|tặng mọi người|chất kem|săn sale|rất hài lòng|kiềm dầu|thấm nhanh|phù hợp|hi vọng|hy vọng)\b'
TOPICS={
 'copied_policy':r'cookie|chính sách bảo mật|dữ liệu cá nhân',
 'copied_news_history':r'võ nguyên giáp|tổng tư lệnh|quân đội nhân dân|hồ chí minh|chính trị gia|chiến tranh|cơ quan khí tượng|rãnh áp thấp|nhiệt độ cao nhất|quyền bầu cử|không khí lạnh|điện biên phủ',
 'poem_lyrics_essay':r'bài thơ|chúc con|vũ trụ em|trả lại tâm trí|đồ vật này|hạnh phúc là|thành ngữ|nghĩa bóng|bậc cao|đập ruồi|bẫy ruồi',
 'wrong_clothing_food':r'tủ đồ|mua (?:được|dc) áo|chất vải|chuẩn form|chuẩn size|quần đẹp|size\s*s\b|đồ ăn ngon|ủng hộ quán|khử mùi|ngăn ngừa mùi hôi|cotton.{0,50}?(?:tháng|tuổi|trai|gái)',
 'seller_feedback_not_product_review':r'khách hàng tuyệt vời|các shop cứ yên tâm bán',
 'unrelated_conversation':r'bống.*khăn|khăn.*bống|người yêu của anh|anh ăn xong|em đi làm đây',
}

def normal(text):
    text=unicodedata.normalize('NFC',text).lower()
    aliases={r'\b(?:ko|k|kh|kg|khum|hong|hok|khong)\b':'không',r'\b(?:sp)\b':'sản phẩm',r'\bsd\b':'sử dụng',r'\b(?:bt|bíc|bik|bieets)\b':'biết',r'\bthom\b':'thơm',r'\bmui\b':'mùi',r'\bduong am\b':'dưỡng ẩm',r'\bduong da\b':'dưỡng da',r'\bdep da\b':'đẹp da',r'\bcap am\b':'cấp ẩm',r'\bchong nang\b':'chống nắng',r'\bnang tone\b':'nâng tone',r'\bde chiu\b':'dễ chịu',r'\b(?:vs)\b':'với',r'\bcaanr thận\b':'cẩn thận',r'\bchăc chắn\b':'chắc chắn'}
    for p,v in aliases.items():text=re.sub(p,v,text)
    return text

def split_fields(text):
    """Conservative field/body lexer; returns both for an auditable distinction."""
    matches=list(re.finditer(r'\b('+HEADERS+r')\s*:',text))
    if not matches:return [],text
    fields=[];body=[text[:matches[0].start()]]
    for i,m in enumerate(matches):
        end=matches[i+1].start() if i+1<len(matches) else len(text)
        segment=text[m.end():end]
        opener=re.search(BODY_START,segment)
        stop=opener.start() if opener else len(segment)
        # A sentence following a short field value is body, not form metadata.
        punctuation=re.search(r'[.!?;\n]',segment)
        if punctuation and punctuation.start()<stop:stop=punctuation.start()
        if stop>120 or len(segment[:stop].split())>14:stop=0 # long body must never be swallowed by a field
        fields.append((m[1],segment[:stop].strip()))
        body.append(segment[stop:])
    return fields,' . '.join(body).strip()

def content_qc(text,fields,body):
    reasons={name:m[0] for name,p in TOPICS.items() if (m:=re.search(p,body))}
    if re.search(r'công dụng\s*:\s*(?:khử mùi|ngăn ngừa mùi hôi)',text):reasons['possible_wrong_product_category']='deodorant function in the moisturizer/serum/sunscreen pool'
    if '\ufffd' in text:reasons['broken_encoding']='replacement character'
    words=re.findall(r'[a-zà-ỹđ]+',re.sub(HEADERS,' ',text))
    garbage=[w for w in words if len(w)>=4 and (not re.search(r'[aeiouyà-ỹ]',w) or re.search(r'(.)\1{5,}',w))]
    if len(garbage)>=4 and len(garbage)/max(1,len(words))>=.2:reasons['high_gibberish_ratio']='Many consonant-only or repetitive tokens; retain for content review'
    letters=re.findall(r'[a-zà-ỹđ]+',body)
    if len(letters)>=10 and not re.search(r'\b(kem|da|mụn|thấm|dưỡng|serum|nắng|mùi|thơm|giao|hàng|shop|xài|dùng|bôi|sản phẩm|tốt|mua|đẹp|rẻ|đắt|ủng hộ)\b',body):
        reasons['body_without_review_context']='No recognizable review context in long body; requires content review'
    return reasons

def choose(hits):
    polarities={h['class'] for h in hits}
    if {'negative','positive'}<=polarities:return 'uncertain','mixed_polarity'
    for v in ['negative','positive','neutral']:
        if v in polarities:return v,'scoped_predicate'
    return None,'no_predicate'

def repair(row):
    text=normal(row['content']);fields,body=split_fields(text)
    qc=content_qc(text,fields,body)
    labels={};evidence={}
    # Gift clause is context, not an attribution of a gift's scent/effect to main item.
    product_body=re.sub(r'(?:được |có |còn )?tặng(?: thêm| kèm| cả)?[^.!?;\n]{0,100}',' ',body)
    ambiguous_ref=bool(re.search(r'(?:sữa rửa mặt|son môi|tẩy trang|dầu gội|kem dưỡng|serum|chai màu đỏ|chai màu tím|loại đỏ|loại tím).{0,70}?(?:còn|nhưng|so với|loại khác)',product_body))
    ambiguous_ref=ambiguous_ref or bool(re.search(r'(?:lần này|mới mua thêm|gần đây).{0,80}?(?:thất vọng|không còn|khác trước|đổi mùi)',product_body))
    clauses=[c.strip() for c in re.split(r'[.!?;\n]|\b(?:nhưng|tuy nhiên|còn về)\b',product_body) if c.strip()]
    for a in ASPECTS:
        working=product_body if a in ASPECTS[:5] else body
        if a=='skin_suitability':working=re.sub(r'kết hợp|trường hợp|hỗn hợp|hợp lý|hợp lí|phù hợp với giá tiền|phù hợp giá tiền',' ',working)
        if a=='price':working=re.sub(r'(?:đánh|dánh|danh|đnahs) giá|(?:buôn|mua) may bán đắt',' ',working)
        if a=='packing':working=re.sub(r'mụn bọc',' ',working)
        if a=='skincare_texture':working=re.sub(r'băng dính',' ',working)
        parts=[c.strip() for c in re.split(r'[.!?;\n]|\b(?:nhưng|tuy nhiên|còn về)\b',working) if c.strip()]
        hits=[];scope=False
        for ci,clause in enumerate(parts):
            if a=='skin_reaction' and re.search(r'(?:da|mặt).{0,15}?(?:dễ|hay|vốn|đang).{0,18}?(?:kích ứng|dị ứng|mụn|mẩn)',clause) and not re.search(r'(?:bôi|thoa|dùng|xài|sử dụng|sau khi)',clause):
                continue # baseline skin condition is not a product adverse event
            if a=='skin_suitability' and re.search(r'không hợp.{0,18}?(?:sản phẩm khác|các sản phẩm khác|loại khác)',clause):
                if re.search(r'chỉ (?:có )?duy nhất (?:loại|sản phẩm|em) này',working):hits.append({'class':'positive','quote':clause,'reason':'exception_main_product_suits'})
                continue
            if a in ASPECTS[:4] and re.search(r'(?:quảng cáo|mô tả|nghe review|đọc review|review thấy)',clause):
                # Reported marketing/third-party claims are not observed effects.
                if not re.search(r'(?:mình|tôi|tui).{0,16}?(?:dùng|xài|thấy|bôi)',clause):continue
            scope=scope or bool(re.search(r'\b(?:'+SCOPES[a]+r')\b',clause))
            for value,patterns in RULES[a].items():
                for pattern in patterns:
                    for m in re.finditer(r'\b(?:'+pattern+r')\b',clause):
                        before=clause[max(0,m.start()-40):m.start()]
                        if value in ['positive','negative'] and re.search(r'(?:mong|hy vọng|hi vọng|sợ|lo|chưa biết|không biết).{0,18}$',before):continue
                        if value=='positive' and re.search(r'(?:không|chưa|chẳng)\s+(?:(?:thấy|có|được|hề|biết)\s+)*$',before):continue
                        if value=='positive' and not m[0].startswith(('không','chưa')) and re.search(r'\b(?:không|chưa|chẳng)\b',m[0]):continue
                        intended_negation=m[0].startswith(('không','chẳng','chưa'))
                        if value=='negative' and not intended_negation:
                            if re.search(r'(?:không|chưa|chẳng)\s+(?:(?:bị|gây|có|hề|thấy|còn|cảm giác)\s+)*$',before):continue
                            negated_praise=re.search(r'không (?:được |hề )?(?:tốt|cẩn thận|kĩ|kỹ|hợp|hiệu quả|đủ|rẻ|kiềm dầu)',m[0])
                            if re.search(r'\b(?:không|chưa|chẳng)\b',m[0]) and not negated_praise:continue
                        if a=='skin_reaction' and value=='negative' and re.search(r'(?:dễ|hay|vốn|đang)\s+(?:bị\s+)?$',before):continue
                        hits.append({'class':value,'quote':m[0],'clause':ci,'reason':'body_predicate'})
        # Anaphoric negation referring to the immediately stated adverse baseline.
        if a=='skin_reaction' and re.search(r'dễ bị kích ứng.{0,25}?nhưng.{0,40}?(?:dùng|xài).{0,18}?không có',product_body):
            hits=[h for h in hits if h['class']!='negative'];hits.append({'class':'positive','quote':product_body,'reason':'baseline_then_explicit_absence_when_using'})
        # The value of a form field is not copied into observed-use praise.
        for name,value in fields:
            if not value:continue
            relevant=(a=='skincare_effectiveness' and name in ['công dụng','lợi ích','dưỡng ẩm','hiệu quả dưỡng ẩm','làm dịu da','làm sáng da','kiểm soát dầu','thu nhỏ lỗ chân lông','nâng tông','nâng tone']) or (a=='skincare_texture' and name in ['kết cấu','khả năng thẩm thấu','thấm nhanh','thẩm thấu']) or (a=='smell' and name in ['mùi hương','hương thơm','mùi thơm'])
            if not relevant:continue
            if a=='skincare_effectiveness' and not re.search(r'dưỡng|ẩm|sáng|trắng|mụn|thâm|nám|nắng|tone|tông|phục hồi|làm sạch|đều màu|đẹp da|tác dụng|hiệu quả|tốt|ok|ổn|chưa|không biết',value):continue
            if a=='smell' and re.search(r'kem|serum|thấm|dưỡng|fake|hàng',value):continue # misfilled field, not scent evidence
            fieldhits=[]
            for sentiment,patterns in RULES[a].items():
                fieldtext=(('mùi' if a=='smell' else name)+': '+value)
                for pat in patterns:
                    for m in re.finditer(r'\b(?:'+pat+r')\b',fieldtext):
                        # Bare efficacy nouns in metadata remain descriptive.
                        if a=='skincare_effectiveness' and sentiment=='positive' and not re.search(r'tốt|ổn|ok|hiệu quả|tuyệt|đỉnh|thích',value):continue
                        if sentiment=='negative' and re.search(r'không (?:có |bị |gây )?(?:mùi|hắc|hôi)',fieldtext) and a=='smell':continue
                        fieldhits.append({'class':sentiment,'quote':m[0],'reason':'explicit_field_evaluation'})
            flabel,_=choose(fieldhits)
            if re.search(r'chưa|không biết|không rõ',value):flabel='neutral';fieldhits=[]
            if a=='skincare_effectiveness' and name in ['dưỡng ẩm','hiệu quả dưỡng ẩm','làm dịu da','làm dịu'] and re.match(r'(?:khá |rất |cực kì )?(?:tốt|cao|ổn|ok|[7-9]/10|10/10)',value):
                flabel='positive';fieldhits=[{'class':'positive','quote':name+': '+value,'reason':'explicit_effect_field_evaluation'}]
            if flabel in ['positive','negative']:hits+=fieldhits
            else:hits.append({'class':'neutral','quote':name+': '+value,'reason':'descriptive_or_pending_field'})
            scope=True
        if a=='skin_suitability' and re.search(r'(?:mong|hy vọng|hi vọng|chưa biết|không biết).{0,20}?hợp',working):
            if not any(h['class'] in ['positive','negative'] for h in hits):hits.append({'class':'neutral','quote':working,'reason':'pending_suitability'})
        if a=='skincare_effectiveness' and re.search(r'chưa (?:dùng|sử dụng|xài|thử)',body):
            if any(h['class'] in ['positive','negative'] and h['reason']=='body_predicate' for h in hits):
                label,reason='uncertain','mixed_use_timeline'
            else:label,reason='neutral','not_used_or_pending_effect'
        else:
            label,reason=choose(hits)
            if label is None:label,reason=('uncertain','scope_without_clear_context') if scope else ('not_mentioned','no_aspect_evidence')
        if ambiguous_ref and a in ASPECTS[:5]:label,reason='uncertain','multiple_product_reference'
        if a=='packing' and not hits and re.search(r'(?:seal|bóc|nắp|vòi|thiết kế)',body):
            if re.search(r'(?:nhận hàng|khui|mở hộp).{0,35}?(?:bóc|mở|seal|dơ)',body):label,reason='uncertain','product_package_vs_shipping_integrity'
        if qc:label,reason='uncertain','content_qc_pending'
        labels[a]=label;evidence[a]={'decision':reason,'hits':hits[:8]}
    return {**row,'labels':labels,'r8_fields':fields,'r8_body':body,'r8_evidence':evidence,'content_qc_r8':qc,
        'excluded_pending_content_review':bool(qc),'reviewed':False,'gold':False,'eligible_for_training':False,
        'label_origin':'clause_scoped_rules_and_assistant_development_audit_not_gold','status':'r8_context_draft_pending_quality_gate'}

def main():
    if OUT.exists():raise FileExistsError('Preserve revisions')
    source=[json.loads(l) for l in SOURCE.read_text(encoding='utf-8').splitlines()]
    audits=[json.loads(l) for l in AUDIT.read_text(encoding='utf-8').splitlines()]
    fresh_dir=ROOT/'data/processed/skincare_15000_context_r8_20261025'
    if (fresh_dir/'fresh_audit_decisions.json').exists():
        fresh_decisions=json.loads((fresh_dir/'fresh_audit_decisions.json').read_text(encoding='utf-8'))
        fresh_rows=[json.loads(l) for l in (fresh_dir/'fresh_audit_100.jsonl').read_text(encoding='utf-8').splitlines()]
        codes=fresh_decisions['codes_1_to_50']+fresh_decisions['codes_51_to_100']
        assert len(codes)==len(fresh_rows)==100
        for n,(r,c) in enumerate(zip(fresh_rows,codes),1):
            audits.append({**r,'audit_labels':dict(zip(ASPECTS,[fresh_decisions['codebook'][v] for v in c])),
                'audit_content_qc':n in fresh_decisions['content_review_numbers'],
                'audit_note':fresh_decisions['notes'].get(str(n),'Assistant directly inspected complete fresh r8 review; now development feedback, not an independent test.')})
    reviewed={r['pilot_id']:r for r in audits}
    output=[]
    for r in source:
        new=repair(r)
        if r['pilot_id'] in reviewed:
            audit=reviewed[r['pilot_id']]
            assert r['text_hash']==audit['text_hash'] and r['content']==audit['content']
            new['labels']=audit['audit_labels']
            new['assistant_development_review']={'note':audit['audit_note'],'independent_human_gold':False}
            if audit['audit_content_qc']:
                new['content_qc_r8']={**new['content_qc_r8'],'assistant_content_review':audit['audit_note']}
                new['excluded_pending_content_review']=True
        new['r8_changes']={a:{'before':r['labels'][a],'after':new['labels'][a]} for a in ASPECTS if r['labels'][a]!=new['labels'][a]}
        new['inspection_codes']={a:(['not_mentioned','negative','neutral','positive'].index(v) if v!='uncertain' and not new['excluded_pending_content_review'] else -100) for a,v in new['labels'].items()}
        output.append(new)
    OUT.mkdir(parents=True)
    def lines(name,rows):(OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    lines('context_15000.jsonl',output)
    lines('content_quarantine.jsonl',[r for r in output if r['excluded_pending_content_review']])
    lines('cell_review_queue.jsonl',[r for r in output if not r['excluded_pending_content_review'] and 'uncertain' in r['labels'].values()])
    lines('non_quarantined_candidates.jsonl',[r for r in output if not r['excluded_pending_content_review']])
    # New audit explicitly excludes all 348 development reviews used for repairs.
    pool=[r for r in output if r['pilot_id'] not in reviewed and not r['excluded_pending_content_review']]
    sample=random.Random(20261027).sample(pool,50)
    for i,r in enumerate(sample,1):r['new_audit_number']=i
    lines('fresh_audit_50.jsonl',sample)
    report={'rows':len(output),'content_quarantine_rows':sum(r['excluded_pending_content_review'] for r in output),
        'non_quarantined_rows':sum(not r['excluded_pending_content_review'] for r in output),
        'non_quarantined_rows_with_masked_cells':sum(not r['excluded_pending_content_review'] and 'uncertain' in r['labels'].values() for r in output),
        'changed_cells':sum(len(r['r8_changes']) for r in output),'development_audit_rows_applied':len(reviewed),
        'fresh_audit_rows':50,'fresh_audit_seed':20261027,'fresh_audit_disjoint_from_development':True,
        'distribution':{a:dict(Counter(r['labels'][a] for r in output if not r['excluded_pending_content_review'])) for a in ASPECTS},
        'source_sha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'quality_gate':'PENDING_FRESH_AUDIT','snapshot_20000_frozen':False,'training_started':False,
        'limitations':['Rules and same-assistant development labels are not independent gold.',
          'Content flags quarantine for review, not a claim that every flagged row is spam.',
          'Unknown cells remain uncertain/-100; no replacements were selected.',
          'No original review, checkpoint, validation/test or prior revision was overwritten.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({k:v for k,v in report.items() if k!='distribution'},ensure_ascii=False,indent=2))

if __name__=='__main__':main()
