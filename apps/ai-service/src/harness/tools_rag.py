import os
import re
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from dotenv import load_dotenv

from .query_understanding import analyze_shopping_query

# Load root .env if present
WORKSPACE_ROOT = Path(__file__).resolve().parents[4]
load_dotenv(WORKSPACE_ROOT / ".env")

# Public-only fallback aligned with apps/backend/src/database/seed-sprint1.ts
FALLBACK_SHOPS: List[Dict[str, Any]] = [
    {
        "id": "aaaa1111-1111-4111-8111-111111111111",
        "name": "Shop Thời Trang A (Việt Hàn Style)",
        "policyAndPromotions": (
            "Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. "
            "Không có chương trình đồng giá 1.000đ."
        ),
        "status": "ACTIVE",
    },
    {
        "id": "bbbb2222-2222-4222-8222-222222222222",
        "name": "Shop Mỹ Phẩm B (Glow Beauty)",
        "policyAndPromotions": (
            "Tặng kèm 1 bông tẩy trang mini cho đơn từ 250.000đ. Cam kết hàng chính hãng 100%."
        ),
        "status": "ACTIVE",
    },
]

FALLBACK_PRODUCTS: List[Dict[str, Any]] = [
    {
        "id": "11111111-1111-4111-8111-111111111101",
        "shopId": "aaaa1111-1111-4111-8111-111111111111",
        "shopName": "Shop Thời Trang A (Việt Hàn Style)",
        "category": "FASHION",
        "name": "Áo Thun Cotton Compact Form Rộng",
        "description": "Áo thun 100% cotton thoáng mát, giữ form tốt sau nhiều lần giặt.",
        "policyAndPromotions": (
            "Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. "
            "Không có chương trình đồng giá 1.000đ."
        ),
        "status": "ACTIVE",
        "variants": [
            {
                "id": "22222222-1111-4111-8111-111111111101",
                "skuCode": "AO-COTTON-TRANG-M",
                "attributes": {"color": "Trắng", "size": "M"},
                "sellingPrice": 199000,
                "stock": 25,
            },
            {
                "id": "22222222-1111-4111-8111-111111111102",
                "skuCode": "AO-COTTON-DEN-L",
                "attributes": {"color": "Đen", "size": "L"},
                "sellingPrice": 199000,
                "stock": 18,
            },
        ],
    },
    {
        "id": "11111111-2222-4222-8222-222222222201",
        "shopId": "bbbb2222-2222-4222-8222-222222222222",
        "shopName": "Shop Mỹ Phẩm B (Glow Beauty)",
        "category": "LIPSTICK",
        "name": "Son Kem Lì Nhung Mịn Velvet Tint",
        "description": "Son kem lì lên màu chuẩn, lâu trôi 6-8 tiếng, không gây khô môi.",
        "policyAndPromotions": (
            "Tặng kèm 1 bông tẩy trang mini cho đơn từ 250.000đ. Cam kết hàng chính hãng 100%."
        ),
        "status": "ACTIVE",
        "variants": [
            {
                "id": "22222222-2222-4222-8222-222222222201",
                "skuCode": "SON-VELVET-01-DO-DAT",
                "attributes": {"shade": "#01 Đỏ Đất", "weight": "4.5g"},
                "sellingPrice": 245000,
                "stock": 40,
            }
        ],
    },
    {
        "id": "11111111-3333-4333-8333-333333333301",
        "shopId": "bbbb2222-2222-4222-8222-222222222222",
        "shopName": "Shop Mỹ Phẩm B (Glow Beauty)",
        "category": "SKINCARE",
        "name": "Serum Cấp Ẩm Phục Hồi Da B5 + HA",
        "description": "Tinh chất cấp ẩm sâu, làm dịu da nhạy cảm, thấm nhanh không nhờn rít.",
        "policyAndPromotions": (
            "Giảm 15.000đ khi mua kèm kem dưỡng. Hỗ trợ tư vấn loại da miễn phí."
        ),
        "status": "ACTIVE",
        "variants": [
            {
                "id": "22222222-3333-4333-8333-333333333301",
                "skuCode": "SERUM-B5-30ML",
                "attributes": {"volume": "30ml", "skinType": "Mọi loại da"},
                "sellingPrice": 320000,
                "stock": 15,
            }
        ],
    },
]


