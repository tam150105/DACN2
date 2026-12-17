import base64
import hashlib
import io
import logging
import os
import re
import time
from collections import OrderedDict
from typing import Any, Callable, Dict, List, Optional, Tuple

import httpx
from PIL import Image, ImageOps

from .concierge_helpers import build_recommended_product_card
from .llm_client import gemini_client
from .schemas import RecommendedProductCardDto, VirtualTryOnResultDto
from .tools_rag import catalog_rag_tools

logger = logging.getLogger("dacn2.harness.tryon")

DEFAULT_IMAGE_MODEL = os.getenv("GEMINI_IMAGE_MODEL", "gemini-nano-banana-2.1").strip() or "gemini-nano-banana-2.1"
IMAGE_MODEL_FALLBACKS = [
    DEFAULT_IMAGE_MODEL,
    "gemini-3.1-flash-image",
    "gemini-2.5-flash-image",
]

MAX_TRYON_CACHE = 24
TRYON_CACHE_TTL_SEC = 1800  # 30 minutes
MAX_PERSON_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

SCENE_PROMPTS: Dict[str, str] = {
    "STUDIO": (
        "Clean sunlit contemporary minimalist fashion photography studio with soft pale warm-linen backdrop, "
        "natural diffused daylight from the side, crisp soft ground shadow, magazine lookbook quality."
    ),
    "STREET": (
        "Bright golden-hour contemporary Saigon / Da Nang urban architectural sidewalk with pale concrete facade, "
        "soft dappled tree shadows, modern 2026 streetwear editorial campaign photography."
    ),
    "BEACH": (
        "Sunlit Mediterranean coastal pale-stone terrace overlooking shimmering turquoise ocean horizon "
        "in warm late-afternoon sunshine, subtle palm-leaf shadows, 2026 resort streetwear lookbook."
    ),
    "CAFE": (
        "Aesthetic sunlit minimalist architectural cafe courtyard with warm travertine stone, soft natural daylight, "
        "clean neutral modern interior in soft bokeh background, 2026 lifestyle lookbook."
    ),
    "OFFICE": (
        "Refined contemporary sunlit high-rise executive office lobby with warm oak paneling, brushed glass walls, "
        "soft architectural daylight, sharp smart-casual 2026 corporate fashion lookbook."
    ),
    "PARTY": (
        "Glamorous warm evening gala & festive holiday rooftop lounge with glowing golden champagne bokeh lights, "
        "subtle pine & sparkle accents, luxury editorial night-out fashion photography."
    ),
}

SCENE_LABELS_VI: Dict[str, str] = {
    "STUDIO": "Studio sáng tối giản",
    "STREET": "Dạo phố hiện đại",
    "BEACH": "Phố biển nắng hè",
    "CAFE": "Quán cafe tối giản",
    "OFFICE": "Công sở thanh lịch",
    "PARTY": "Tiệc tối · Noel",
}

GENDER_LABELS_VI: Dict[str, str] = {
    "MALE": "Nam",
    "FEMALE": "Nữ",
    "UNISEX": "Unisex",
}


def _normalize_image_to_jpeg(raw_bytes: bytes, max_dim: int = 896, quality: int = 86) -> bytes:
    """Safely decodes, auto-orients, strips EXIF, resizes, and encodes image as clean JPEG in RAM."""
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img = ImageOps.exif_transpose(img)
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            bg = Image.new("RGB", img.size, (248, 246, 242))
            rgba = img.convert("RGBA")
            bg.paste(rgba, mask=rgba.split()[-1])
            img = bg
        else:
            img = img.convert("RGB")
        w, h = img.size
        if max(w, h) > max_dim:
            scale = max_dim / float(max(w, h))
            img = img.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        img.save(out, format="JPEG", quality=quality, optimize=True)
        return out.getvalue()


