"""
Lightweight, deterministic Vietnamese shopping query understanding & expansion module.
Translates natural everyday shopping intents (e.g. "tặng quà bạn gái dưới 200k",
"cuối tuần đi Đà Lạt 2 ngày ngân sách 800k cao 1m65 nặng 55kg",
"áo mặc đi tập gym mát", "đồ mặc đi học đựng laptop") into structured RAG hints
and body-sizing context without weakening nonexistent-product grounding guardrails.
"""

from dataclasses import dataclass, field
import re
from typing import Any, Dict, List, Optional, Tuple


@dataclass
class QueryIntentHints:
    inferred_gender: Optional[str] = None  # "MALE" | "FEMALE" | None
    preferred_categories: List[str] = field(default_factory=list)
    boost_keywords: List[str] = field(default_factory=list)
    avoid_keywords: List[str] = field(default_factory=list)
    is_gift_query: bool = False
    is_broad_vague_query: bool = False
    is_outfit_mix: bool = False
    is_skincare_routine: bool = False
    is_unavailable_non_catalog: bool = False
    needs_web_search: bool = False
    occasion_label: Optional[str] = None
    body_profile: Optional[Dict[str, Any]] = None


_VAGUE_OPEN_PATTERNS = [
    r"^\s*(?:tư vấn|gợi ý|giúp mình|mua gì|nên mua gì|có gì hay|xem đồ|mua đồ|shop có gì|sàn có gì)\s*(?:giúp mình|với|nhé|nha|đi|không|vậy|bây giờ|hôm nay)?\s*[?!.]*\s*$",
]

_ADULT_AVOID_BASE = ["túi giấy", "quần lót", "sịp", "boxer", "áo ngực", "bikini", "bé gái", "bé trai"]
_HAIR_ACCESSORY_AVOID = [
    "kẹp tóc",
    "càng cua",
    "trâm cài",
    "quấn tóc",
    "phụ kiện tóc",
    "cột tóc",
    "băng đô",
    "nơ tóc",
    "buộc tóc",
    "dụng cụ tạo kiểu",
]
_CLOTHING_OUTFIT_AVOID = _ADULT_AVOID_BASE + _HAIR_ACCESSORY_AVOID

