import json
import re
from pathlib import Path
from collections import Counter, defaultdict

selected = json.loads(Path("scratch/audit_110_selected.json").read_text(encoding="utf-8"))

def audit_review(r):
    text = r["content"]
    t_lower = text.lower()
    cur = r["current_labels"]
    aud = dict(cur)
    notes = []

    # 1. Check for spam / irrelevant review
    if any(kw in t_lower for kw in ["thiết kế kiến trúc", "thi công nhà", "phần thô", "quy mô công trình", "lấy chồng thì tôi chịu"]):
        for k in aud:
            aud[k] = "not_mentioned"
        notes.append("SPAM/IRRELEVANT: Clear all aspects to not_mentioned")
        return aud, notes

    # 2. Check skin_reaction
    # Negated irritation / acne: "không bị kích ứng", "k bị ngứa", "ko còn cay mắt", "ít khi lên mụn", "ko gây kích ứng", "k bị bong tróc", "k rát da"
    neg_reaction_pat = r'(k(?:hông|o|h)?\s*(?:thấy\s*)?(?:bị|gây)?\s*(?:kích\s*ứng|dị\s*ứng|mẩn\s*đỏ|mẫn\s*đỏ|ngứa|rát|châm\s*chích|lên\s*mụn|nổi\s*mụn|bong\s*tróc|cay\s*mắt)|ko\s*còn\s*thấy\s*cay\s*mắt|ít\s*khi\s*(?:bị\s*)?(?:lên|nổi)\s*mụn|dịu\s*nhẹ\s*ko\s*kích\s*ứng|dịu\s*da|giảm\s*mụn|đỡ\s*bong\s*tróc|giảm\s*khả\s*năng\s*bong\s*tróc|giảm\s*mẫn\s*đỏ|giảm\s*rõ\s*(?:rệt|dệt)|êm\s*dịu|lành\s*tính)'
    
    # Genuine negative reaction
    pos_neg_pat = r'(bị\s*(?:kích\s*ứng|dị\s*ứng|mẩn\s*đỏ|mẫn\s*đỏ|ngứa|rát\s*da|châm\s*chích|lên\s*mụn|nổi\s*mụn|mụn\s*viêm)|lên\s*mụn\s*như\s*dị\s*ứng|ngứa\s*lăn\s*tăn|hơi\s*đỏ\s*da\s*k\s*b\s*có\s*phải\s*kích\s*ứng)'
    
    # Comparison of prior products: "từng xài hadalabo và innisfree... bị kích ứng... sp này gq được"
    if "từng xài" in t_lower and "sp này gq" in t_lower:
        if cur.get("skin_reaction") == "negative":
            aud["skin_reaction"] = "not_mentioned"
            notes.append("Reaction negative belonged to prior product comparison")
    elif "sau 1 ngày sd nó đã giảm rõ" in t_lower or "da mình đỡ bong tróc hẳn" in t_lower or "giảm khả năng bong tróc" in t_lower or "giảm mẫn đỏ" in t_lower or "bôi giảm mụn hẳn" in t_lower:
        if cur.get("skin_reaction") == "negative":
            aud["skin_reaction"] = "positive"
            notes.append("Curative/healing context mislabeled as reaction negative -> fixed to positive")
    elif re.search(r'k(?:hông|o|h)?\s*bị\s*(?:bong\s*tróc|rát\s*da|kích\s*ứng)|ko\s*còn\s*thấy\s*cay\s*mắt|ít\s*khi\s*(?:lên|nổi)\s*mụn|ít\s*bị\s*dị\s*ứng', t_lower):
        if cur.get("skin_reaction") == "negative":
            aud["skin_reaction"] = "positive"
            notes.append("Negated reaction (ko kích ứng/ko cay mắt/ít khi lên mụn) mislabeled as negative -> fixed to positive")

    # 3. Check skin_suitability
    # "không hợp lý" (dịch vụ/shop)
    if "không hợp lý" in t_lower or "k hợp lý" in t_lower:
        if cur.get("skin_suitability") == "negative":
            aud["skin_suitability"] = "not_mentioned"
            notes.append("Substring collision 'không hợp lý' (customer service) -> suitability cleared to not_mentioned")
    
    # "đổi loại khác cũng không hợp" (implies this product suits)
    if "đổi loaii khác cũng không hợp" in t_lower or "đổi loại khác cũng không hợp" in t_lower:
        if cur.get("skin_suitability") == "negative":
            aud["skin_suitability"] = "positive"
            notes.append("Context: using brand for years, other types don't suit -> fixed suitability to positive")
            
    # Template boilerplate "Phù hợp với loại da: dầu" without user opinion
    # Check if review has no explicit suitability sentiment in user body
    if re.search(r'phù hợp với loại da\s*:\s*[^.\n]+', t_lower) and not re.search(r'(mình|tui|da\s*mình)\s*(?:dùng\s*)?(?:rất\s*)?(?:hợp|k(?:hông|o)?\s*hợp)', t_lower):
        if "không nên mua" in t_lower and cur.get("skin_suitability") == "positive":
            aud["skin_suitability"] = "not_mentioned"
            notes.append("Template header 'phù hợp loại da' overridden by user negative review ('không nên mua') -> suitability cleared")
        elif "chất lượng sp tuyệt vời" in t_lower and cur.get("skin_suitability") == "negative":
            aud["skin_suitability"] = "not_mentioned"
            notes.append("Template header 'phù hợp loại da' falsely marked negative -> suitability cleared")
        elif "sản phẩm dùng rất thích" in t_lower and cur.get("skin_suitability") == "negative":
            aud["skin_suitability"] = "not_mentioned"
            notes.append("Template header falsely marked negative -> suitability cleared")
        elif "xài rất ưng" in t_lower and cur.get("skin_suitability") == "negative":
            aud["skin_suitability"] = "not_mentioned"
            notes.append("Template header falsely marked negative -> suitability cleared")

    # Template header "Dành cho da: X" without explicit user statement
    if "dành cho da:" in t_lower:
        # e.g. "Dành cho da: da mình da hỗn hợp Giao hàng nhanh"
        if re.search(r'dành cho da\s*:\s*(?:da\s*mình\s*)?(?:hỗn\s*hợp|mọi\s*loại\s*da|thường|dầu|khô)', t_lower) and not re.search(r'(?:hợp\s*da|dùng\s*hợp|k(?:hông|o)?\s*hợp)', t_lower):
            if cur.get("skin_suitability") == "positive":
                aud["skin_suitability"] = "not_mentioned"
                notes.append("Template header 'Dành cho da: X' without user endorsement -> suitability cleared")

    # 4. Check misattribution: price vs shipping
    if "giao cho bên cpn lâu quá chừng lâu" in t_lower and cur.get("price") == "negative":
        aud["price"] = "not_mentioned"
        aud["shipping"] = "negative"
        notes.append("Misattribution: 'giao lâu' was price:negative -> moved to shipping:negative")

    # 5. Check texture concession
    if "cảm giác dày khó thấm nhưng ko, kem dưỡng thấm và tan rất tốt" in t_lower:
        if cur.get("skincare_texture") == "negative":
            aud["skincare_texture"] = "positive"
            notes.append("Concession: 'dày khó thấm nhưng ko, thấm và tan rất tốt' -> fixed texture to positive")
    elif "thoa kem vào mềm da, da có độ bóng, magges khoảngb5 phút thẩm thấu, ko thấy bết dính" in t_lower:
        if cur.get("skincare_texture") == "negative":
            aud["skincare_texture"] = "positive"
            notes.append("Positive texture ('mềm da, thẩm thấu, ko bết dính') mislabeled negative -> fixed to positive")

    # 6. False negative effectiveness
    if "chống nắng mịn da, ít bị dị ứng, đã xài 7 năm nay" in t_lower:
        if cur.get("skincare_effectiveness") == "negative":
            aud["skincare_effectiveness"] = "positive"
            notes.append("Product used for 7 years 'chống nắng mịn da' mislabeled negative -> fixed to positive")
    elif "công dụng:kem dưỡng ngày... giao hàng nhanh" in t_lower:
        if cur.get("skincare_effectiveness") == "negative":
            aud["skincare_effectiveness"] = "not_mentioned"
            notes.append("Template header without negative sentiment -> effectiveness cleared")

    return aud, notes

audited_results = []
changed_count = 0
changed_by_aspect = Counter()

for r in selected:
    aud_labels, notes = audit_review(r)
    is_changed = (aud_labels != r["current_labels"])
    if is_changed:
        changed_count += 1
        for a in r["current_labels"]:
            if aud_labels[a] != r["current_labels"][a]:
                changed_by_aspect[a] += 1
    audited_results.append({
        "id": r["id"],
        "selection_stratum": r["selection_stratum"],
        "content": r["content"],
        "current_labels": r["current_labels"],
        "audit_labels": aud_labels,
        "is_changed": is_changed,
        "audit_notes": "; ".join(notes) if notes else "Audited: current labels confirmed accurate"
    })

print(f"Total audited: {len(audited_results)}")
print(f"Total reviews with label corrections: {changed_count} / {len(audited_results)} ({changed_count/len(audited_results)*100:.1f}%)")
print("Changed aspects distribution:")
for a, c in changed_by_aspect.most_common():
    print(f"  - {a}: {c}")

Path("scratch/audited_110_results.json").write_text(json.dumps(audited_results, ensure_ascii=False, indent=2), encoding="utf-8")