def _infer_garment_slot(name: str, sub_category: str = "") -> str:
    low = f"{name} {sub_category}".lower()
    if any(k in low for k in ("balo", "backpack", "túi", "bag", "tote", "cặp")):
        return "BAG_ACCESSORY"
    if any(k in low for k in ("set ", "đồ bộ", "combo", "hoodie set", "hoodie zip set")):
        return "FULL_SET"
    if any(k in low for k in ("quần", "jeans", "denim", "short", "pants", "trouser", "jogger", "kaki")):
        return "BOTTOM"
    if any(k in low for k in ("áo", "polo", "hoodie", "sweater", "tee", "t-shirt", "shirt", "jacket", "khoác", "sơ mi")):
        return "TOP"
    return "APPAREL"


def _describe_body_build(gender: str, height_cm: int, weight_kg: int) -> str:
    h_m = max(1.35, min(2.05, height_cm / 100.0))
    bmi = weight_kg / (h_m * h_m)
    if bmi < 18.8:
        build = "slim slender build"
    elif bmi < 22.8:
        build = "balanced athletic natural build"
    elif bmi < 25.8:
        build = "slightly broad healthy medium build"
    else:
        build = "solid sturdy fuller build"
    gender_en = (
        "young Vietnamese male fashion model"
        if gender == "MALE"
        else "young Vietnamese female fashion model"
        if gender == "FEMALE"
        else "young stylish Vietnamese unisex streetwear model"
    )
    return f"{gender_en}, {height_cm}cm tall, {weight_kg}kg ({build}), natural relaxed posture, authentic skin texture"


def recommend_size_from_measurements(
    products: List[Dict[str, Any]],
    gender: str,
    height_cm: int,
    weight_kg: int,
) -> Optional[str]:
    """Computes practical Vietnamese streetwear size recommendation grounded in real in-stock variants."""
    # Standard VN fashion sizing heuristic
    if gender == "FEMALE":
        if height_cm <= 158 and weight_kg <= 48:
            target = "S"
        elif height_cm <= 165 and weight_kg <= 56:
            target = "M"
        elif height_cm <= 172 and weight_kg <= 65:
            target = "L"
        else:
            target = "XL"
    else:
        if height_cm <= 165 and weight_kg <= 56:
            target = "S"
        elif height_cm <= 171 and weight_kg <= 64:
            target = "M"
        elif height_cm <= 178 and weight_kg <= 74:
            target = "L"
        elif height_cm <= 184 and weight_kg <= 84:
            target = "XL"
        else:
            target = "XXL"

    # Check if any apparel item actually carries sizes in stock
    size_candidates: List[str] = []
    for p in products:
        slot = _infer_garment_slot(str(p.get("name") or ""), str(p.get("subCategory") or ""))
        if slot == "BAG_ACCESSORY":
            continue
        in_stock_sizes = []
        for v in p.get("variants") or []:
            if int(v.get("stock") or 0) <= 0:
                continue
            attrs = v.get("attributes") or {}
            sz = str(attrs.get("size") or attrs.get("kích cỡ") or "").strip().upper()
            if sz and sz not in in_stock_sizes:
                in_stock_sizes.append(sz)
        if not in_stock_sizes:
            continue
        if target in in_stock_sizes:
            size_candidates.append(f"{p['name'][:36]}: khuyên chọn size **{target}** (còn hàng)")
        else:
            # Nearest fallback size in stock
            order = ["XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL"]
            t_idx = order.index(target) if target in order else 2
            best = min(
                in_stock_sizes,
                key=lambda s: abs((order.index(s) if s in order else 2) - t_idx),
            )
            size_candidates.append(f"{p['name'][:36]}: gợi ý size **{best}** (size {target} đang hết/không có)")

    if not size_candidates:
        return None
    if len(size_candidates) == 1:
        return f"Với vóc dáng {height_cm}cm · {weight_kg}kg → {size_candidates[0]}."
    return f"Với vóc dáng {height_cm}cm · {weight_kg}kg: " + " | ".join(size_candidates[:2]) + "."


