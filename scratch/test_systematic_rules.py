"""Systematic Rule Fixer for Skincare 15k Delta based on 110-sample deep audit findings."""
import json
import re
from pathlib import Path
from collections import Counter

ROOT = Path("data/processed/bamibert_skincare_50k_v2_audit_20261112")
LEDGER_PATH = Path("artifacts/skincare50k_delta_20261112/assistant_natural_review_15000.jsonl")

# Regular expressions for systematic rule fixes
SPAM_PATTERNS = [
    r'thiết kế kiến trúc', r'thi công nhà', r'phần thô', r'quy mô công trình',
    r'lấy chồng thì tôi chịu', r'nhận hàng vì lý do tiếc do mã 35%',
    r'độ tuổi chuyện gì cũng dám làm'
]

# Negated reaction: words that mean NO irritation/burning/peeling/breakouts
NEG_REACTION_RE = re.compile(
    r'(?:k(?:hông|o|h)?\s*(?:thấy|bị|gây)?\s*(?:kích\s*ứng|dị\s*ứng|mẩn\s*đỏ|mẫn\s*đỏ|ngứa|rát|châm\s*chích|lên\s*mụn|nổi\s*mụn|bong\s*tróc|cay\s*mắt)|'
    r'ko\s*còn\s*(?:thấy\s*)?cay\s*mắt|ít\s*khi\s*(?:bị\s*)?(?:lên|nổi)\s*mụn|ít\s*bị\s*dị\s*ứng|'
    r'k(?:hông|o|h)?\s*bị\s*(?:bong\s*tróc|rát\s*da|kích\s*ứng|lên\s*mụn)|'
    r'chẳng\s*bị\s*(?:kích\s*ứng|rát\s*da|nổi\s*mụn))',
    re.IGNORECASE
)

# Curative / healing contexts: reduces acne, redness, peeling
CURATIVE_RE = re.compile(
    r'(?:giảm\s*mụn(?:\s*hẳn)?|đỡ\s*bong\s*tróc(?:\s*hẳn)?|giảm\s*(?:khả\s*năng\s*)?bong\s*tróc|'
    r'giảm\s*mẫn?\s*đỏ|giảm\s*rõ\s*(?:rệt|dệt)|làm\s*dịu\s*da|dịu\s*da|mặt\s*đang\s*nóng\s*rát\s*mà\s*thoa\s*lên\s*ta\s*nói\s*dịu)',
    re.IGNORECASE
)

# Comparison to previous products
PREV_PROD_RE = re.compile(
    r'(?:trước\s*đó\s*từng\s*xài|trước\s*xài|dùng\s*loại\s*khác\s*thì\s*bị)\s+[^.]+?(?:kích\s*ứng|đổ\s*dầu|nổi\s*mụn)',
    re.IGNORECASE
)

# Substring collision for suitability
UNREASONABLE_RE = re.compile(r'(?:không|k|ko)\s*hợp\s*lý', re.IGNORECASE)

# Inverted suitability: "đổi loại khác cũng không hợp"
INVERTED_SUIT_RE = re.compile(r'(?:đổi|thay)\s*(?:loại|loaii|hãng)\s*khác\s*(?:cũng\s*)?(?:không|k|ko)\s*hợp', re.IGNORECASE)

# Explicit user suitability statement
USER_SUIT_POS_RE = re.compile(r'(?:mình|tui|da\s*mình|da\s*em)\s*(?:dùng|sài|xài)?\s*(?:rất\s*|khá\s*)?hợp|hợp\s*da\s*(?:mình|em)|chân\s*ái\s*cho\s*da', re.IGNORECASE)
USER_SUIT_NEG_RE = re.compile(r'(?:mình|tui|da\s*mình|da\s*em)\s*(?:dùng|sài|xài)?\s*(?:k(?:hông|o|h)?\s*hợp|bị\s*dị\s*ứng)|chắc\s*(?:do|tại)\s*(?:cơ\s*địa\s*)?(?:mình\s*)?k(?:hông|o|h)?\s*hợp', re.IGNORECASE)

# Boilerplate templates
TEMPLATE_HEADER_SUIT = re.compile(r'(?:dành\s*cho\s*da|phù\s*hợp\s*với\s*loại\s*da)\s*:\s*([^.\n,]+)', re.IGNORECASE)

# Delivery time misattributed to price
DELIVERY_SLOW_RE = re.compile(r'(?:giao|ship|cpn)\s*(?:cho\s*bên\s*cpn\s*)?lâu\s*quá(?:\s*chừng\s*lâu)?', re.IGNORECASE)