class CatalogRagTools:
    """
    Layers 2 & 3 (RAG & TOOL_CALL): Queries only ACTIVE public catalog & real `policyAndPromotions`
    from MongoDB Atlas (`dacn2_marketplace`), stripping internal metadata fields.
    """

    def __init__(self) -> None:
        self._db = None
        self._db_checked = False

    @staticmethod
    def _offline_catalog() -> bool:
        return (
            os.getenv("HARNESS_OFFLINE", "false").lower() == "true"
            or os.getenv("ENABLE_DB", "true").lower() != "true"
            or not os.getenv("MONGODB_URI", "").strip()
        )

    def _get_db(self):
        if self._offline_catalog():
            return None
        if self._db_checked:
            return self._db
        self._db_checked = True
        uri = os.environ["MONGODB_URI"].strip()

        try:
            import dns.resolver
            from pymongo import MongoClient

            # Ensure public DNS for Windows SRV resolution
            dns.resolver.default_resolver = dns.resolver.Resolver(configure=False)
            dns.resolver.default_resolver.nameservers = ["8.8.8.8", "1.1.1.1"]

            client = MongoClient(uri, serverSelectionTimeoutMS=3000)
            client.admin.command("ping")
            db_name = uri.rsplit("/", 1)[-1].split("?")[0] or "dacn2_marketplace"
            self._db = client[db_name]
        except Exception:
            self._db = None
        return self._db

    @staticmethod
    def _strip_secret_fields(product: Dict[str, Any]) -> Dict[str, Any]:
        """Defense-in-depth: guarantee internal metadata & heavy 512d vectors never enter AI context."""
        sanitized = {
            k: v
            for k, v in product.items()
            if k
            not in {
                "version",
                "ownerId",
                "adminRestricted",
                "adminRestrictionCaseId",
                "passwordHash",
                "visualEmbedding",
                "visualEmbeddingModel",
                "visualEmbeddingUpdatedAt",
            }
        }
        sanitized["id"] = str(sanitized.pop("_id", sanitized.get("id", "")))
        clean_variants = []
        for v in sanitized.get("variants", []):
            v_copy = {k: val for k, val in v.items() if k != "version"}
            clean_variants.append(v_copy)
        sanitized["variants"] = clean_variants
        return sanitized

    @staticmethod
    def _is_public_catalog_entry(doc: Dict[str, Any]) -> bool:
        return doc.get("status") == "ACTIVE" and doc.get("adminRestricted") is not True

    def _public_shops(self, db, shop_ids: set[str]) -> Dict[str, Dict[str, Any]]:
        if not shop_ids:
            return {}
        if db is not None:
            docs = db["shops"].find(
                {"_id": {"$in": list(shop_ids)}, "status": "ACTIVE", "adminRestricted": {"$ne": True}},
                {"name": 1, "policyAndPromotions": 1, "status": 1, "adminRestricted": 1},
            )
        elif self._offline_catalog():
            docs = (s for s in FALLBACK_SHOPS if s["id"] in shop_ids)
        else:
            return {}
        return {
            str(doc.get("_id", doc.get("id"))): doc
            for doc in docs
            if self._is_public_catalog_entry(doc)
        }

    def _public_products(
        self,
        *,
        shop_id: Optional[str] = None,
        product_ids: Optional[set[str]] = None,
        category: Optional[str] = None,
        require_embedding: bool = False,
    ) -> List[Dict[str, Any]]:
        if product_ids is not None and not product_ids:
            return []
        db = self._get_db()
        if db is not None:
            mongo_filter: Dict[str, Any] = {"status": "ACTIVE", "adminRestricted": {"$ne": True}}
            if shop_id:
                mongo_filter["shopId"] = shop_id
            if product_ids is not None:
                mongo_filter["_id"] = {"$in": list(product_ids)}
            if category:
                mongo_filter["category"] = category
            if require_embedding:
                mongo_filter["visualEmbedding"] = {"$exists": True}
            docs = db["products"].find(mongo_filter)
        elif self._offline_catalog():
            docs = (
                p for p in FALLBACK_PRODUCTS
                if (not shop_id or p["shopId"] == shop_id)
                and (product_ids is None or p["id"] in product_ids)
                and (not category or p["category"] == category)
                and (not require_embedding or p.get("visualEmbedding"))
            )
        else:
            return []
        active_products = [doc for doc in docs if self._is_public_catalog_entry(doc)]
        public_shops = self._public_shops(
            db, {doc["shopId"] for doc in active_products if doc.get("shopId")}
        )
        return [doc for doc in active_products if doc.get("shopId") in public_shops]

    def get_public_product_ids(self, product_ids: set[str], shop_id: Optional[str]) -> set[str]:
        return {
            str(doc.get("_id", doc.get("id")))
            for doc in self._public_products(product_ids=product_ids, shop_id=shop_id)
        }

    def get_product_by_id(self, product_id: str) -> Optional[Dict[str, Any]]:
        if not product_id:
            return None
        docs = self._public_products(product_ids={product_id})
        return self._strip_secret_fields(docs[0]) if docs else None

    def get_product_review_snippets(
        self, product_id: str, limit: int = 5
    ) -> List[Dict[str, Any]]:
        """Fetches recent verified non-suspicious customer review snippets for grounded Q&A."""
        if not product_id:
            return []
        db = self._get_db()
        if db is None:
            return []
        try:
            if not self.get_product_by_id(product_id):
                return []
            cursor = (
                db["reviews"]
                .find(
                    {
                        "productId": product_id,
                        "isHiddenByAdmin": {"$ne": True},
                    },
                    {
                        "buyerDisplayName": 1,
                        "rating": 1,
                        "content": 1,
                        "skuCode": 1,
                        "aiSummary.isSuspicious": 1,
                        "aiSummary.aspects": 1,
                        "revision": 1,
                        "moderation": 1,
                    },
                )
                .sort("createdAt", -1)
                .limit(limit * 2)
            )
            docs = list(cursor)

            def suspicious(d):
                moderation = d.get("moderation") or {}
                cleared = moderation.get("clearedFlag") and moderation.get("revision") == d.get("revision")
                return bool((d.get("aiSummary") or {}).get("isSuspicious") and not cleared)

            chosen = [d for d in docs if not suspicious(d)][:limit]
            return [
                {
                    "buyer": d.get("buyerDisplayName", "Khách hàng"),
                    "rating": int(d.get("rating", 5)),
                    "content": (d.get("content") or "")[:240],
                    "variant": d.get("skuCode") or "",
                    "isSuspicious": False,
                }
                for d in chosen
            ]
        except Exception:
            return []

    def search_by_visual_embedding(
        self,
        query_embedding: List[float],
        shop_id: Optional[str] = None,
        category: Optional[str] = None,
        min_price: Optional[int] = None,
        max_price: Optional[int] = None,
        limit: int = 4,
    ) -> List[Tuple[float, Dict[str, Any]]]:
        """
        Searches ACTIVE products on Atlas by 512d CLIP cosine similarity for multimodal chat.
        Respects SHOP_SCOPED RBAC and optional price/category bounds.
        """
        if not query_embedding:
            return []
        docs = self._public_products(shop_id=shop_id, category=category, require_embedding=True)
        scored: List[Tuple[float, Dict[str, Any]]] = []
        for doc in docs:
            vec = doc.get("visualEmbedding") or []
            if len(vec) != len(query_embedding):
                continue
            variants = doc.get("variants") or []
            if min_price is not None or max_price is not None:
                ok_var = [
                    v
                    for v in variants
                    if (min_price is None or int(v.get("sellingPrice", 0)) >= min_price)
                    and (max_price is None or int(v.get("sellingPrice", 0)) <= max_price)
                ]
                if not ok_var:
                    continue
            sim = sum(a * b for a, b in zip(query_embedding, vec))
            sim_pct = round(max(0.0, min(1.0, float(sim))) * 100.0, 1)
            scored.append((sim_pct, self._strip_secret_fields(doc)))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        return scored[:limit]

    def get_shop_info(self, shop_id: str) -> Optional[Dict[str, Any]]:
        doc = self._public_shops(self._get_db(), {shop_id}).get(shop_id)
        if not doc:
            return None
        return {
            "id": shop_id,
            "name": doc["name"],
            "policyAndPromotions": doc.get("policyAndPromotions", ""),
            "status": doc["status"],
        }

    def get_other_shop_names(self, current_shop_id: str) -> List[str]:
        db = self._get_db()
        if db is not None:
            docs = db["shops"].find({"_id": {"$ne": current_shop_id}}, {"name": 1})
            names = [d["name"] for d in docs if d.get("name")]
            if names:
                return names
        return [s["name"] for s in FALLBACK_SHOPS if s["id"] != current_shop_id]

    def search_public_products(
        self,
        query: str,
        shop_id: Optional[str] = None,
        in_stock_only: bool = False,
    ) -> List[Dict[str, Any]]:
        results = [self._strip_secret_fields(doc) for doc in self._public_products(shop_id=shop_id)]

        lowered = query.lower().strip()
        min_price, max_price = extract_price_bounds(lowered)
        if "còn hàng" in lowered:
            in_stock_only = True

        if min_price is not None or max_price is not None or in_stock_only:
            filtered_by_sku: List[Dict[str, Any]] = []
            for item in results:
                matching_variants = []
                for v in item.get("variants", []):
                    price = int(v.get("sellingPrice", 0))
                    stock = int(v.get("stock", 0))
                    if min_price is not None and price < min_price:
                        continue
                    if max_price is not None and price > max_price:
                        continue
                    if in_stock_only and stock <= 0:
                        continue
                    matching_variants.append(v)
                if matching_variants:
                    item_copy = dict(item)
                    item_copy["variants"] = matching_variants
                    filtered_by_sku.append(item_copy)
            results = filtered_by_sku

        if not lowered:
            return results

        query_hints = analyze_shopping_query(lowered)
        if query_hints.is_unavailable_non_catalog:
            return []

        # Optional gender pre-filter when buyer explicitly asks for Men's or Women's fashion
        asks_female = bool(
            re.search(r"(?<!\w)(?:thời trang nữ|đồ nữ|cho nữ|bạn nữ|phụ nữ|nữ)(?!\w)", lowered)
        ) or query_hints.inferred_gender == "FEMALE"
        asks_male = bool(
            re.search(r"(?<!\w)(?:thời trang nam|đồ nam|cho nam|bạn nam|nam giới|nam)(?!\w)", lowered)
        ) or query_hints.inferred_gender == "MALE"
        if asks_female and not asks_male:
            results = [
                item
                for item in results
                if str(item.get("targetGender") or "UNISEX").upper() in {"FEMALE", "UNISEX"}
            ]
        elif asks_male and not asks_female:
            results = [
                item
                for item in results
                if str(item.get("targetGender") or "UNISEX").upper() in {"MALE", "UNISEX"}
            ]

        if query_hints.preferred_categories:
            cat_filtered = [
                item
                for item in results
                if str(item.get("category") or "").upper() in query_hints.preferred_categories
            ]
            if cat_filtered:
                results = cat_filtered

        if query_hints.avoid_keywords:
            clean_res = [
                item
                for item in results
                if not any(
                    bad in unicodedata.normalize("NFC", str(item.get("name") or "")).lower()
                    for bad in query_hints.avoid_keywords
                )
            ]
            if clean_res:
                results = clean_res

        # Strip price, body measurement, trip duration, and non-product event/place phrases before single-word matching
        cleaned_query = PRICE_TOKEN_STRIP_REGEX.sub(" ", lowered)
        cleaned_query = BODY_AND_DURATION_STRIP_REGEX.sub(" ", cleaned_query)
        cleaned_query = NON_PRODUCT_PHRASE_STRIP_REGEX.sub(" ", cleaned_query)

        stopwords = {
            "shop", "có", "không", "là", "gì", "bao", "nhiêu", "giá", "bán",
            "tìm", "giúp", "tôi", "mình", "bạn", "cho", "hỏi", "với", "một",
            "bộ", "cái", "chiếc", "của", "này", "đó", "kia", "ở", "tại", "và",
            "hoặc", "còn", "nhé", "ạ", "nào", "thế", "sao", "về", "sản", "phẩm",
            "chất", "liệu", "thành", "phần", "mô", "tả", "tư", "vấn", "gợi",
            "mua", "dùng", "nên", "đang", "sàn", "khách", "khen", "chê", "ảo",
            "seeding", "nhận", "xét", "so", "sánh", "nha", "ơi", "rẻ", "đắt",
            "được", "đánh", "cao", "tốt", "nhất", "nhiều", "sao", "review", "vài",
            "dưới", "trên", "từ", "đến", "khoảng", "tầm", "quá", "tối", "đa", "thiểu",
            "trở", "xuống", "lên", "hàng", "mẫu", "loại", "món", "hiện", "những",
            "phân", "tồn", "kho", "đổi", "trả", "chính", "sách", "khuyến", "mãi",
            "xây", "dễ", "kiểu", "hằng", "ngày", "chọn", "muốn", "cần", "ưu",
            "tiên", "hơn", "kinh", "phí", "ngân", "đi", "chính", "combo", "routine",
            "tiết", "kiệm", "vừa", "tương", "tự", "nữa", "thêm", "xem", "chi", "tiết",
            "cuối", "tuần", "đêm", "nặng", "cân", "sắp", "mặc", "sang", "nhỉ",
            "thì", "mà", "thân", "hợp", "phù", "rưỡi", "mấy", "khoảng",
            "chuẩn", "bị", "tháng", "năm", "khi", "lúc", "trước", "sau", "bay",
            "phối", "bắn", "tiệc", "chơi",
        }
        tokens = [
            t.strip("?!.,;:-/")
            for t in cleaned_query.split()
            if len(t.strip("?!.,;:-/")) >= 2 and t.strip("?!.,;:-/") not in stopwords
        ]
        if not tokens and not query_hints.boost_keywords:
            return results

        cat_aliases = {
            "FASHION": "thời trang tủ đồ phối đồ outfit mặc dạo phố đi làm đi học",
            "LIPSTICK": "son môi trang điểm mỹ phẩm makeup đi chơi đi tiệc",
            "SKINCARE": "skincare chăm sóc da mỹ phẩm dưỡng da routine da dầu da mụn da nhạy cảm",
        }
        is_wardrobe_mix = query_hints.is_outfit_mix or bool(
            re.search(
                r"(?:phối.{0,24}(?:đồ|áo|quần|bộ|set|outfit)|lên\s*đồ|mix\s*đồ|mặc\s*gì)",
                lowered,
            )
        ) or any(
            kw in lowered
            for kw in [
                "tủ đồ",
                "phối đồ",
                "phối nhiều kiểu",
                "phối quần",
                "phối áo",
                "cách phối",
                "phối với",
                "outfit",
                "dạo phố",
                "đi làm",
                "đi học",
                "đi chơi",
            ]
        )
        min_required_hits = (
            1
            if (is_wardrobe_mix or query_hints.is_skincare_routine or len(tokens) < 3)
            else 2
        )
        scored: List[tuple[int, Dict[str, Any]]] = []
        for item in results:
            variants_text = " ".join(
                f"{v.get('skuCode', '')} {' '.join(str(val) for val in v.get('attributes', {}).values())}"
                for v in item.get("variants", [])
            )
            tax_sub = str(item.get("subCategory") or "")
            name_sub_low = unicodedata.normalize(
                "NFC", f"{item.get('name', '')} {tax_sub}"
            ).lower()
            is_hair_acc_item = any(
                k in name_sub_low
                for k in (
                    "kẹp tóc",
                    "càng cua",
                    "trâm cài",
                    "quấn tóc",
                    "phụ kiện tóc",
                    "cột tóc",
                    "băng đô",
                    "nơ tóc",
                    "dụng cụ tạo kiểu",
                )
            )
            cat_key = str(item.get("category", "")).upper()
            cat_extra = (
                "phụ kiện tóc kẹp tóc cài tóc"
                if (cat_key == "FASHION" and is_hair_acc_item)
                else cat_aliases.get(cat_key, "")
            )
            tax_gender = str(item.get("targetGender") or "UNISEX").upper()
            gender_extra = (
                "thời trang nam nữ unisex"
                if tax_gender == "UNISEX"
                else "thời trang nữ nữ"
                if tax_gender == "FEMALE"
                else "thời trang nam nam"
            )
            tax_path = " ".join(str(x) for x in (item.get("categoryPath") or []))
            spec_text = " ".join(
                f"{s.get('name', '')} {s.get('value', '')}"
                for s in (item.get("specifications") or [])
                if isinstance(s, dict)
            )
            brand_text = str(item.get("brand") or "")
            haystack = (
                f"{item.get('name', '')} {brand_text} {item.get('shopName', '')} {item.get('category', '')} {cat_extra} "
                f"{tax_sub} {tax_path} {gender_extra} {spec_text} "
                f"{item.get('description', '')} {item.get('policyAndPromotions', '')} {variants_text}"
            ).lower()
            haystack_nfc = unicodedata.normalize("NFC", haystack)
            matched_tokens = [
                t for t in tokens if re.search(rf"(?<!\w){re.escape(t)}(?!\w)", haystack_nfc)
            ]
            boost_hits = [
                bk
                for bk in query_hints.boost_keywords
                if re.search(rf"(?<!\w){re.escape(bk)}(?!\w)", haystack_nfc)
            ]
            if len(matched_tokens) >= min_required_hits or (
                query_hints.boost_keywords and len(boost_hits) >= 1
            ):
                # User's explicit tokens in product name/subCategory outrank inferred boost keywords
                weighted_score = sum(
                    4 if re.search(rf"(?<!\w){re.escape(t)}(?!\w)", name_sub_low) else 2
                    for t in matched_tokens
                ) + sum(
                    2 if re.search(rf"(?<!\w){re.escape(bk)}(?!\w)", name_sub_low) else 1
                    for bk in boost_hits
                )
                # Prefer dedicated FEMALE/MALE products when buyer asks by gender,
                # or slightly prefer UNISEX for gender-neutral outfit/travel queries
                if asks_female and not asks_male and tax_gender == "FEMALE":
                    weighted_score += 3
                elif asks_male and not asks_female and tax_gender == "MALE":
                    weighted_score += 3
                elif not asks_female and not asks_male and is_wardrobe_mix and tax_gender == "UNISEX":
                    weighted_score += 2
                scored.append((weighted_score, item))

        # Sort by in-stock availability first, then keyword relevance, then trust rating & review depth
        scored.sort(
            key=lambda x: (
                any(int(v.get("stock") or 0) > 0 for v in (x[1].get("variants") or [])),
                x[0],
                float((x[1].get("reviewSummary") or {}).get("trustWeightedRating") or 0.0),
                int((x[1].get("reviewSummary") or {}).get("reviewCount") or 0),
            ),
            reverse=True,
        )
        ranked_items = [item for _, item in scored]
        in_stock_ranked = [
            item
            for item in ranked_items
            if any(int(v.get("stock") or 0) > 0 for v in (item.get("variants") or []))
        ]
        if in_stock_ranked:
            ranked_items = in_stock_ranked

        # For gift queries without a specific shop, diversify brands in top results
        if query_hints.is_gift_query and not shop_id and len(ranked_items) >= 3:
            diverse: List[Dict[str, Any]] = []
            seen_shops: set[str] = set()
            for item in ranked_items:
                sid_key = str(item.get("shopId") or "")
                if sid_key not in seen_shops:
                    diverse.append(item)
                    seen_shops.add(sid_key)
            for item in ranked_items:
                if item not in diverse:
                    diverse.append(item)
            ranked_items = diverse

        # For multi-step skincare routine queries (e.g. "sữa rửa mặt với kem dưỡng"),
        # ensure each requested skincare step is represented in the top cards.
        if query_hints.is_skincare_routine and len(ranked_items) >= 2:
            return self._diversify_skincare_slots(ranked_items, lowered)

        # For wardrobe/outfit queries, diversify item types (e.g. outerwear + pants + top/bag)
        # while honoring explicit items like balo/backpack or áo thun first.
        if is_wardrobe_mix and len(ranked_items) >= 3:
            return self._diversify_outfit_slots(ranked_items, lowered)

        return ranked_items

    @staticmethod
    def _diversify_skincare_slots(
        ranked_items: List[Dict[str, Any]],
        query_lower: str = "",
    ) -> List[Dict[str, Any]]:
        step_patterns = [
            ("cleanser", ("rửa mặt", "sữa rửa mặt", "gel rửa mặt", "foaming")),
            ("moisturizer", ("kem dưỡng", "dưỡng ẩm", "phục hồi", "thạch", "b5", "cicaplast", "effaclar duo")),
            ("remover", ("tẩy trang", "micellar")),
            ("serum", ("serum", "tinh chất", "ampoule")),
            ("toner", ("toner", "nước hoa hồng", "nước sen", "cân bằng")),
            ("sunscreen", ("chống nắng", "sunscreen", "spf")),
            ("mask", ("mặt nạ", "dán mụn")),
        ]
        requested_steps = [
            step_name
            for step_name, kws in step_patterns
            if any(k in query_lower for k in kws)
        ]

        def _skincare_slot(prod: Dict[str, Any]) -> str:
            n = unicodedata.normalize("NFC", f"{prod.get('name', '')} {prod.get('subCategory', '')}").lower()
            for step_name, kws in step_patterns:
                if any(k in n for k in kws):
                    return step_name
            return "other"

        by_slot: Dict[str, List[Dict[str, Any]]] = {}
        for item in ranked_items:
            by_slot.setdefault(_skincare_slot(item), []).append(item)

        picked: List[Dict[str, Any]] = []
        order = requested_steps + [s for s, _ in step_patterns if s not in requested_steps] + ["other"]
        for slot in order:
            items = by_slot.get(slot) or []
            if items and items[0] not in picked:
                picked.append(items[0])
        for item in ranked_items:
            if item not in picked:
                picked.append(item)
        return picked

    @staticmethod
    def _diversify_outfit_slots(
        ranked_items: List[Dict[str, Any]],
        query_lower: str = "",
    ) -> List[Dict[str, Any]]:
        def _fashion_slot(prod: Dict[str, Any]) -> str:
            n = unicodedata.normalize("NFC", str(prod.get("name") or "")).lower()
            if any(
                k in n
                for k in [
                    "túi giấy",
                    "quần lót",
                    "sịp",
                    "boxer",
                    "tất",
                    "vớ",
                    "áo ngực",
                    "bikini",
                    "bé gái",
                    "bé trai",
                    "kẹp tóc",
                    "càng cua",
                    "trâm cài",
                    "quấn tóc",
                    "phụ kiện tóc",
                    "cột tóc",
                    "băng đô",
                    "nơ tóc",
                    "dụng cụ tạo kiểu",
                ]
            ):
                return "skip"
            # Check clothing categories BEFORE accessory words ('nón', 'mũ', 'túi') so
            # 'áo hoodie phối nón' or 'áo khoác có túi trong' stay in outerwear/bottom.
            if any(k in n for k in ["khoác", "jacket", "hoodie", "sweater", "áo nỉ", "áo len", "măng tô", "vest", "bomber", "áo phao", "cardigan"]):
                return "outerwear"
            if any(k in n for k in ["quần jean", "quần dài", "quần short", "quần tây", "quần âu", "quần kaki", "quần túi hộp", "quần"]):
                return "bottom"
            if any(k in n for k in ["giữ nhiệt", "sơ mi", "polo", "áo thun", "tshirt", "set nỉ", "váy", "đầm"]):
                return "top"
            if any(k in n for k in ["balo", "backpack", "túi đeo", "túi xách", "phụ kiện"]):
                return "accessory"
            return "other"

        # Dynamically promote explicitly requested slots (e.g., "balo laptop" + "áo thun")
        wants_bag = any(k in query_lower for k in ("balo", "backpack", "túi đeo", "túi xách", "đựng laptop"))
        wants_top_explicit = any(k in query_lower for k in ("áo thun", "sơ mi", "polo", "váy", "đầm")) and not any(
            k in query_lower for k in ("áo khoác", "hoodie", "sweater", "mùa đông", "trời lạnh", "sapa", "đà lạt", "countdown")
        )
        if wants_bag:
            slot_order = ("accessory", "top", "outerwear", "bottom", "other")
        elif wants_top_explicit:
            slot_order = ("top", "bottom", "outerwear", "accessory", "other")
        else:
            slot_order = ("outerwear", "bottom", "top", "accessory", "other")

        by_slot: Dict[str, List[Dict[str, Any]]] = {}
        for item in ranked_items:
            slot = _fashion_slot(item)
            if slot == "skip":
                continue
            by_slot.setdefault(slot, []).append(item)

        picked: List[Dict[str, Any]] = []
        for desired_slot in slot_order:
            slot_items = by_slot.get(desired_slot) or []
            if slot_items:
                picked.append(slot_items[0])
        for item in ranked_items:
            if item not in picked and _fashion_slot(item) != "skip":
                picked.append(item)
        return picked

    def search_by_planner_hints(
        self,
        original_message: str,
        categories: List[str],
        search_terms: List[str],
        gender: Optional[str] = None,
        shop_id: Optional[str] = None,
        limit: int = 5,
    ) -> List[Dict[str, Any]]:
        """
        Tier-2 advisory retrieval used when first-pass keyword RAG returns empty for a novel
        real-world situational query (e.g. 'mùa mưa Sài Gòn mặc gì đi làm', 'đi Hàn Quốc tháng 12').
        Strictly honors original price bounds, ACTIVE status, and RBAC shop scoping.
        """
        pool = [self._strip_secret_fields(doc) for doc in self._public_products(shop_id=shop_id)]

        min_price, max_price = extract_price_bounds(original_message.lower())
        if min_price is not None or max_price is not None:
            filtered: List[Dict[str, Any]] = []
            for item in pool:
                ok_v = [
                    v
                    for v in item.get("variants", [])
                    if (min_price is None or int(v.get("sellingPrice", 0)) >= min_price)
                    and (max_price is None or int(v.get("sellingPrice", 0)) <= max_price)
                ]
                if ok_v:
                    cp = dict(item)
                    cp["variants"] = ok_v
                    filtered.append(cp)
            pool = filtered

        valid_cats = {str(c).upper() for c in categories if str(c).upper() in {"FASHION", "SKINCARE", "LIPSTICK"}}
        if valid_cats:
            cat_pool = [p for p in pool if str(p.get("category") or "").upper() in valid_cats]
            if cat_pool:
                pool = cat_pool

        g_up = str(gender or "").upper()
        if g_up == "FEMALE":
            g_pool = [p for p in pool if str(p.get("targetGender") or "UNISEX").upper() in {"FEMALE", "UNISEX"}]
            if g_pool:
                pool = g_pool
        elif g_up == "MALE":
            g_pool = [p for p in pool if str(p.get("targetGender") or "UNISEX").upper() in {"MALE", "UNISEX"}]
            if g_pool:
                pool = g_pool

        bad_words = [
            "túi giấy",
            "quần lót",
            "sịp",
            "boxer",
            "áo ngực",
            "bikini",
            "bé gái",
            "bé trai",
            "kẹp tóc",
            "càng cua",
            "trâm cài",
            "quấn tóc",
            "phụ kiện tóc",
            "cột tóc",
            "băng đô",
        ]
        clean_pool = [
            p
            for p in pool
            if not any(b in unicodedata.normalize("NFC", str(p.get("name") or "")).lower() for b in bad_words)
        ]
        if clean_pool:
            pool = clean_pool
        in_stock_pool = [
            p
            for p in pool
            if any(int(v.get("stock") or 0) > 0 for v in (p.get("variants") or []))
        ]
        if in_stock_pool:
            pool = in_stock_pool

        clean_terms = [str(t).strip().lower() for t in search_terms if len(str(t).strip()) >= 2]
        scored: List[Tuple[int, Dict[str, Any]]] = []
        for item in pool:
            hay = unicodedata.normalize(
                "NFC",
                f"{item.get('name', '')} {item.get('subCategory', '')} {item.get('description', '')} {item.get('shopName', '')}",
            ).lower()
            name_low = unicodedata.normalize("NFC", str(item.get("name") or "")).lower()
            score = 0
            for term in clean_terms:
                if term in name_low:
                    score += 4
                elif term in hay:
                    score += 2
            if g_up == "UNISEX" and str(item.get("targetGender") or "UNISEX").upper() == "UNISEX":
                score += 2
            if score > 0:
                scored.append((score, item))

        if not scored:
            return []

        scored.sort(
            key=lambda x: (
                x[0],
                float((x[1].get("reviewSummary") or {}).get("trustWeightedRating") or 0.0),
                int((x[1].get("reviewSummary") or {}).get("reviewCount") or 0),
            ),
            reverse=True,
        )
        ranked = [item for _, item in scored]
        if "FASHION" in valid_cats and len(ranked) >= 3:
            ranked = self._diversify_outfit_slots(ranked)
        return ranked[:limit]