_SCENARIO_RULES: List[Tuple[List[str], dict]] = [
    (
        ["quà bạn gái", "tặng bạn gái", "tặng người yêu nữ", "quà 8/3", "quà 20/10", "quà cho nữ", "tặng mẹ", "quà cho chị"],
        {
            "gender": "FEMALE",
            "categories": ["LIPSTICK", "SKINCARE"],
            "boost": ["son", "phấn", "combo", "bộ", "kem dưỡng", "serum", "cọ", "mắt"],
            "avoid": ["túi giấy", "quần lót", "sịp"],
            "is_gift": True,
            "occasion": "quà tặng cho nữ",
        },
    ),
    (
        ["quà bạn trai", "tặng bạn trai", "tặng người yêu nam", "quà cho nam", "tặng bố", "tặng anh"],
        {
            "gender": "MALE",
            "categories": ["FASHION"],
            "boost": ["áo", "polo", "sweater", "hoodie", "balo", "jeans", "thun"],
            "avoid": _ADULT_AVOID_BASE,
            "is_gift": True,
            "occasion": "quà tặng cho nam",
        },
    ),
    (
        [
            "countdown",
            "đếm ngược",
            "pháo hoa",
            "31/12",
            "giao thừa",
            "ca nhạc",
            "concert",
            "liveshow",
            "live show",
            "trình diễn",
            "lễ hội âm nhạc",
            "noel",
            "giáng sinh",
            "24/12",
            "25/12",
            "tất niên",
        ],
        {
            "categories": ["FASHION"],
            "boost": [
                "áo khoác",
                "hoodie",
                "sweater",
                "áo nỉ",
                "bomber",
                "áo phao",
                "áo len",
                "cardigan",
                "sơ mi",
                "quần jeans",
                "quần dài",
                "quần tây",
                "áo thun",
                "set nỉ",
            ],
            "avoid": _CLOTHING_OUTFIT_AVOID,
            "is_outfit_mix": True,
            "needs_web_search": True,
            "occasion": "đi xem countdown / sự kiện âm nhạc ngoài trời cuối năm",
        },
    ),
    (
        [
            "đà lạt",
            "sapa",
            "sa pa",
            "mộc châu",
            "hà giang",
            "tam đảo",
            "bà nà",
            "đi núi",
            "vùng cao",
            "trời lạnh",
            "giữ ấm",
            "mùa đông",
            "se lạnh",
            "trời rét",
        ],
        {
            "categories": ["FASHION"],
            "boost": [
                "áo khoác",
                "hoodie",
                "sweater",
                "áo nỉ",
                "giữ nhiệt",
                "áo len",
                "bomber",
                "áo phao",
                "áo khoác dạ",
                "set nỉ",
                "quần jeans",
                "balo",
            ],
            "avoid": _ADULT_AVOID_BASE,
            "is_outfit_mix": True,
            "needs_web_search": True,
            "occasion": "du lịch vùng lạnh / thời tiết se lạnh",
        },
    ),
    (
        ["đi biển", "phú quốc", "nha trang", "đà nẵng", "vũng tàu", "quy nhơn", "côn đảo", "mùa hè", "trời nóng"],
        {
            "categories": ["FASHION", "SKINCARE"],
            "boost": ["áo thun", "quần short", "chống nắng", "thoáng mát", "cotton", "sơ mi", "polo", "dưỡng ẩm"],
            "avoid": _ADULT_AVOID_BASE,
            "is_outfit_mix": True,
            "needs_web_search": True,
            "occasion": "du lịch biển / thời tiết nắng nóng",
        },
    ),
    (
        ["du lịch", "cuối tuần", "dã ngoại", "picnic", "đi phượt", "cắm trại", "camping"],
        {
            "categories": ["FASHION"],
            "boost": ["áo khoác", "sweater", "hoodie", "áo thun", "quần jeans", "balo", "sơ mi", "polo"],
            "avoid": _ADULT_AVOID_BASE,
            "is_outfit_mix": True,
            "needs_web_search": True,
            "occasion": "du lịch / đi chơi cuối tuần",
        },
    ),
    (
        ["đám cưới", "dự tiệc", "hẹn hò", "phỏng vấn", "công sở", "mặc gì cho sang", "đi tiệc mặc gì"],
        {
            "categories": ["FASHION"],
            "boost": ["vest", "tweed", "sơ mi", "quần âu", "polo", "măng tô", "áo khoác dạ", "áo len", "áo khoác"],
            "avoid": _ADULT_AVOID_BASE,
            "is_outfit_mix": True,
            "needs_web_search": True,
            "occasion": "dự tiệc / hẹn hò / lịch sự",
        },
    ),
    (
        ["tập gym", "đi gym", "thể thao", "chạy bộ", "tennis", "pickleball", "vận động", "tập luyện", "ra mồ hôi"],
        {
            "categories": ["FASHION"],
            "boost": ["gym", "thể thao", "tennis", "pickleball", "thấm hút", "nhanh khô", "thoáng mát", "áo thun", "quần short"],
            "avoid": _ADULT_AVOID_BASE,
            "occasion": "tập luyện thể thao",
        },
    ),
    (
        ["đựng laptop", "mang laptop", "đi học", "sinh viên", "đi làm"],
        {
            "categories": ["FASHION"],
            "boost": ["balo", "backpack", "áo thun", "jeans", "polo", "sweater", "hoodie", "sơ mi"],
            "avoid": _ADULT_AVOID_BASE,
            "is_outfit_mix": True,
            "occasion": "đi học / đi làm",
        },
    ),
    (
        ["trang điểm", "makeup", "make up", "đi chơi tối"],
        {
            "gender": "FEMALE",
            "categories": ["LIPSTICK"],
            "boost": ["phấn phủ", "phấn mắt", "kẻ mắt", "son", "má hồng", "highlighter", "xịt khóa", "combo"],
            "avoid": ["túi giấy", "miếng dán mụn"],
            "occasion": "trang điểm đi chơi / đi tiệc",
        },
    ),
    (
        ["da dầu mụn", "trị mụn", "giảm mụn", "mụn ẩn", "da nhạy cảm", "phục hồi da", "rửa mặt sạch"],
        {
            "categories": ["SKINCARE"],
            "boost": ["mụn", "duo+", "b5", "phục hồi", "rửa mặt", "tẩy trang", "dán mụn", "serum"],
            "avoid": ["túi giấy"],
            "occasion": "chăm sóc da dầu mụn / phục hồi",
        },
    ),
]