def extract_tryon_hints_from_text(message: str) -> Dict[str, Any]:
    """Parses height, weight, gender, scene, and compare intent from natural Vietnamese chat."""
    low = (message or "").lower()
    height_cm = 170
    weight_kg = 60
    gender = "UNISEX"
    scene = "STUDIO"

    # Height patterns: "1m72", "1m7", "m75", "172cm", "cao 170"
    m_h1 = re.search(r"(?<!\d)1\s*[mM]\s*(\d{1,2})(?!\d)", low)
    m_h2 = re.search(r"(?<![a-z0-9])m(\d{2})(?!\d)", low)
    m_h3 = re.search(r"(?<!\d)(1[4-9]\d)\s*(?:cm)?(?!\d)", low)
    if m_h1:
        dec = m_h1.group(1)
        height_cm = 100 + (int(dec) * 10 if len(dec) == 1 else int(dec))
    elif m_h2:
        height_cm = 100 + int(m_h2.group(1))
    elif m_h3:
        height_cm = int(m_h3.group(1))

    # Weight patterns: "65kg", "65 kg", "65 cân", "nặng 58"
    m_w = re.search(r"(?<!\d)([3-9]\d|1[0-2]\d)\s*(?:kg|ký|cân)\b", low)
    if not m_w:
        m_w = re.search(r"nặng\s*([3-9]\d|1[0-2]\d)\b", low)
    if m_w:
        weight_kg = int(m_w.group(1))

    if any(k in low for k in ("nữ", "bạn gái", "con gái", "female", "chị", "nàng")):
        gender = "FEMALE"
        if not (m_h1 or m_h2 or m_h3):
            height_cm = 160
        if not m_w:
            weight_kg = 49
    elif any(k in low for k in ("nam", "bạn trai", "con trai", "male", "anh")):
        gender = "MALE"
        if not (m_h1 or m_h2 or m_h3):
            height_cm = 173
        if not m_w:
            weight_kg = 65

    if any(k in low for k in ("đi biển", "biển", "du lịch", "resort", "mùa hè", "bãi biển")):
        scene = "BEACH"
    elif any(k in low for k in ("công sở", "đi làm", "văn phòng", "office", "phỏng vấn", "họp")):
        scene = "OFFICE"
    elif any(k in low for k in ("tiệc", "dạ tiệc", "noel", "giáng sinh", "party", "sinh nhật", "hẹn hò tối")):
        scene = "PARTY"
    elif any(k in low for k in ("cafe", "cà phê", "coffee", "quán")):
        scene = "CAFE"
    elif any(k in low for k in ("dạo phố", "đi chơi", "street", "ra phố", "ngoài trời")):
        scene = "STREET"

    wants_compare = any(
        k in low for k in ("so sánh", " vs ", "hay mẫu", "2 mẫu", "hai mẫu", "mẫu nào hợp", "song song")
    )

    return {
        "heightCm": max(140, min(200, height_cm)),
        "weightKg": max(35, min(120, weight_kg)),
        "gender": gender,
        "scene": scene,
        "wantsCompare": wants_compare,
    }