_AMOUNT_UNIT_PART = r"(\d+(?:[.,]\d+)*)\s*(k|nghìn|ngàn|tr|triệu|củ|đ|vnđ|vnd|đồng)?"
PRICE_TOKEN_STRIP_REGEX = re.compile(
    r"\b\d+(?:[.,]\d+)*\s*(?:(?:tr|triệu|củ)\s*(?:rưỡi|\d)?|k|nghìn|ngàn|đ|vnđ|vnd|đồng)\b",
    re.IGNORECASE,
)
BODY_AND_DURATION_STRIP_REGEX = re.compile(
    r"(?<!\w)(?:1\s*m\s*\d{1,2}|1[.,]\d{1,2}\s*m|m\d{2}|\d{3}\s*cm|\d{2,3}\s*(?:kg|ký|ki|cân)|\d+\s*(?:ngày|đêm|tuần|tháng))(?!\w)",
    re.IGNORECASE,
)
NON_PRODUCT_PHRASE_STRIP_REGEX = re.compile(
    r"(?:pháo\s*hoa|ca\s*nhạc|âm\s*nhạc|trình\s*diễn|biểu\s*diễn|countdown|đếm\s*ngược|giao\s*thừa|bắn\s*pháo|sân\s*khấu|đồng\s*hới|quảng\s*trị|quảng\s*bình|lễ\s*hội|\b\d{1,2}/\d{1,2}\b)",
    re.IGNORECASE,
)