def extract_body_measurements(message: str) -> Optional[Dict[str, Any]]:
    """
    Extracts Vietnamese height/weight specs (e.g. 'cao 1m65 nặng 55kg', '165cm 55 cân')
    and computes a reference size recommendation so the AI can advise fit & sizing.
    """
    low = (message or "").lower()
    height_cm: Optional[int] = None
    weight_kg: Optional[int] = None

    # Height: '1m65', '1m6', '1.65m', '1,65m', 'm65', '165cm', 'cao 165'
    m_meter = re.search(r"(?<![\w])(?:1\s*m\s*(\d{1,2})|1[.,](\d{1,2})\s*m|m(\d{2}))(?!\w)", low)
    if m_meter:
        frac = m_meter.group(1) or m_meter.group(2) or m_meter.group(3)
        if frac:
            cm_val = 100 + (int(frac) * 10 if len(frac) == 1 else int(frac))
            if 120 <= cm_val <= 210:
                height_cm = cm_val
    if height_cm is None:
        m_cm = re.search(r"(?:cao\s*)?(\d{3})\s*(?:cm|phân)?\b", low)
        if m_cm:
            val = int(m_cm.group(1))
            if 120 <= val <= 210 and ("cao" in low or "cm" in m_cm.group(0)):
                height_cm = val

    # Weight: '55kg', '55 kg', '55 cân', 'nặng 55'
    m_kg = re.search(r"(?:nặng\s*)?(\d{2,3})\s*(?:kg|ký|ki|cân)\b|nặng\s*(\d{2,3})\b", low)
    if m_kg:
        raw_w = m_kg.group(1) or m_kg.group(2)
        if raw_w and raw_w.isdigit():
            w_val = int(raw_w)
            if 25 <= w_val <= 150:
                weight_kg = w_val

    if height_cm is None and weight_kg is None:
        return None

    # Reference VN sizing guidance
    h = height_cm or 165
    w = weight_kg or 55
    if h <= 160 and w <= 50:
        suggested_size = "S (vừa vặn) hoặc M (nếu thích form rộng/layer thêm áo trong)"
    elif h <= 168 and w <= 60:
        suggested_size = "M (vừa vặn) hoặc L (form rộng/oversize, dễ mặc thêm áo giữ nhiệt bên trong)"
    elif h <= 175 and w <= 70:
        suggested_size = "L (vừa vặn) hoặc XL (nếu thích form rộng thoải mái)"
    elif w <= 82:
        suggested_size = "XL (vừa vặn) hoặc 2XL (form rộng)"
    else:
        suggested_size = "2XL (hoặc size lớn nhất hiện có của mẫu)"

    return {
        "heightCm": height_cm,
        "weightKg": weight_kg,
        "isAdult": bool((height_cm and height_cm >= 145) or (weight_kg and weight_kg >= 38)),
        "referenceSizeAdvice": suggested_size,
    }


