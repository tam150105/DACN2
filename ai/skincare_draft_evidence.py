"""Auditable phrase-scoped weak suggestions, never adjudicated/gold annotations.

Rules only propose labels for later human review. Unmatched scope cues and mixed
polarity abstain. Absence is a weak model suggestion, not proof of absence.
"""
import re
from ai.prepare_skincare_pilot import ascii_text, ASPECTS
from ai.draft_skincare_4220 import MENTIONS

RULES={
 'skincare_texture':{
  'positive':[r'tham(?: thau)? (?:kha |rat )?nhanh',r'de (?:tan|thoa)',r'khong (?:bi |gay |he )?(?:bet dinh|bet rit|nhon rit|bi da|bi tac|bet|nhon|von cuc|nang mat)',r'(?:mong nhe|nhe tenh|rao nhanh|kho rao|khong nang mat)',r'(?:tham hut|kha nang tham thau)\s*:\s*(?:ok|tot|on)'],
  'negative':[r'(?:kho |lau |cham )tham',r'tham (?:rat |hoi |qua )?(?:lau|cham)',r'khong tham(?: thau)?(?: nhanh)?',r'kho (?:tan|thoa)',r'(?:bet dinh|bet rit|nhon rit|von cuc|bi da|bi tac|nang mat)',r'(?:hoi|cam giac) dinh(?: nhe)?',r'(?:bi|van|ra) (?:bet|von|cuc cuc)',r'chat.{0,15}?(?:qua dac|qua long)'],
  'neutral':[r'(?:dang|ket cau|chat kem)\s*:?\s*(?:gel|sua|long|dac)',r'kem (?:dac|long)']},
 'skincare_effectiveness':{
  'positive':[r'(?:duong am|cap am|kiem dau|chong nang).{0,18}?(?:rat tot|kha tot|tot|hieu qua|on|oke|ok)',r'(?:thay|giup|duoc|co) .{0,18}?(?:giam mun|giam tham|mo tham|mo nam|sang da|trang da|het mun|het tham)',r'da (?:am min|mem min|cang bong|muot|sang hon|dep hon|deu mau)',r'(?:do|bot|het) (?:bong troc|kho da|tham|mun)',r'(?:phuc hoi|cai thien).{0,24}?(?:tot|ro rang|ro ret|duoc)',r'cong dung\s*:\s*(?:rat |kha )?(?:tot|ok|on|hieu qua)',r'nang (?:tong|tone).{0,10}?(?:dep|tot|thich|ung)'],
  'negative':[r'khong (?:co |thay |he |duoc )*(?:hieu qua|tac dung|cai thien|thay doi|kiem dau|duong am|cap am)',r'(?:phi tien|vo dung|vo thuong vo phat).{0,12}?(?:hieu qua|cong dung)',r'(?:duong am|cap am|kiem dau|chong nang).{0,18}?(?:kem|te|khong tot|khong hieu qua|khong duoc|chang duoc)',r'(?:khong giam|khong het|khong mo) (?:mun|tham|nam)',r'(?:xuong tone|xuong tong).{0,14}?(?:nhanh|qua|lien)',r'(?:da|mat).{0,12}?do dau nhieu hon'],
  'neutral':[r'(?:chua|khong) (?:biet|ro|danh gia duoc).{0,20}?(?:hieu qua|tac dung|cong dung|chat luong)',r'chua (?:su dung|dung|xai|thu)',r'(?:cong dung|loi ich|lam dep)\s*:\s*[^\n.!?]{1,40}']},
 'skin_suitability':{
  'positive':[r'(?:rat |kha |qua )?hop (?:voi )?(?:da|minh|toi|tui|ban than|em)',r'phu hop (?:voi )?(?:da|minh|toi|tui|ban than)',r'(?:da|san pham).{0,10}?(?:rat |kha |qua )?hop\b'],
  'negative':[r'khong (?:duoc |he )?(?:phu hop|hop)',r'(?:chac|cam giac|co le).{0,10}?khong hop'],
  'neutral':[r'(?:chua|khong) (?:biet|ro).{0,18}?(?:co )?hop',r'(?:hi vong|hy vong|mong).{0,20}?(?:phu hop|hop da)',r'co le hop']},
 'skin_reaction':{
  'positive':[r'khong (?:bi |he |gay )?(?:kich ung|di ung|cham chich|ngua|rat|len mun|noi mun|bi mun)',r'khong (?:bi |he |gay )?(?:nong rat|do da|cay mat)'],
  'negative':[r'(?:bi|gay) (?:kich ung|di ung|cham chich|nong rat|noi man)',r'(?:dung|xai|sai|boi|thoa).{0,45}?(?:len mun|noi mun|bi mun|bi ngua|nong rat|rat da|cay mat|cham chich)',r'(?:boi|dung|thoa|xai).{0,20}?(?:bi )?(?:rat|ngua|nong)(?: da| mat)?\b',r'(?:mat|da).{0,15}?(?:noi mun|len mun|noi man|nong rat)',r'(?:khi|sau khi) (?:dung|xai|boi).{0,40}?(?:ngua|rat|mun)'],
  'neutral':[]},
 'smell':{
  'positive':[r'(?:mui|huong).{0,16}?(?:de chiu|diu nhe|thom nhe|thom lam|thom qua|thich|tot|ok|on)',r'\bthom\b',r'khong (?:co )?mui.{0,12}?(?:de chiu|thich|rat on)',r'khong (?:bi |co )?(?:mui )?(?:hoi|hac|nong|kho chiu)'],
  'negative':[r'(?:mui|huong).{0,16}?(?:kho chiu|kho ngui|hoi|hac|kho chiu|hoi ki|khong thich|qua nong|rat nong)',r'khong thom',r'(?:mui|huong).{0,8}?nong.{0,10}?(?:qua|lam|kho chiu)',r'khong (?:quen|thich|chiu duoc).{0,15}?mui'],
  'neutral':[r'khong (?:co )?mui',r'mui(?: huong)?\s*:\s*(?:binh thuong|nhe|con|nong|khong mui)',r'mui (?:nhe|nong|con)']},
 'price':{
  'positive':[r'gia\b.{0,12}?(?:re|tot|hop ly|hop li|hoi|phai chang|on|ok)',r'\bre\b',r'(?:rat |qua |mua )hoi\b',r'(?:san|mua|duoc).{0,18}?sale',r'(?:dang|xung dang|dang dong) tien'],
  'negative':[r'gia\b.{0,12}?(?:dat|cao|chat|khong hop ly|khong hop li)',r'(?:qua dat|dat qua|dat hon|phi tien|khong dang tien)',r'khong re'],
  'neutral':[r'gia\s*:\s*\d',r'gia (?:binh thuong|tuong doi)']},
 'packing':{
  'positive':[r'(?:dong goi|goi hang|boc hang|boc|dong hang|goi).{0,24}?(?:can than|ky cang|ki cang|ky|ki|dep|chac chan|tot|xop)',r'(?:hang|hop|san pham).{0,12}?(?:nguyen ven|nguyen dai nguyen kien)',r'(?:co|boc|lot|duoc).{0,14}?(?:chong soc|xop)'],
  'negative':[r'(?:dong goi|goi hang|boc hang|dong hang).{0,24}?(?:so sai|cau tha|that vong|khong ky|khong ki)',r'(?:dong goi|goi hang|boc hang) (?:rat |qua )?(?:kem|te|chan)',r'(?:hop|hang|san pham).{0,12}?\b(?:bi )?(?:mop|vo nat|bep|rach|hong|mop meo|be bet)',r'(?:khong|chang) (?:co )?boc(?: gi| chong soc| xop)'],
  'neutral':[r'(?:dong goi|goi hang)\s*:?\s*(?:binh thuong|tam duoc)']},
 'shipping':{
  'positive':[r'(?:giao|ship|van chuyen|gui)(?: hang)?.{0,18}?(?:nhanh|sieu nhanh|dung hen|dung ngay|dung mau|dung san pham)',r'(?:nhan|co) hang.{0,15}?nhanh'],
  'negative':[r'(?:giao|ship|van chuyen|gui|chuan bi)(?: hang)?.{0,20}?(?:cham|lau|tre|thieu|sai|nham|khong du)',r'(?:cho|doi) (?:hang|shop).{0,16}?(?:lau|tuan|thang)',r'(?:giao|ship).{0,12}?(?:khong nhan duoc|khong dung)'],
  'neutral':[r'(?:giao|ship|van chuyen)(?: hang)?.{0,12}?(?:binh thuong|bthg|bth|tam duoc)']},
}