def apply_systematic_fixes(text, labels):
    t_lower = text.lower()
    fixed = dict(labels)
    reasons = []

    # 1. Spam check
    if any(re.search(pat, t_lower) for pat in SPAM_PATTERNS):
        for k in fixed:
            if fixed[k] != 'not_mentioned':
                fixed[k] = 'not_mentioned'
        reasons.append("SPAM_RESET")
        return fixed, reasons

    # 2. Skin reaction fixes
    if fixed.get('skin_reaction') == 'negative':
        # Check comparison to prior product
        if PREV_PROD_RE.search(t_lower) and ('sp này' in t_lower or 'loại này' in t_lower or 'em này' in t_lower):
            fixed['skin_reaction'] = 'not_mentioned'
            reasons.append("REACTION_PRIOR_PRODUCT_RESET")
        # Check curative context
        elif CURATIVE_RE.search(t_lower):
            fixed['skin_reaction'] = 'positive'
            reasons.append("REACTION_CURATIVE_TO_POS")
        # Check negated reaction
        elif NEG_REACTION_RE.search(t_lower):
            # Check if there is ALSO an unnegated negative reaction in text
            # e.g., "mới đầu hơi ngứa lăn tăn nhưng sau ko bị ngứa"
            if not re.search(r'(?:nhưng|nm)\s*(?:sau\s*đó\s*)?(?:bị|lại\s*bị)\s*(?:kích\s*ứng|lên\s*mụn|nổi\s*mụn)', t_lower):
                fixed['skin_reaction'] = 'positive'
                reasons.append("REACTION_NEGATED_TO_POS")

    # 3. Skin suitability fixes
    # Substring collision "không hợp lý"
    if fixed.get('skin_suitability') == 'negative' and UNREASONABLE_RE.search(t_lower):
        if not USER_SUIT_NEG_RE.search(t_lower):
            fixed['skin_suitability'] = 'not_mentioned'
            reasons.append("SUITABILITY_SUBSTRING_COLLISION_RESET")

    # Inverted suitability "đổi loại khác cũng không hợp"
    if INVERTED_SUIT_RE.search(t_lower):
        if fixed.get('skin_suitability') == 'negative':
            fixed['skin_suitability'] = 'positive'
            reasons.append("SUITABILITY_INVERTED_TO_POS")

    # Boilerplate template without explicit user endorsement
    if TEMPLATE_HEADER_SUIT.search(t_lower) and not USER_SUIT_POS_RE.search(t_lower) and not USER_SUIT_NEG_RE.search(t_lower):
        # If user explicitly disliked product, suitability shouldn't be positive
        if fixed.get('skin_suitability') == 'positive':
            if any(neg_kw in t_lower for neg_kw in ['không nên mua', 'thất vọng', 'kém', 'quá tệ', 'chán', '1 sao']):
                fixed['skin_suitability'] = 'not_mentioned'
                reasons.append("SUITABILITY_TEMPLATE_USER_REJECT_RESET")
            elif not re.search(r'(?:rất\s*|siêu\s*)?(?:thích|ưng|hài\s*lòng|chân\s*ái)', t_lower):
                # Pure template header like "Dành cho da: da hỗn hợp Giao hàng nhanh"
                fixed['skin_suitability'] = 'not_mentioned'
                reasons.append("SUITABILITY_PURE_TEMPLATE_RESET")
        elif fixed.get('skin_suitability') == 'negative':
            # e.g. "Phù hợp với loại da: dầu Chất lượng sp tuyệt vời"
            if any(pos_kw in t_lower for pos_kw in ['chất lượng tốt', 'tuyệt vời', 'rất thích', 'rất ưng', 'hài lòng', 'quá đẹp']):
                fixed['skin_suitability'] = 'not_mentioned'
                reasons.append("SUITABILITY_TEMPLATE_FALSE_NEG_RESET")

    # 4. Aspect misattribution
    if DELIVERY_SLOW_RE.search(t_lower):
        if fixed.get('price') == 'negative':
            fixed['price'] = 'not_mentioned'
            fixed['shipping'] = 'negative'
            reasons.append("MISATTRIB_PRICE_TO_SHIPPING")

    # 5. Texture concession / false negative
    if 'khó thấm nhưng' in t_lower and any(w in t_lower for w in ['thấm tốt', 'thấm nhanh', 'tan rất tốt', 'ráo']):
        if fixed.get('skincare_texture') == 'negative':
            fixed['skincare_texture'] = 'positive'
            reasons.append("TEXTURE_CONCESSION_TO_POS")
    elif 'mềm da' in t_lower and 'thẩm thấu' in t_lower and 'ko thấy bết dính' in t_lower:
        if fixed.get('skincare_texture') == 'negative':
            fixed['skincare_texture'] = 'positive'
            reasons.append("TEXTURE_FALSE_NEG_TO_POS")

    # 6. Effectiveness false negative
    if 'chống nắng mịn da' in t_lower and 'đã xài' in t_lower and 'năm' in t_lower:
        if fixed.get('skincare_effectiveness') == 'negative':
            fixed['skincare_effectiveness'] = 'positive'
            reasons.append("EFFECTIVENESS_FALSE_NEG_TO_POS")

    return fixed, reasons

if __name__ == "__main__":
    records = [json.loads(line) for line in LEDGER_PATH.open(encoding="utf-8")]
    changed_total = 0
    reason_counts = Counter()
    aspect_diff_counts = Counter()

    for r in records:
        text = r["content"]
        labels = r["labels"]
        fixed_labels, reasons = apply_systematic_fixes(text, labels)
        if reasons:
            changed_total += 1
            for res in reasons:
                reason_counts[res] += 1
            for a in labels:
                if labels[a] != fixed_labels[a]:
                    aspect_diff_counts[f"{a}: {labels[a]} -> {fixed_labels[a]}"] += 1

    print(f"Total delta reviews: {len(records)}")
    print(f"Reviews modified by systematic rules: {changed_total} ({changed_total/len(records)*100:.2f}%)")
    print("\nModification reasons count:")
    for res, c in reason_counts.most_common():
        print(f"  {res:35s}: {c:5d}")
    print("\nAspect changes distribution:")
    for diff, c in aspect_diff_counts.most_common(20):
        print(f"  {diff:40s}: {c:5d}")