def analyze_shopping_query(message: str) -> QueryIntentHints:
    low = (message or "").strip().lower()
    hints = QueryIntentHints()
    hints.body_profile = extract_body_measurements(low)

    if any(re.match(pat, low, re.IGNORECASE) for pat in _VAGUE_OPEN_PATTERNS):
        hints.is_broad_vague_query = True
        return hints

    for triggers, spec in _SCENARIO_RULES:
        if any(tr in low for tr in triggers):
            if spec.get("gender") and not hints.inferred_gender:
                hints.inferred_gender = spec["gender"]
            for c in spec.get("categories", []):
                if c not in hints.preferred_categories:
                    hints.preferred_categories.append(c)
            for kw in spec.get("boost", []):
                if kw not in hints.boost_keywords:
                    hints.boost_keywords.append(kw)
            for kw in spec.get("avoid", []):
                if kw not in hints.avoid_keywords:
                    hints.avoid_keywords.append(kw)
            if spec.get("is_gift"):
                hints.is_gift_query = True
            if spec.get("is_outfit_mix"):
                hints.is_outfit_mix = True
            if spec.get("needs_web_search"):
                hints.needs_web_search = True
            if spec.get("occasion") and not hints.occasion_label:
                hints.occasion_label = spec["occasion"]

    if hints.body_profile and hints.body_profile.get("isAdult"):
        for kw in ["bé gái", "bé trai", "trẻ em"]:
            if kw not in hints.avoid_keywords:
                hints.avoid_keywords.append(kw)

    # Flexible natural Vietnamese clothing/outfit detection (handles "phối cho tôi bộ áo quần",
    # "lên đồ đi chơi", "mặc gì đi...", "bộ quần áo", "outfit", etc.)
    asks_hair_acc = any(
        k in low
        for k in [
            "kẹp tóc",
            "phụ kiện tóc",
            "trâm cài",
            "búi tóc",
            "quấn tóc",
            "cột tóc",
            "băng đô",
            "cài tóc",
        ]
    )
    asks_beauty_only = any(
        k in low
        for k in [
            "skincare",
            "chăm sóc da",
            "serum",
            "rửa mặt",
            "tẩy trang",
            "kem dưỡng",
            "toner",
            "son môi",
            "son lì",
            "son bóng",
            "trang điểm",
            "makeup",
            "make up",
            "phấn má",
            "phấn phủ",
        ]
    ) and not any(k in low for k in ["áo", "quần", "váy", "đầm", "balo", "outfit", "mặc"])

    # Prevent seasonal holiday triggers ('Noel', 'Giáng sinh') from dragging FASHION ahead of
    # explicit beauty/makeup gift queries (e.g. "quà Noel bạn gái hay trang điểm Hàn Quốc").
    if asks_beauty_only:
        hints.is_outfit_mix = False
        beauty_cats: List[str] = []
        if any(k in low for k in ["trang điểm", "makeup", "make up", "son", "phấn", "má hồng", "kẻ mắt", "môi"]):
            beauty_cats.append("LIPSTICK")
        if any(k in low for k in ["skincare", "chăm sóc da", "da ", "mụn", "rửa mặt", "tẩy trang", "kem dưỡng", "serum", "toner", "dịu da"]):
            beauty_cats.append("SKINCARE")
        if beauty_cats:
            hints.preferred_categories = beauty_cats

    # Multi-step skincare routine detection (e.g. "sữa rửa mặt với kem dưỡng")
    skincare_step_hits = sum(
        1
        for k in ("rửa mặt", "tẩy trang", "toner", "nước cân bằng", "serum", "tinh chất", "kem dưỡng", "chống nắng", "mặt nạ", "dán mụn")
        if k in low
    )
    if skincare_step_hits >= 2 or ("routine" in low and any(k in low for k in ("da", "skincare", "mụn", "dưỡng"))):
        hints.is_skincare_routine = True
        if "SKINCARE" not in hints.preferred_categories:
            hints.preferred_categories.append("SKINCARE")

    # Detect explicit requests for non-catalog product categories MIXI does NOT carry
    non_catalog_triggers = (
        "giày",
        "sneaker",
        "nike",
        "adidas",
        "dép",
        "guốc",
        "airpods",
        "tai nghe",
        "iphone",
        "điện thoại",
        "smartphone",
        "macbook",
        "ipad",
        "máy tính bảng",
        "đồng hồ",
        "tủ lạnh",
        "máy lạnh",
        "điều hòa",
        "tivi",
        "xe máy",
        "nồi chiên",
    )
    has_catalog_item_intent = any(
        k in low
        for k in (
            "áo",
            "quần",
            "váy",
            "đầm",
            "balo",
            "backpack",
            "túi",
            "son",
            "phấn",
            "má hồng",
            "kẻ mắt",
            "serum",
            "kem dưỡng",
            "rửa mặt",
            "tẩy trang",
            "toner",
            "mặt nạ",
            "dầu gội",
            "phối đồ",
            "mặc gì",
            "outfit",
            "thời trang",
            "skincare",
            "mỹ phẩm",
        )
    )
    if any(nc in low for nc in non_catalog_triggers) and not has_catalog_item_intent:
        hints.is_unavailable_non_catalog = True
        return hints

    asks_clothing_outfit = bool(
        re.search(
            r"(?:phối.{0,24}(?:đồ|áo|quần|bộ|set|outfit)|lên\s*đồ|mix\s*đồ|mặc\s*gì|outfit)",
            low,
        )
    )
    mentions_apparel_nouns = bool(re.search(r"(?<!\w)(?:áo|quần|váy|đầm|hoodie|sweater|jacket)(?!\w)", low))
    if mentions_apparel_nouns and not asks_hair_acc and not asks_beauty_only:
        for kw in _HAIR_ACCESSORY_AVOID:
            if kw not in hints.avoid_keywords:
                hints.avoid_keywords.append(kw)

    if asks_clothing_outfit and not asks_beauty_only:
        hints.is_outfit_mix = True
        hints.needs_web_search = True
        if "FASHION" not in hints.preferred_categories:
            hints.preferred_categories.append("FASHION")
        if not asks_hair_acc:
            for kw in _CLOTHING_OUTFIT_AVOID:
                if kw not in hints.avoid_keywords:
                    hints.avoid_keywords.append(kw)
        if not hints.boost_keywords:
            hints.boost_keywords.extend(
                ["áo khoác", "hoodie", "sweater", "áo thun", "sơ mi", "polo", "quần jeans", "quần dài", "quần tây"]
            )

    return hints