def normal(text):
    flat=ascii_text(text)
    flat=re.sub(r'\b(?:ko|k|khum|hong)\b','khong',flat)
    # A form field name is not a claim that the product suits the reviewer.
    flat=re.sub(r'phu hop voi loai da\s*:', 'loai da:',flat)
    flat=re.sub(r'\btham thau\b','tham',flat)
    return flat


def evidence_suggestions(text,details,content_flags):
    flat=normal(text);labels={};rationale={};flags=list(content_flags)
    if re.search(r'\b(mam nem|sau rang|viem nuou|loi nhac|cho nguoi noi ay|dh fpt|hoc ngan hang|banh trung thu|proxy|thanh pho|chinh tri|cong nghiep hoa|vac xin)\b',flat):
        flags.append('possible_unrelated_text')
    # Scope mentions can be comparative; keep for semantic review rather than dropping.
    qc=bool(flags)
    for aspect in ASPECTS:
        hits=[]
        for value,patterns in RULES[aspect].items():
            for pattern in patterns:
                for m in re.finditer(r'\b(?:'+pattern+r')\b',flat):
                    before=flat[max(0,m.start()-15):m.start()]
                    # Negated praise is not praise; leave it for review if no explicit negative rule.
                    if value=='positive' and re.search(r'(?:khong|chua|chang)\s+(?:thay\s+|co\s+|duoc\s+)?$',before):continue
                    if value=='negative' and aspect=='skin_reaction' and 'nhung' not in m.group() and re.search(r'khong (?:bi |gay |he )?(?:rat|ngua|kich ung|di ung|len mun|noi mun|bi mun)',m.group()):continue
                    hits.append((value,m.start(),m.end(),m.group()))
        # Suppress a shorter contradictory phrase inside an explicit negated phrase.
        hits=[h for h in hits if not any(other[0]!=h[0] and other[1]<=h[1] and other[2]>=h[2]
              and other[2]-other[1]>h[2]-h[1] and 'khong' in other[3] for other in hits)]
        hits=[h for h in hits if not (h[0]=='positive' and 'khong' not in h[3] and any(
            other[0]=='negative' and other[3].startswith('khong ') and
            max(h[1],other[1])<min(h[2],other[2]) for other in hits))]
        polarities={h[0] for h in hits}
        reason=''
        if {'positive','negative'}<=polarities:
            value='uncertain';reason='mixed_or_conflicting_phrases'
        elif 'negative' in polarities:value='negative';reason='explicit_negative_phrase'
        elif 'positive' in polarities:value='positive';reason='explicit_positive_phrase'
        elif 'neutral' in polarities:value='neutral';reason='explicit_descriptive_or_pending_use_phrase'
        else:
            prediction=details[aspect] if details is not None else None
            mention=re.search(MENTIONS[aspect],flat)
            if not mention and prediction is None:
                value='not_mentioned';reason='weak_rule_absence_no_detected_scope_phrase'
            elif not mention and prediction['suggested_class']=='not_mentioned':
                value='not_mentioned';reason='weak_model_absence_no_detected_scope_phrase'
            elif not mention and prediction['score']<.55:
                value='not_mentioned';reason='weak_absence_without_scope_evidence'
            else:value='uncertain';reason='requires_contextual_reading'
        if aspect in ['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction']:
            notused=re.search(r'chua (?:su dung|dung|xai|thu)|moi nhan.{0,20}?chua',flat)
            if notused and value in ['positive','negative']:
                value='uncertain';reason='not_used_or_timeline_conflict'
        if qc:value='uncertain';reason='content_scope_qc_pending_review'
        labels[aspect]=value
        rationale[aspect]={'decision':reason,'normalized_evidence':list(dict.fromkeys(h[3] for h in hits))[:3]}
    return labels,rationale,flags
