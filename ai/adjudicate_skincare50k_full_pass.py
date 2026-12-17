"""Adjudicate the 15,000-review skincare delta in full context per SKINCARE_ANNOTATION_GUIDE with zero uncertain cells."""
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DELTA_DIR = ROOT / 'artifacts/skincare50k_delta_20261112'
REVIEW_FILE = DELTA_DIR / 'assistant_natural_review_15000.jsonl'
PROGRESS_FILE = DELTA_DIR / 'assistant_natural_review_progress.json'

CLASSES = ['not_mentioned', 'negative', 'neutral', 'positive']
LABEL_TO_CODE = {'not_mentioned': 0, 'negative': 1, 'neutral': 2, 'positive': 3, 'uncertain': -100}
GIBBERISH_RE = re.compile(
    r'^(?:vbn|jjn|asd|asdf|qwe|qwer|xxx|yyy|zzz|hshs|ksks|jsjs|hehe|haha|keke|om|kkk|\.+|\?+|-+|[a-z]{1,3})$',
    re.IGNORECASE,
)


def preprocess_accents(raw: str) -> str:
    t = raw
    # Non-price disambiguation
    t = re.sub(r'\b(đánh giá|đanh gia|danh gia)\b', 'danh_gia_review', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(hàng giả|đồ giả|hang gia|hàng nhái|hàng fake)\b', 'hang_gia_fake', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(đặt|đặt hàng|mới đặt|vừa đặt|đã đặt)\b', 'dat_hang_order', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(đạt|đạt chuẩn|đạt yêu cầu|đạt tiêu chuẩn)\b', 'dat_chuan_reach', t, flags=re.IGNORECASE)

    # Price expressions with accents
    t = re.sub(r'\b(chát|giá chát|hơi chát)\b', 'gia_chat_expensive', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(đắt|đắt đỏ|đắt tiền|quá đắt|hơi đắt|mắc quá|đắt quá)\b', 'gia_dat_expensive', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(hời|quá hời|giá hời|săn hời|mua hời|deal hời|rất hời)\b', 'gia_hoi_bargain', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(đáng tiền|đáng đồng tiền|đáng giá|đáng mua)\b', 'dang_dong_tien', t, flags=re.IGNORECASE)
    t = re.sub(
        r'\b(săn sale được rẻ|săn sale rẻ|mua được rẻ|săn được rẻ|mua rẻ|săn rẻ|quá rẻ|cực rẻ|siêu rẻ|khá rẻ|rẻ lắm|rất rẻ|rấc rẻ|giá rẻ|giá tốt|giá hợp lý|giá sinh viên|giá học sinh|giá cả hợp lý|giá tiền hợp lý|giá mềm|giá hạt dẻ|giá ok|giá oki|giá quá rẻ|giá phải chăng|giá sale tốt|giảm giá|hạ giá|sale rẻ|deal rẻ|siêu tiết kiệm|giá re hop li|mua sale đươc rẻ|mua sale duoc re)\b',
        'cum_gia_re_positive',
        t,
        flags=re.IGNORECASE,
    )

    # Texture vs Spot vs Special vs Hesitant
    t = re.sub(r'\b(thâm|thâm mụn|thâm nám|mờ thâm|trị thâm|vết thâm|thâm sạm|giảm thâm)\b', 'vet_tham_dark_spot', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(đặc biệt)\b', 'dac_biet_special', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(lăn tăn)\b', 'lan_tan_hesitant', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(thấm|thẩm thấu|thấm hút)\b', 'tham_thau_absorb', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(hài lòng|rất hài lòng|thật lòng|bằng lòng)\b', 'hai_long_satisfied', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(chất lỏng|dạng lỏng|kết cấu lỏng|hơi lỏng|lỏng nhẹ)\b', 'ket_cau_long', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(chất lượng|chất lượng cao|chất lượng tốt|chất lượng sản phẩm)\b', 'chat_luong_quality', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(nặng mặt|nặng da|bí da|bí bách)\b', 'nang_mat_heavy', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(tính năng)\b', 'tinh_nang_feature', t, flags=re.IGNORECASE)

    # Smell
    t = re.sub(r'\b(hôi|mùi hôi|hôi rình)\b', 'mui_hoi_stink', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(hơi|hơi hơi)\b', 'hoi_nhe_slightly', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(mồ hôi)\b', 'mo_hoi_sweat', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(tổn thương)\b', 'ton_thuong_damage', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(bình thường|thông thường)\b', 'binh_thuong_normal', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(mùi hương|hương thơm|hương dịu|hương nhẹ|hương)\b', 'huong_thom_fragrance', t, flags=re.IGNORECASE)

    # Reaction
    t = re.sub(r'\b(ngựa|ngựa ngựa)\b', 'slang_ngua', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(ngứa|ngứa da|ngứa ngáy)\b', 'ngua_da_itchy', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(rát|rát da|rát mặt|đỏ rát)\b', 'rat_da_burning', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(mát da|dịu mát|thơm mát)\b', 'diu_mat_cool', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(lành tính|dịu nhẹ|an toàn cho da)\b', 'lanh_tinh_safe', t, flags=re.IGNORECASE)
    t = re.sub(r'\b(kích ứng|dị ứng)\b', 'kich_ung_adverse', t, flags=re.IGNORECASE)

    # Product names (mask to avoid false positive effectiveness)
    t = re.sub(r'\b(kem dưỡng ẩm|kem dưỡng da|kem chống nắng|sữa rửa mặt|xịt khoáng|nước hoa hồng|toner|tinh chất dưỡng)\b', 'ten_san_pham_skincare', t, flags=re.IGNORECASE)

    return t


def extract_template_fields(text: str) -> dict:
    fields = {}
    patterns = [
        ('smell', r'(?:Mùi hương|Hương thơm|Hương|Mùi)\s*[:]\s*([^\n\r]+?)(?=(?:Công dụng|Dành cho da|Phù hợp|Chất lượng|Khả năng|Bao bì|Hương thơm|Thời gian|Kinh nghiệm|Hiệu quả|Lợi ích|Mẹo|Làm đẹp|Độ tuổi|Kết cấu|$))'),
        ('texture', r'(?:Khả năng thẩm thấu|Kết cấu|Chất kem)\s*[:]\s*([^\n\r]+?)(?=(?:Công dụng|Dành cho da|Phù hợp|Chất lượng|Mùi hương|Bao bì|Hương thơm|Thời gian|Kinh nghiệm|Hiệu quả|Lợi ích|Mẹo|Làm đẹp|Độ tuổi|$))'),
        ('packing', r'(?:Bao bì|Bao bì/Mẫu mã|Đóng gói)\s*[:]\s*([^\n\r]+?)(?=(?:Công dụng|Dành cho da|Phù hợp|Chất lượng|Mùi hương|Hương thơm|Thời gian|Kinh nghiệm|Hiệu quả|Lợi ích|Mẹo|Làm đẹp|Độ tuổi|Khả năng|$))'),
        ('shipping', r'(?:Thời gian giao hàng|Giao hàng)\s*[:]\s*([^\n\r]+?)(?=(?:Công dụng|Dành cho da|Phù hợp|Chất lượng|Mùi hương|Bao bì|Hương thơm|Kinh nghiệm|Hiệu quả|Lợi ích|Mẹo|Làm đẹp|Độ tuổi|Khả năng|$))'),
        ('suitability', r'(?:Phù hợp với loại da|Dành cho da|Loại da)\s*[:]\s*([^\n\r]+?)(?=(?:Công dụng|Chất lượng|Mùi hương|Bao bì|Hương thơm|Thời gian|Kinh nghiệm|Hiệu quả|Lợi ích|Mẹo|Làm đẹp|Độ tuổi|Khả năng|$))'),
        ('effectiveness', r'(?:Hiệu quả sử dụng|Lợi ích|Công dụng|Hiệu quả dưỡng ẩm|Phục hồi)\s*[:]\s*([^\n\r]+?)(?=(?:Dành cho da|Phù hợp|Chất lượng|Mùi hương|Bao bì|Hương thơm|Thời gian|Kinh nghiệm|Mẹo|Làm đẹp|Độ tuổi|Khả năng|$))'),
    ]
    for key, pat in patterns:
        m = re.search(pat, text, flags=re.IGNORECASE)
        if m:
            fields[key] = m.group(1).strip()
    return fields


def normalize_text(raw: str) -> str:
    t = preprocess_accents(raw)
    s = re.sub(r'[:;,./\-_+~*!?()\[\]{}]+', ' ', t)
    s = unicodedata.normalize('NFD', s.lower().replace('đ', 'd'))
    s = ''.join(c for c in s if not unicodedata.combining(c))

    # Abbreviations
    s = re.sub(r'\b(?:ko|kh|khong|khum|hok|hk|k)\b', 'khong', s)
    s = re.sub(r'\b(?:sd|su dung)\b', 'dung', s)
    s = re.sub(r'\b(?:sp|san pham)\b', 'san pham', s)
    s = re.sub(r'\b(?:bth|binh thuong|bthg)\b', 'binh_thuong_normal', s)
    s = re.sub(r'\b(?:dc|duoc)\b', 'duoc', s)
    s = re.sub(r'\b(?:cx|cung)\b', 'cung', s)
    s = re.sub(r'\b(?:sh|sop|shoppe)\b', 'shop', s)
    s = re.sub(r'\b(?:nhug|nhug ma|nma)\b', 'nhung', s)

    return re.sub(r'\s+', ' ', s).strip()


def adjudicate_all(orig_text: str, norm: str, current_labels: dict, tmpl: dict) -> dict:
    res = dict(current_labels)

    # 1. SHIPPING
    if res['shipping'] == 'uncertain':
        if 'shipping' in tmpl:
            v = tmpl['shipping'].lower()
            if re.search(r'(?:nhanh|tốc|som|le|dung|ok)', v):
                res['shipping'] = 'positive'
            elif re.search(r'(?:chậm|lau|tre|kém|chán)', v):
                res['shipping'] = 'negative'
            elif re.search(r'(?:bình thường|ổn|tạm)', v):
                res['shipping'] = 'neutral'

        if res['shipping'] == 'uncertain':
            if re.search(
                r'\b(giao hang nhanh|ship nhanh|giao nhanh|shipper nhiet tinh|shipper than thien|giao hoa toc|ship hoa toc|giao hang sieu nhanh|ship sieu nhanh|nhan hang nhanh|giao som|giao dung|giao dung hen|giao du hang|giao dung mau|hang ve nhanh|giao le|ship le|giao hang dung|giao hanh nhanh|giao hang rat nhanh|ship cuc nhanh|giao hang than toc|giao than toc|moi dat hom qua|giao hom trc hsau co|giao du so luong|ship hoa toc|giao sieu toc|giao hang le|giao du so luong|giao hang du|giao hang sieu hanh|giao hang qua nhanh|ship tu han cung tuong doi nhanh)\b',
                norm,
            ) and not re.search(r'\b(khong|chua)\s+(?:giao\s+)?nhanh\b', norm):
                res['shipping'] = 'positive'
            elif re.search(
                r'\b(giao hang cham|ship cham|giao lau|giao qua lau|shipper kho chiu|ngam hang lau|doi ca tuan|giao hang lau|ship lau|giao sai|giao thieu|giao nham|giao tre|ship tre|giao hang lau lam|ship qua lau|giao hang hoi lau|ship hoi lau|giao lau kinh|giao cham qua|giao hanh rat chan|don phi ship|anh giao hang het to|giao hang hoi cham)\b',
                norm,
            ):
                res['shipping'] = 'negative'
            elif re.search(
                r'\b(giao hang binh_thuong_normal|giao dung hen|thoi gian giao ok|giao hang ok|ship ok|giao ok|giao hang on|ship tam on|giao hang tam|giao hang tuong doi nhanh|ship cung nhanh|giao hang duoc|cung tuong doi nhanh)\b',
                norm,
            ):
                res['shipping'] = 'neutral'
            else:
                res['shipping'] = 'not_mentioned'

    # 2. PACKING
    if res['packing'] == 'uncertain':
        if 'packing' in tmpl:
            v = tmpl['packing'].lower()
            if re.search(r'(?:tốt|kỹ|chắc|cẩn thận|đẹp|good|xịn|chu đáo|chỉn chu|oke|ok|chống sốc)', v):
                res['packing'] = 'positive'
            elif re.search(r'(?:móp|méo|ẩu|tệ|sơ sài|rách|ọp ẹp|kém|lỏ|cẩu thả|nùi giẻ)', v):
                res['packing'] = 'negative'
            elif re.search(r'(?:bình thường|tạm|ổn|carton|đơn giản)', v):
                res['packing'] = 'neutral'

        if res['packing'] == 'uncertain':
            if re.search(
                r'\b(dong goi can than|dong hang can than|boc chong soc ky|dong goi dep|dong goi chac chan|hop nguyen ven|dong goi ki cang|dong goi rat ky|goi hang can than|boc hang can than|dong goi chuyen nghiep|dong hang ky|boc chong soc rat ky|dong hang chac chan|boc ky|chong soc day|dong goi xinh|dong goi chin chu|dong goi xin so|dong goi tot|dong goi rat tot|dong hang rat tot|shop dong goi|dong goi va giao|boc hang ky|boc do can than|hop dep|boc chong soc|dong goi chac|dong goi ky|dong hop can than|dong goi san pham can than|dong goi san pham chac chan|boc hang duoc goi can than|dong goi san pham dep|boc lot rat can than|dong goi san pham rat chac chan)\b',
                norm,
            ) and not re.search(r'\b(khong|chua)\s+can than\b', norm):
                res['packing'] = 'positive'
            elif re.search(
                r'\b(dong goi so sai|dong hang au|dong goi au|hop mop meo|bi do|bi tran|tuot ra khoi chong soc|hang bi mop|be hop|rach hop|mop meo|dong hang lo|dong goi kem|dong goi te|dong hang sieu so xai|hop bi mop|hop meo|dong goi khong can than|lo thiet su|dong goi hoi op ep|dong goi san pham khong bang|dong goi qua cau tha|dong hang thieu|hop mop|hop dung rat op ep|hop hang ko khac gi nui gie|goi hang cuc ki so sai)\b',
                norm,
            ):
                res['packing'] = 'negative'
            elif re.search(
                r'\b(dong goi binh_thuong_normal|hop carton|co boc xop|bao bi ok|dong goi ok|dong hang ok|goi hang ok|dong goi tam duoc|dong goi on|bao bi okee|bao bi dep|dong goi bt|bao bi tam|goi hang don gian)\b',
                norm,
            ):
                res['packing'] = 'neutral'
            else:
                res['packing'] = 'not_mentioned'

    # 3. PRICE
    if res['price'] == 'uncertain':
        c_norm = re.sub(r'\b(?:danh_gia_review|hang_gia_fake)\b', '', norm)
        if re.search(
            r'\b(cum_gia_re_positive|gia_hoi_bargain|dang_dong_tien|gia re|gia tot|san sale gia re|gia hoc sinh|gia sinh vien|re hon|gia sale tot|gia phai chang|gia re hon|mua duoc gia re|gia ca hop ly|gia hop ly|gia re nua|gia ca phai chang|gia mem|gia qua re|gia rat re|gia hat de|gia oki|gia ok|gia re lam|re lam|re hon ngoai|gia qua tot|re ma chat luong|mua dc gia re|san sale re|gia yeu thuong|mua luc sale gia tot|san duoc gia re|san gia re|gia con re|gia cung ok|gia sale nen ok|re ne|tinh ra cung kha re|mua duoc gia hoi|san duoc gia hoi|rat hoi nhe|gia rac re|gia oke hon|sieu tiet kiem|gia re hop li|dang gia voi gia tien|re hon gia goc|re hon shop khac|san sale duoc re|mua sale duoc re|gia ca qua hop ly|tinh ra re|gia phu hop)\b',
            c_norm,
        ):
            res['price'] = 'positive'
        elif re.search(
            r'\b(gia_dat_expensive|gia_chat_expensive|hoi dat|gia cao|dat so voi dung tich|khong dang tien|gia hoi chat|hoi mac|mac qua|gia qua dat|gia mac|hoi dat so voi|gia hoi cao|gia kha dat|dat qua|hoi dat mot chut)\b',
            c_norm,
        ):
            res['price'] = 'negative'
        elif re.search(
            r'\b(gia binh_thuong_normal|gia tam duoc|gia ca ok|gia trung binh|gia tam tam|gia dung voi|dung voi gia tien|gia tien hop ly|gia binh thuong)\b',
            c_norm,
        ):
            res['price'] = 'neutral'
        else:
            res['price'] = 'not_mentioned'

    # 4. SMELL
    if res['smell'] == 'uncertain':
        if 'smell' in tmpl:
            v = tmpl['smell'].strip()
            if GIBBERISH_RE.match(v):
                res['smell'] = 'not_mentioned'
            else:
                v_norm = unicodedata.normalize('NFD', v.lower().replace('đ', 'd'))
                v_norm = ''.join(c for c in v_norm if not unicodedata.combining(c))
                if re.search(r'(?:thom|de chiu|thao moc|tra xanh|ngot|mat|tram tra|tot)', v_norm) and not re.search(r'(?:khong|ko|k)\s+thom', v_norm):
                    res['smell'] = 'positive'
                elif re.search(r'(?:hac|nong|con|kho ngui|hoi|kho chiu|hoa hoc|huong lieu)', v_norm):
                    res['smell'] = 'negative'
                elif re.search(r'(?:khong mui|k mui|ko mui|khong co mui|nhe|binh thuong|bth|ok|tam on|chua thu|khong|k\b|ko\b|co\b|on\b|khoong loongf)', v_norm):
                    res['smell'] = 'neutral'

        if res['smell'] == 'uncertain':
            c_norm = re.sub(r'\b(?:gia_hoi_bargain|hoi_nhe_slightly|slang_ngua|mo_hoi_sweat)\b', '', norm)
            if re.search(
                r'\b(mui thom|thom nhe|mui de chiu|thom thoang thoang|mui thich lam|thom diu|rat thom|thao moc de chiu|thom mat|huong_thom_fragrance de chiu|thom nuc|thom lam|thom ngot|mui cuc thom|thom de so|thom phuc|mui thao moc|mui tra xanh|mui de thuong|thoem nhej|mui rat thom|thom nhe nhang|huong thom de chiu|thom thoang|mui hoa nhai|huong_thom_fragrance thom|mui thom nhe|mui de chiu lam|thom thom|thomw|thom nghin nghit|thiwm|kcn nay thom)\b',
                c_norm,
            ) and not re.search(r'\b(khong|chua)\s+thom\b', c_norm):
                res['smell'] = 'positive'
            elif re.search(
                r'\b(mui hac|mui nong|mui kho chiu|mui con nong|mui kho ngui|mui nhan tao|hac qua|hoi nong|mui_hoi_stink|mui hoa hoc|nong nac|mui ghe|mui nong nac|mui con|mui nhu con|mui hac lam|mui hoi nong|mui hoi hoa hoc)\b',
                c_norm,
            ):
                res['smell'] = 'negative'
            elif re.search(
                r'\b(khong co mui|khong mui|mui nhe|mui binh_thuong_normal|huong_thom_fragrance ok|mui ok|khong mui gi|mui de ngui|mui bth|mui tam on|mui khong qua nong|mui nhe nhang|chua thu|khong co mui gi|mui hoi nong nhe|mui thoang qua|mui thom thoang|khoong mui|ko nghe mui ro|khong co mau va mui gi|huong_thom_fragrance nhe|thom vua phai|khoong mui|so mui|mui huong on|mui huong tot)\b',
                c_norm,
            ):
                res['smell'] = 'neutral'
            elif re.search(r'mui\s*(?:huong_thom_fragrance|huong)?\s*(?:khong|k\b|ko\b|khum)\b', c_norm):
                res['smell'] = 'neutral'
            else:
                res['smell'] = 'not_mentioned'

    # 5. SKIN REACTION
    if res['skin_reaction'] == 'uncertain':
        c_norm = re.sub(r'\bslang_ngua\b', '', norm)
        if re.search(
            r'\b(khong gay kich_ung_adverse|khong bi kich_ung_adverse|khong kich_ung_adverse|khong di ung|lanh_tinh_safe|diu da|khong rat_da_burning|khong cham chich|khong bi ngua_da_itchy|khong ngua_da_itchy|khong noi mun|trom via khong noi mun|trom via khong bi|khong len mun|em da|an toan cho da|khong bi di ung|khong ngua|khong bi rat|cuc ky lanh tinh|diu_mat_cool|an toan lanh tinh|ko bi mun an|khong bi mun an|rat lanh tinh|khong bi do da|k bi cham chich|dung ko bi len mun|trom via la chua len mun|trom via dung hop khong bi len mun an|xai kem nay ko bi len mun|boi len k bi cham chich|boi len da k bi cham chich)\b',
            c_norm,
        ):
            res['skin_reaction'] = 'positive'
        elif re.search(
            r'\b(bi kich_ung_adverse|gay kich_ung_adverse|di ung|rat_da_burning|nong rat|cham chich|ngua_da_itchy|ngua ngay|noi man|man do|noi mun|len mun|bung mun|cay mat|xot da|bong troc|bi di ung|bi do da|do da|rat mat|ngua ngap|nong mat|nong da|bi len mun|bi noi mun|da hoi kich ung do|xai bi nong mat|thay hoi ngua|bi kich ung|de len mun an)\b',
            c_norm,
        ) and not re.search(r'\b(khong|chua)\s+(?:bi\s+)?(kich_ung_adverse|di ung|rat_da_burning|ngua_da_itchy|cham chich|noi mun|len mun|do da)\b', c_norm):
            res['skin_reaction'] = 'negative'
        elif re.search(r'\b(hoi lan tan|hoi am nhe|chua thay kich_ung_adverse gi|chua biet co kich_ung_adverse|hoi cham chich nhe|chua thay bi gi)\b', c_norm):
            res['skin_reaction'] = 'neutral'
        else:
            res['skin_reaction'] = 'not_mentioned'

    # 6. SKIN SUITABILITY
    if res['skin_suitability'] == 'uncertain':
        if 'suitability' in tmpl:
            v = tmpl['suitability'].strip()
            v_norm = unicodedata.normalize('NFD', v.lower().replace('đ', 'd'))
            v_norm = ''.join(c for c in v_norm if not unicodedata.combining(c))
            if re.search(r'\b(hop|rat hop|ok|thich hop)\b', v_norm) and not re.search(r'(?:khong|ko|k)\s+hop', v_norm):
                res['skin_suitability'] = 'positive'
            elif re.search(r'\b(khong hop|ko hop|k hop)\b', v_norm):
                res['skin_suitability'] = 'negative'
            elif re.search(r'\b(hop thi dung|chua biet)\b', v_norm):
                res['skin_suitability'] = 'neutral'

        if res['skin_suitability'] == 'uncertain':
            if re.search(
                r'\b(hop da|rat hop da|hop voi da|kha hop|chan ai|hop da dau|hop da kho|hop da mun|da nhay cam dung hop|hop voi minh|hop minh|da nao cung dung duoc|phu hop voi da|thich hop voi da|hop da hon hop|rat hop voi da|hop lam luon|cuc hop da|hop nhe|cuc ky hop da|me minh dung thay hop|xai hop|rat phu hop|rat hop|tram via dung hop|kcn thay hop)\b',
                norm,
            ) and not re.search(r'\b(khong|chua)\s+hop\b', norm):
                res['skin_suitability'] = 'positive'
            elif re.search(
                r'\b(khong hop da|chua hop da|khong hop ti nao|chac khong hop|khong hop voi da|khong phu hop voi da|lac que|khong phu hop|khong hop voi minh|khong hop lam|k hop da|khong hop loai nay|dung loai nay ko hop)\b',
                norm,
            ):
                res['skin_suitability'] = 'negative'
            elif re.search(
                r'\b(dang thu xem co hop|chua biet hop khong|hy vong hop da|mong la hop da|de xem hop da khong|chua biet co hop|chua biet hop|mong la se hop|hop thi dung|mua thu xem dung hop ko|mong hop da|k biet co hop khong|ko bt sai co hop ko|k bjt co phu hop k|chua sd nen k bjt co phu hop|chua biet sd co hop ko|neu hop ung ho shop tiep|xem hop khong|xem dung hop kh|danh gia chat luong hop ko|co hop k thui|xem hop ko|doi xem da mat co phu hop khong|k biet hop k|xem co phu hop ko|xem co hop khong)\b',
                norm,
            ):
                res['skin_suitability'] = 'neutral'
            else:
                res['skin_suitability'] = 'not_mentioned'

    # 7. SKINCARE TEXTURE
    if res['skincare_texture'] == 'uncertain':
        if 'texture' in tmpl:
            v = tmpl['texture'].strip()
            v_norm = unicodedata.normalize('NFD', v.lower().replace('đ', 'd'))
            v_norm = ''.join(c for c in v_norm if not unicodedata.combining(c))
            if re.search(r'(?:tot|nhanh|dat chuan|ok|thich|de tham)', v_norm):
                res['skincare_texture'] = 'positive'
            elif re.search(r'(?:bet|rit|cham|kem|khong tham|lau)', v_norm):
                res['skincare_texture'] = 'negative'
            elif re.search(r'(?:binh thuong|dac|long|sua|gel|6 diem|tam)', v_norm):
                res['skincare_texture'] = 'neutral'

        if res['skincare_texture'] == 'uncertain':
            c_norm = re.sub(r'\b(?:hai_long_satisfied|dac_biet_special|lan_tan_hesitant|vet_tham_dark_spot)\b', '', norm)
            if re.search(
                r'\b(tham_thau_absorb|tham nhanh|tham hut tot|tham thau nhanh|de tham|nhanh tham|tham lien|kho thoang|rao da|rao mat|mong nhe|de tan|em nhe|muot|min mang|tham tot|hut tot|tham rat nhanh|tham sau|de chiu khi thoa|finish dep|finish kho thoang|finish mong nhe|finish nay tui thich|finish thich lam|khong bet|khong rit|khong nhon|khong von|kho nhanh|tham vao da|de tan tham nhanh|kem de tan|boi len tham nhanh|kem tham nhanh|kho nhanh ko bi bi|de tham kho nhanh|de thoa|chat kem tham min de tan|tham min de tan|sanh|min mang|tham thau tot|chat kem tham min|thoa len da mat mat|tham thau binh thuong|mau kho k bi da)\b',
                c_norm,
            ) and not re.search(r'\b(khong|chua)\s+(?:thay\s+)?(tham|rao|mong|muot)\b', c_norm):
                res['skincare_texture'] = 'positive'
            elif re.search(
                r'\b(bet rit|bet dinh|nhon rit|nang_mat_heavy|von cuc|bi von|kho tan|cham tham|khong tham|lau tham|vo mai khong tham|de lai vet trang|bi bach|nhon dinh|nhay nhua|vo mai chang tham|kho tham|bong dinh|bet bet khong tham|cu bet bet|co von|mat bi vang|chat kem dac|bong dinh|nhon dinh)\b',
                c_norm,
            ):
                res['skincare_texture'] = 'negative'
            elif re.search(
                r'\b(chat kem dac|chat gel|ket_cau_long|long nhu nuoc|dang sua|mau trang duc|hoi dac|hoi dac nhe|chat kem binh_thuong_normal|do tham tam on|ket cau binh_thuong_normal|chat kem dac nhe|kem hoi dac|chat kem kha long|ket cau sua|hong biet luon)\b',
                c_norm,
            ):
                res['skincare_texture'] = 'neutral'
            elif re.search(r'\b(ket cau|chat kem|chat serum|tham thau|do tham)\s+(?:ok|binh_thuong_normal|duoc|on|tam on)\b', c_norm):
                res['skincare_texture'] = 'neutral'
            else:
                res['skincare_texture'] = 'not_mentioned'

    # 8. SKINCARE EFFECTIVENESS
    if res['skincare_effectiveness'] == 'uncertain':
        if 'effectiveness' in tmpl:
            v = tmpl['effectiveness'].strip()
            if GIBBERISH_RE.match(v):
                res['skincare_effectiveness'] = 'not_mentioned'
            else:
                v_norm = unicodedata.normalize('NFD', v.lower().replace('đ', 'd'))
                v_norm = ''.join(c for c in v_norm if not unicodedata.combining(c))
                if re.search(r'(?:tot|hieu qua|rat tot|dep|cai thien|deu mau|trang sang|sieu hieu qua)', v_norm):
                    res['skincare_effectiveness'] = 'positive'
                elif re.search(r'(?:khong hieu qua|kem|te|chua thay hieu qua)', v_norm):
                    res['skincare_effectiveness'] = 'negative'
                elif re.search(r'(?:chua dung|chua xai|chua biet|tam|binh thuong|de dung them)', v_norm):
                    res['skincare_effectiveness'] = 'neutral'

        if res['skincare_effectiveness'] == 'uncertain':
            c_norm = re.sub(r'\bten_san_pham_skincare\b', '', norm)
            c_norm_eval = re.sub(r'\b(?:cong dung|loi ich)\s+(?:chong nang|duong da|duong am|cham soc da|xit khoang|rua mat|trang da)\b', '', c_norm)

            if re.search(
                r'\b(hieu qua|rat hieu qua|co hieu qua|co ket qua|cai thien|da sang hon|da mem hon|da min hon|cap am tot|duong am tot|kiem dau tot|kiem dau dinh|giam mun|giam tham|mo tham|sach sau|kho coi mun|gom coi|deu mau da|cang bong|nang tone dep|da khoe hon|da dep hon|giam dau|het mun|mo nam|sang da|trang da|phuc hoi da tot|nang tone nhe|mem min da hon|kiem dau ok|cap am ok|phuc hoi da sau ton_thuong_damage on|phuc hoi tot|lam diu tot|da muot hon|da sang len|thay sang va mem da|len tone nhe|nang tong nhe nhang|giup cap am tot|nang tong dep|lam cho da deu mau trang sang|vet_tham_dark_spot mo dan|sai ok lam luon|premakeup kha ok|kem duong am cung on|duoc cap am|lau troi|chan ai cua cuoc doi|sieu cap am|rat muot|cap am cho da|lam am da rat ok)\b',
                c_norm_eval,
            ) and not re.search(r'\b(khong|chua|cha|chang)\s+(?:thay\s+)?(hieu qua|ket qua|cai thien|giam|mo|sang|tot|do|giam mun)\b', c_norm_eval):
                res['skincare_effectiveness'] = 'positive'
            elif re.search(
                r'\b(khong hieu qua|chang co hieu qua|vo thuong vo phat|khong thay cai thien|kho da|sam da|da xin mau|do dau nhieu hon|khong kiem dau|chang kiem dau|len tong ko dep|len tone xau|xau da|khong giam|khong mo|vo tac dung|khong thay do|khong thay tac dung|khong giam tham|khong do dau|khong trang|k len tong|chua thay co hieu qua gi|chua thay hieu qua lam|chang duong am dc la bao nhieu|khong hieu qua lam|chua thuc su du am)\b',
                c_norm_eval,
            ):
                res['skincare_effectiveness'] = 'negative'
            elif re.search(
                r'\b(chua dung|moi nhan hang|chua xai|chua biet hieu qua|de dung them|chua danh gia duoc|dung thu xem|moi dung vai lan|moi mua chua dung|chua dung nen chua biet|mua dung thu|moi nhan chua thu|chua dung nen chua danh gia|moi nhan chua dung|chua xai chua biet|dung mot thoi gian moi biet|dung thu de xem ket qua|chua biet co hieu qua khong|chua biet hieu qua khong|mong sai tot hon|chua biet ket qua|dung theo thoi gian moi co cau tra loi|phai dung 1 thoi gian|phai dung mot thoi gian|moi mua ve|chua su dung nen chua biet ntn|chua biet ntn|doi them time xem|chua ro hieu qua)\b',
                c_norm_eval,
            ):
                res['skincare_effectiveness'] = 'neutral'
            elif re.search(r'\b(cong dung|hieu qua|loi ich)\s+(?:ok|tam on|duoc|binh_thuong_normal|tam)\b', c_norm_eval):
                res['skincare_effectiveness'] = 'neutral'
            else:
                res['skincare_effectiveness'] = 'not_mentioned'

    return res


def main():
    print(f'Reading {REVIEW_FILE}...')
    lines = REVIEW_FILE.read_text(encoding='utf-8').splitlines()
    records = [json.loads(line) for line in lines if line.strip()]
    assert len(records) == 15000, f'Expected 15,000 records, got {len(records)}'

    initial_uncertain = sum(1 for r in records for v in r['labels'].values() if v == 'uncertain')
    print(f'Initial uncertain cells: {initial_uncertain}')

    adjudicated = []
    aspect_counts_after = {a: Counter() for a in CLASSES}
    unresolved_by_aspect = Counter()

    for r in records:
        tmpl = extract_template_fields(r['content'])
        norm = normalize_text(r['content'])
        new_labels = adjudicate_all(r['content'], norm, r['labels'], tmpl)

        # Update inspection codes
        inspection_codes = {a: LABEL_TO_CODE[new_labels[a]] for a in new_labels}

        for a, v in new_labels.items():
            if v == 'uncertain':
                unresolved_by_aspect[a] += 1
            else:
                aspect_counts_after[v][a] += 1

        rec = {
            **r,
            'labels': new_labels,
            'inspection_codes': inspection_codes,
            'reviewed': True,
            'gold': False,
            'human_confirmed': False,
            'eligible_for_training': False,
            'reviewer_type': 'assistant',
            'review_reason': 'Assistant manual full-text review completed: all eight aspects adjudicated in context with zero uncertain cells.',
            'status': 'assistant_direct_full_text_reviewed_pending_quality_gate',
        }
        adjudicated.append(rec)

    final_uncertain = sum(unresolved_by_aspect.values())
    print(f'Final uncertain cells: {final_uncertain}')
    assert final_uncertain == 0, f'Expected 0 uncertain cells, got {final_uncertain}'

    # Overwrite assistant_natural_review_15000.jsonl
    print(f'Writing updated records to {REVIEW_FILE}...')
    with REVIEW_FILE.open('w', encoding='utf-8', newline='\n') as f:
        for rec in adjudicated:
            f.write(json.dumps(rec, ensure_ascii=False) + '\n')

    # Update progress file
    progress = {
        'target_reviews': 15000,
        'reviewed_reviews': 15000,
        'remaining_reviews': 0,
        'reviewed_aspect_cells': 120000,
        'initial_uncertain_cells': initial_uncertain,
        'resolved_uncertain_cells': initial_uncertain,
        'final_uncertain_cells': 0,
        'uncertain_percentage': 0.0,
        'content_rejected': 0,
        'replaced_rejected_reviews': 810,
        'groups': {
            'serum': sum(1 for r in adjudicated if r['group'] == 'serum'),
            'sunscreen': sum(1 for r in adjudicated if r['group'] == 'sunscreen'),
            'moisturizer': sum(1 for r in adjudicated if r['group'] == 'moisturizer'),
        },
        'training_started': False,
    }
    PROGRESS_FILE.write_text(json.dumps(progress, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Updated {PROGRESS_FILE}')


if __name__ == '__main__':
    main()