def _to_vnd(num_str: str, unit: Optional[str], extra: Optional[str] = None) -> Optional[int]:
    unit_low = (unit or "").lower().strip()
    extra_low = (extra or "").lower().strip()
    if unit_low in {"k", "nghìn", "ngàn"}:
        return int(float(num_str.replace(",", ".")) * 1_000)
    if unit_low in {"tr", "triệu", "củ"}:
        base = int(float(num_str.replace(",", ".")) * 1_000_000)
        if extra_low == "rưỡi":
            return base + 500_000
        if extra_low.isdigit() and len(extra_low) == 1:
            return base + int(extra_low) * 100_000
        return base
    digits = re.sub(r"[.,]", "", num_str)
    if not digits.isdigit():
        return None
    val = int(digits)
    return val if (unit_low or val >= 1_000) else None


def extract_price_bounds(text: str) -> Tuple[Optional[int], Optional[int]]:
    """Extracts `(min_price, max_price)` in VND from natural Vietnamese queries."""
    low = text.lower()
    # Handle colloquial '1 triệu rưỡi' / '1tr5' before general regex
    half_match = re.search(
        r"(?:dưới|không quá|tối đa|ngân sách|kinh phí|tầm|khoảng)\s*(\d+)\s*(tr|triệu|củ)\s*(rưỡi|\d)\b",
        low,
    )
    if half_match:
        val = _to_vnd(half_match.group(1), half_match.group(2), half_match.group(3))
        if val is not None:
            return (None, val)

    range_match = re.search(
        rf"(?:từ\s*)?{_AMOUNT_UNIT_PART}\s*(?:đến|-|~)\s*{_AMOUNT_UNIT_PART}",
        low,
    )
    if range_match:
        lo = _to_vnd(range_match.group(1), range_match.group(2))
        hi = _to_vnd(range_match.group(3), range_match.group(4))
        if lo is not None and hi is not None:
            return (min(lo, hi), max(lo, hi))

    max_match = re.search(
        rf"(?:dưới|không quá|tối đa|nhỏ hơn|<=|ngân sách|kinh phí|tầm|khoảng)\s*{_AMOUNT_UNIT_PART}|{_AMOUNT_UNIT_PART}\s*trở xuống",
        low,
    )
    max_price = None
    if max_match:
        num = max_match.group(1) or max_match.group(3)
        unit = max_match.group(2) or max_match.group(4)
        max_price = _to_vnd(num, unit)

    min_match = re.search(
        rf"(?:trên|tối thiểu|lớn hơn|>=)\s*{_AMOUNT_UNIT_PART}|{_AMOUNT_UNIT_PART}\s*trở lên",
        low,
    )
    min_price = None
    if min_match:
        num = min_match.group(1) or min_match.group(3)
        unit = min_match.group(2) or min_match.group(4)
        min_price = _to_vnd(num, unit)

    return (min_price, max_price)


catalog_rag_tools = CatalogRagTools()