def detect_ambiguous_compare_pairs(
    products: list,
    lowered_message: str,
) -> Optional[List[Tuple[str, List[dict]]]]:
    """
    Migoo-style Clarification: when buyer says a generic compare request like
    "so sánh áo quần" or "so sánh các mẫu trên" (without specifying "2 mẫu đầu" / "2 áo")
    and the previous recommendation set contains 2 distinct comparable groups
    (each having >= 2 items or cross-category options), return clarifying pair choices.
    """
    explicit_selection = any(
        marker in lowered_message
        for marker in [
            "2 mẫu",
            "2 sản phẩm",
            "hàng đầu",
            "mẫu đầu",
            "giống nhất",
            "2 áo",
            "hai áo",
            "2 quần",
            "hai quần",
            "2 balo",
            "với mẫu tương tự",
            "cùng ngành",
        ]
    )
    if explicit_selection or len(products) < 3:
        return None

    # Check if products span multiple categories OR multiple fashion item types
    by_cat: dict[str, List[dict]] = {}
    for p in products:
        cat = str(p.get("category") or "FASHION").upper()
        by_cat.setdefault(cat, []).append(p)

    # Case A: multiple categories each with >= 2 items
    cat_groups: List[Tuple[str, List[dict]]] = []
    cat_labels = {
        "FASHION": "2 mẫu Thời trang",
        "LIPSTICK": "2 mẫu Trang điểm",
        "SKINCARE": "2 mẫu Chăm sóc da",
    }
    for cat, items in by_cat.items():
        if len(items) >= 2:
            cat_groups.append((cat_labels.get(cat, cat), items[:2]))
    if len(cat_groups) >= 2:
        return cat_groups[:2]

    # Case B: inside FASHION, check distinct item-type buckets (e.g. 2 Áo vs 2 Quần/Balo/Set)
    fashion_items = by_cat.get("FASHION", [])
    if len(fashion_items) >= 3:
        ao = [p for p in fashion_items if "áo" in str(p.get("name", "")).lower() or "hoodie" in str(p.get("name", "")).lower()]
        quan = [p for p in fashion_items if "quần" in str(p.get("name", "")).lower()]
        balo = [p for p in fashion_items if "balo" in str(p.get("name", "")).lower()]
        sets = [p for p in fashion_items if "set" in str(p.get("name", "")).lower()]

        sub_groups: List[Tuple[str, List[dict]]] = []
        if len(ao) >= 2:
            sub_groups.append(("2 áo", ao[:2]))
        if len(quan) >= 2:
            sub_groups.append(("2 quần", quan[:2]))
        if len(balo) >= 2:
            sub_groups.append(("2 balo", balo[:2]))
        if len(sets) >= 2:
            sub_groups.append(("2 set nỉ", sets[:2]))
        if len(sub_groups) >= 2:
            return sub_groups[:2]

    return None