class VirtualTryOnService:
    """
    Multimodal Virtual Try-On & Outfit Visualization Engine powered by Vertex AI Gemini Image
    (`gemini-nano-banana-2.1` primary with graceful fallback to `gemini-3.1-flash-image`).
    Supports:
      1. OUTFIT: 1–3 FASHION products styled onto a Vietnamese model matching height/weight/gender & scene
      2. PERSONAL: User-uploaded photo dressed in 1–3 FASHION products (strictly RAM-only, never stored!)
      3. COMPARE_AB: Side-by-side 2-panel comparison (Left = Sample A, Right = Sample B) on the same person
    """

    def __init__(self) -> None:
        self._http = httpx.Client(timeout=80.0, follow_redirects=True)
        self._img_fetch_cache: OrderedDict[str, bytes] = OrderedDict()
        self._result_cache: OrderedDict[str, Tuple[float, VirtualTryOnResultDto]] = OrderedDict()

    def _download_product_image(self, url: str) -> Optional[bytes]:
        if not url or not url.startswith(("http://", "https://")):
            return None
        if url in self._img_fetch_cache:
            self._img_fetch_cache.move_to_end(url)
            return self._img_fetch_cache[url]
        try:
            resp = self._http.get(url, timeout=15.0)
            if resp.status_code != 200 or not resp.content:
                return None
            clean_jpeg = _normalize_image_to_jpeg(resp.content, max_dim=768, quality=86)
            self._img_fetch_cache[url] = clean_jpeg
            while len(self._img_fetch_cache) > 64:
                self._img_fetch_cache.popitem(last=False)
            return clean_jpeg
        except Exception as exc:
            logger.warning("Failed to fetch product image %s: %s", url, exc)
            return None

    def _build_prompt(
        self,
        products: List[Dict[str, Any]],
        mode: str,
        gender: str,
        height_cm: int,
        weight_kg: int,
        scene: str,
        has_person_photo: bool,
        custom_note: Optional[str] = None,
    ) -> str:
        scene_desc = SCENE_PROMPTS.get(scene, SCENE_PROMPTS["STUDIO"])
        model_desc = _describe_body_build(gender, height_cm, weight_kg)
        extra_note = f"\nAdditional styling note from buyer: {custom_note.strip()[:220]}" if custom_note and custom_note.strip() else ""

        if mode == "COMPARE_AB" and len(products) >= 2:
            p_a, p_b = products[0], products[1]
            person_clause = (
                "Use the EXACT same person (preserving their exact face, hairstyle, skin tone, and body build) "
                "from the [REFERENCE PERSON PHOTO] on BOTH the left panel and the right panel."
                if has_person_photo
                else f"Use the EXACT SAME {model_desc} on BOTH the left panel and the right panel (identical face, hairstyle, pose, body proportions, and camera distance)."
            )
            return (
                "Create a single ultra-realistic, high-fashion 2026 e-commerce SIDE-BY-SIDE COMPARISON photograph "
                "(clean vertical split into 2 equal panels: LEFT PANEL and RIGHT PANEL).\n"
                f"- SUBJECT CONSISTENCY: {person_clause}\n"
                f"- LEFT PANEL (Sample A): The person is wearing/carrying the exact product shown in [SAMPLE A] ({p_a.get('name')}). "
                "Faithfully reproduce the exact garment color, fabric texture, wash, cut, collar/details, or bag design from [SAMPLE A]. "
                "Pair any missing piece (e.g., plain neutral pants if A is a top, or plain white tee if A is pants/bag) consistently.\n"
                f"- RIGHT PANEL (Sample B): The exact same person in the same neutral pose wearing/carrying the exact product shown in [SAMPLE B] ({p_b.get('name')}). "
                "Faithfully reproduce the exact garment color, fabric texture, wash, cut, collar/details, or bag design from [SAMPLE B], keeping the complementary basic piece identical to the left panel so the buyer compares A vs B fairly.\n"
                f"- ENVIRONMENT: {scene_desc}\n"
                "- FRAMING & LABELS: Full-body editorial framing showing complete outfit clearly on both sides. "
                "Place only a tiny, sleek, minimalist square badge 'A' in the top-left corner of the left panel and 'B' in the top-left corner of the right panel. "
                "No other text, no prices, no watermarks, no extra clutter."
                f"{extra_note}"
            )

        # OUTFIT or PERSONAL mode (1–3 items)
        slots = [_infer_garment_slot(str(p.get("name") or ""), str(p.get("subCategory") or "")) for p in products]
        items_lines = []
        for idx, (p, slot) in enumerate(zip(products, slots), start=1):
            items_lines.append(f"  * [PRODUCT {idx}] ({slot}): {p.get('name')}")
        items_block = "\n".join(items_lines)

        missing_hints = []
        has_set = "FULL_SET" in slots
        if not has_set and "TOP" not in slots:
            missing_hints.append("a clean plain unbranded off-white heavyweight cotton t-shirt")
        if not has_set and "BOTTOM" not in slots:
            missing_hints.append("clean relaxed neutral charcoal or light-beige casual trousers")
        complementary_clause = (
            f"Since the selected item(s) don't cover every garment slot, complete the outfit naturally with {', '.join(missing_hints)} and minimalist clean sneakers so the selected product(s) stand out clearly."
            if missing_hints
            else "Complete the look with clean minimalist sneakers matching the outfit tone."
        )

        if has_person_photo:
            subject_clause = (
                "DRESS THE EXACT PERSON from [REFERENCE PERSON PHOTO]. "
                "Strictly preserve their exact face, facial features, expression, hairstyle, skin tone, and natural body proportions. "
                "Replace only their clothing/accessories naturally with the exact product(s) listed below, ensuring anatomically accurate draping, realistic fabric creases, and matched shadows."
            )
        else:
            subject_clause = (
                f"Photorealistic full-body 3:4 portrait fashion lookbook photograph of a {model_desc}, "
                "standing naturally facing slightly angled toward camera so the full silhouette, fit, drape, and accessories are clearly visible."
            )

        has_bag = "BAG_ACCESSORY" in slots
        bag_clause = (
            "- BAG/ACCESSORY VISIBILITY: Have the subject wear or carry the backpack/bag naturally on one shoulder slightly angled toward the camera so the front pocket, silhouette, material, and any embossed/printed logo of the bag remain clearly visible without hiding the shirt chest details.\n"
            if has_bag
            else ""
        )

        return (
            "Generate a single ultra-realistic, commercial 2026 fashion lookbook virtual try-on photograph.\n"
            f"- SUBJECT: {subject_clause}\n"
            f"- EXACT CATALOG ITEMS TO WEAR/CARRY:\n{items_block}\n"
            "- FAITHFULNESS: Strictly preserve the exact color, fabric texture, wash, silhouette, fit, print/embroidery/embossed logo, and design details of every [PRODUCT] reference image. Do NOT invent random logos or change garment colors.\n"
            f"{bag_clause}"
            f"- STYLING: {complementary_clause}\n"
            f"- SETTING & LIGHTING: {scene_desc}\n"
            "- QUALITY: Crisp natural editorial photography, natural hands & anatomy, realistic fabric folds, ZERO text overlays, ZERO brand watermarks, ZERO collage borders."
            f"{extra_note}"
        )

    def _call_vertex_image_generation(
        self,
        parts: List[Dict[str, Any]],
        aspect_ratio: str = "3:4",
    ) -> Tuple[bytes, str]:
        """Invokes Vertex AI (or AI Studio fallback) `gemini-nano-banana-2.1` with `responseModalities: ['TEXT', 'IMAGE']`."""
        vertex_auth = gemini_client._get_vertex_auth()
        headers: Dict[str, str] = {"Content-Type": "application/json"}
        api_key = os.getenv("GEMINI_API_KEY", "").strip()

        if vertex_auth is None and not api_key:
            raise RuntimeError(
                "Chưa cấu hình khóa Vertex AI (`backend/gcp-vertex-sa.json`) hoặc `GEMINI_API_KEY` để tạo ảnh mặc thử."
            )

        payload: Dict[str, Any] = {
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {
                "responseModalities": ["TEXT", "IMAGE"],
                "temperature": 0.35,
            },
        }
        # Note: aspectRatio hint passed inside prompt + imageConfig when supported
        if aspect_ratio:
            payload["generationConfig"]["imageConfig"] = {"aspectRatio": aspect_ratio}

        last_err = "Không nhận được ảnh từ Vertex AI."
        seen_models: List[str] = []
        for model in IMAGE_MODEL_FALLBACKS:
            if model in seen_models:
                continue
            seen_models.append(model)
            if vertex_auth is not None:
                project_id, token = vertex_auth
                url = (
                    f"https://aiplatform.googleapis.com/v1/projects/{project_id}/locations/global"
                    f"/publishers/google/models/{model}:generateContent"
                )
                headers["Authorization"] = f"Bearer {token}"
            else:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"

            try:
                resp = self._http.post(url, headers=headers, json=payload, timeout=75.0)
                if resp.status_code == 400 and "imageConfig" in resp.text:
                    # Retry cleanly without imageConfig if model variant doesn't accept it
                    fallback_payload = {
                        "contents": payload["contents"],
                        "generationConfig": {"responseModalities": ["TEXT", "IMAGE"], "temperature": 0.35},
                    }
                    resp = self._http.post(url, headers=headers, json=fallback_payload, timeout=75.0)

                if resp.status_code != 200:
                    last_err = f"HTTP {resp.status_code}: {resp.text[:220]}"
                    logger.warning("Try-on model %s failed: %s", model, last_err)
                    continue

                data = resp.json()
                for cand in data.get("candidates") or []:
                    for part in (cand.get("content") or {}).get("parts") or []:
                        inline = part.get("inlineData") or part.get("inline_data")
                        if inline and inline.get("data"):
                            raw_img = base64.b64decode(inline["data"])
                            return raw_img, model
                last_err = "Model trả phản hồi text nhưng không sinh ra ảnh (có thể do bộ lọc an toàn ảnh người)."
            except Exception as exc:
                last_err = str(exc)
                logger.warning("Try-on call error on %s: %s", model, exc)

        raise RuntimeError(f"Không thể tạo ảnh mặc thử lúc này ({last_err}). Vui lòng thử lại sau ít giây.")

    def _build_stylist_note(
        self,
        products: List[Dict[str, Any]],
        mode: str,
        gender: str,
        height_cm: int,
        weight_kg: int,
        scene: str,
        used_personal_photo: bool,
        size_rec: Optional[str],
    ) -> str:
        scene_vi = SCENE_LABELS_VI.get(scene, "Studio")
        gender_vi = GENDER_LABELS_VI.get(gender, "Unisex")
        lines: List[str] = []

        if mode == "COMPARE_AB" and len(products) >= 2:
            p_a, p_b = products[0], products[1]
            price_a = min((int(v.get("sellingPrice") or 0) for v in (p_a.get("variants") or []) if int(v.get("sellingPrice") or 0) > 0), default=0)
            price_b = min((int(v.get("sellingPrice") or 0) for v in (p_b.get("variants") or []) if int(v.get("sellingPrice") or 0) > 0), default=0)
            lines.append(
                f"Đã dựng ảnh **so sánh mặc thử song song** trên cùng một dáng ({'ảnh của bạn' if used_personal_photo else f'{gender_vi} · {height_cm}cm · {weight_kg}kg'}) tại bối cảnh **{scene_vi}**:"
            )
            lines.append(f"- **Mẫu A (bên trái):** {p_a.get('name')} ({price_a:,}đ)".replace(",", "."))
            lines.append(f"- **Mẫu B (bên phải):** {p_b.get('name')} ({price_b:,}đ)".replace(",", "."))
        else:
            names = " + ".join(str(p.get("name") or "")[:44] for p in products)
            subject_str = (
                "trực tiếp lên ảnh của bạn (ảnh xử lý trên RAM, không lưu trữ)"
                if used_personal_photo
                else f"lên dáng mẫu {gender_vi} ({height_cm}cm · {weight_kg}kg)"
            )
            lines.append(f"Đã tạo ảnh mặc thử **{names}** {subject_str} trong bối cảnh **{scene_vi}**.")

        if size_rec:
            lines.append(f"- **Gợi ý chọn size:** {size_rec}")

        # Add real BamiBERT trust/shield notes if any product has warning or strong trust
        shield_notes: List[str] = []
        for p in products:
            rs = p.get("reviewSummary") or {}
            shield = rs.get("skuShield")
            trust_pct = rs.get("trustScorePercent")
            if isinstance(shield, dict) and shield.get("status") == "WARNING":
                shield_notes.append(f"Lưu ý BamiBERT cho {str(p.get('name'))[:32]}: {shield.get('title')}")
            elif isinstance(trust_pct, (int, float)) and int(rs.get("reviewCount") or 0) > 0:
                shield_notes.append(
                    f"{str(p.get('name'))[:30]} đạt độ tin cậy **{int(trust_pct)}%** ({rs.get('reviewCount')} review thực)"
                )
        if shield_notes:
            lines.append(f"- **Kiểm chứng BamiBERT:** {'; '.join(shield_notes[:2])}.")

        return "\n".join(lines)

    def generate_tryon(
        self,
        product_ids: List[str],
        mode: str = "OUTFIT",
        gender: str = "UNISEX",
        height_cm: int = 170,
        weight_kg: int = 60,
        scene: str = "STUDIO",
        person_image_bytes: Optional[bytes] = None,
        custom_note: Optional[str] = None,
        on_progress: Optional[Callable[[str, str], None]] = None,
    ) -> VirtualTryOnResultDto:
        t0 = time.perf_counter()

        clean_ids: List[str] = []
        for pid in product_ids:
            p = str(pid or "").strip()
            if p and p not in clean_ids:
                clean_ids.append(p)
        clean_ids = clean_ids[:3]
        if not clean_ids:
            raise ValueError("Vui lòng chọn ít nhất 1 sản phẩm Thời trang & Phụ kiện để mặc thử.")

        norm_mode = (mode or "OUTFIT").upper().strip()
        if norm_mode not in ("OUTFIT", "COMPARE_AB", "PERSONAL"):
            norm_mode = "OUTFIT"
        if norm_mode == "COMPARE_AB" and len(clean_ids) < 2:
            raise ValueError("Chế độ So sánh mặc thử A vs B cần chọn đúng 2 sản phẩm Thời trang.")
        if norm_mode == "COMPARE_AB":
            clean_ids = clean_ids[:2]

        norm_gender = (gender or "UNISEX").upper().strip()
        if norm_gender not in ("MALE", "FEMALE", "UNISEX"):
            norm_gender = "UNISEX"
        norm_scene = (scene or "STUDIO").upper().strip()
        if norm_scene not in SCENE_PROMPTS:
            norm_scene = "STUDIO"
        height_cm = max(140, min(200, int(height_cm or 170)))
        weight_kg = max(35, min(120, int(weight_kg or 60)))

        # Validate person photo (RAM only)
        clean_person_jpeg: Optional[bytes] = None
        person_hash = "no-person"
        if person_image_bytes:
            if len(person_image_bytes) > MAX_PERSON_IMAGE_BYTES:
                raise ValueError("Ảnh cá nhân vượt quá giới hạn 5MB. Vui lòng chọn ảnh nhẹ hơn.")
            try:
                clean_person_jpeg = _normalize_image_to_jpeg(person_image_bytes, max_dim=896, quality=86)
                person_hash = hashlib.sha256(clean_person_jpeg).hexdigest()[:16]
            except Exception as exc:
                raise ValueError("Không thể đọc định dạng ảnh cá nhân (chỉ hỗ trợ JPG/PNG/WebP).") from exc
            if norm_mode == "OUTFIT":
                norm_mode = "PERSONAL"

        if on_progress:
            on_progress("tryon_catalog", "Đang tải ảnh thật của sản phẩm từ kho dữ liệu...")

        # Resolve products from MongoDB & enforce FASHION-only scope
        products: List[Dict[str, Any]] = []
        non_fashion_names: List[str] = []
        for pid in clean_ids:
            prod = catalog_rag_tools.get_product_by_id(pid)
            if not prod:
                continue
            if str(prod.get("category") or "").upper() != "FASHION":
                non_fashion_names.append(str(prod.get("name") or pid))
                continue
            products.append(prod)

        if non_fashion_names and not products:
            raise ValueError(
                f"Phòng Thử Đồ AI hiện hỗ trợ chuyên sâu cho **Thời trang & Phụ kiện (FASHION)** "
                f"(chưa hỗ trợ thử trực tiếp sản phẩm mỹ phẩm/skincare như: {', '.join(non_fashion_names[:2])})."
            )
        if not products:
            raise ValueError("Không tìm thấy sản phẩm Thời trang hợp lệ trong hệ thống.")
        if norm_mode == "COMPARE_AB" and len(products) < 2:
            raise ValueError("Cần ít nhất 2 sản phẩm Thời trang hợp lệ để dựng ảnh so sánh mặc thử A vs B.")

        # Check LRU cache
        cache_key_raw = "|".join([
            norm_mode,
            ",".join(p["id"] for p in products),
            norm_gender,
            str(height_cm),
            str(weight_kg),
            norm_scene,
            person_hash,
            (custom_note or "").strip().lower()[:120],
        ])
        cache_key = hashlib.sha256(cache_key_raw.encode("utf-8")).hexdigest()
        now_ts = time.time()
        cached = self._result_cache.get(cache_key)
        if cached and (now_ts - cached[0]) <= TRYON_CACHE_TTL_SEC:
            self._result_cache.move_to_end(cache_key)
            hit_dto = cached[1].model_copy(
                update={
                    "cacheHit": True,
                    "latencyMs": round((time.perf_counter() - t0) * 1000.0, 1),
                }
            )
            return hit_dto

        # Fetch real product photos
        product_jpegs: List[Tuple[Dict[str, Any], bytes]] = []
        for p in products:
            imgs = p.get("images") or []
            img_bytes = self._download_product_image(str(imgs[0])) if imgs else None
            if img_bytes:
                product_jpegs.append((p, img_bytes))

        if not product_jpegs:
            raise ValueError("Sản phẩm được chọn chưa có ảnh gốc rõ nét để AI dựng ảnh mặc thử.")

        if on_progress:
            step_msg = (
                "Đang dựng ảnh so sánh mặc thử A vs B bằng Gemini Image AI..."
                if norm_mode == "COMPARE_AB"
                else "Đang ghép sản phẩm lên ảnh của bạn bằng Gemini Image AI..."
                if clean_person_jpeg is not None
                else "Đang dựng dáng & mặc thử bộ đồ bằng Gemini Image AI..."
            )
            on_progress("tryon_generate", step_msg)

        prompt_text = self._build_prompt(
            products=[p for p, _ in product_jpegs],
            mode=norm_mode,
            gender=norm_gender,
            height_cm=height_cm,
            weight_kg=weight_kg,
            scene=norm_scene,
            has_person_photo=clean_person_jpeg is not None,
            custom_note=custom_note,
        )

        # Assemble multimodal parts
        parts: List[Dict[str, Any]] = [{"text": prompt_text}]
        if clean_person_jpeg is not None:
            parts.append({"text": "[REFERENCE PERSON PHOTO]:"})
            parts.append(
                {
                    "inlineData": {
                        "mimeType": "image/jpeg",
                        "data": base64.b64encode(clean_person_jpeg).decode("ascii"),
                    }
                }
            )
        for idx, (p, img_bytes) in enumerate(product_jpegs, start=1):
            label = (
                f"[SAMPLE {'A' if idx == 1 else 'B'} - {p.get('name')}]:"
                if norm_mode == "COMPARE_AB"
                else f"[PRODUCT {idx} - {p.get('name')}]:"
            )
            parts.append({"text": label})
            parts.append(
                {
                    "inlineData": {
                        "mimeType": "image/jpeg",
                        "data": base64.b64encode(img_bytes).decode("ascii"),
                    }
                }
            )

        aspect_ratio = "4:3" if norm_mode == "COMPARE_AB" else "3:4"
        raw_generated, model_used = self._call_vertex_image_generation(parts, aspect_ratio=aspect_ratio)

        # Compress generated image cleanly to high-quality JPEG (~160-240KB) for fast UI display
        final_jpeg = _normalize_image_to_jpeg(raw_generated, max_dim=1152, quality=88)
        image_data_url = f"data:image/jpeg;base64,{base64.b64encode(final_jpeg).decode('ascii')}"

        if on_progress:
            on_progress("tryon_finalize", "Đang tổng hợp gợi ý chọn size & kiểm chứng BamiBERT...")

        size_rec = recommend_size_from_measurements(products, norm_gender, height_cm, weight_kg)
        stylist_note = self._build_stylist_note(
            products=products,
            mode=norm_mode,
            gender=norm_gender,
            height_cm=height_cm,
            weight_kg=weight_kg,
            scene=norm_scene,
            used_personal_photo=clean_person_jpeg is not None,
            size_rec=size_rec,
        )
        cards: List[RecommendedProductCardDto] = [build_recommended_product_card(p) for p in products]

        result = VirtualTryOnResultDto(
            imageDataUrl=image_data_url,
            mode=norm_mode,
            scene=norm_scene,
            gender=norm_gender,
            heightCm=height_cm,
            weightKg=weight_kg,
            usedPersonalPhoto=clean_person_jpeg is not None,
            stylistNote=stylist_note,
            sizeRecommendation=size_rec,
            modelUsed=model_used,
            latencyMs=round((time.perf_counter() - t0) * 1000.0, 1),
            cacheHit=False,
            products=cards,
        )

        self._result_cache[cache_key] = (time.time(), result)
        while len(self._result_cache) > MAX_TRYON_CACHE:
            self._result_cache.popitem(last=False)

        return result


virtual_tryon_service = VirtualTryOnService()
