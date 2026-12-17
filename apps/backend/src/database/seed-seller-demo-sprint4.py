"""
DAC-36 — Idempotent Sprint 4 Seller Mall Demo Seeder for MongoDB Atlas (`dacn2_marketplace`).

Binds 4 real Seller Mall demo accounts (`Password123!`) to the 4 flagship shops on Atlas:
  1. seller.coolmate@vku.udn.vn  -> Coolmate - Official Store   (d1c2c127-e2ce-5ae1-ad04-46d423223564)
  2. seller.teelab@vku.udn.vn    -> TEELAB VIETNAM              (b596b21e-2eb4-54c4-b927-d6936d842f55)
  3. seller.laroche@vku.udn.vn   -> La Roche-Posay Chính Hãng   (ac7f932f-2b55-5150-ada4-1622ca738cb6)
  4. seller.romand@vku.udn.vn    -> Rom&nd Official Store       (d8d950c6-258b-52bc-aade-d01e204b157d)

Preserves all legacy E2E accounts (`seller.fashion@vku.udn.vn`, `seller.beauty@vku.udn.vn`, `buyer.demo@vku.udn.vn`).
"""

from __future__ import annotations

import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List

from dotenv import load_dotenv
from pymongo import MongoClient

ROOT = Path(__file__).resolve().parents[4]
for env_candidate in [
    ROOT / "apps" / "backend" / ".env",
    ROOT / "apps" / "ai-service" / ".env",
    ROOT / ".env",
]:
    if env_candidate.exists():
        load_dotenv(env_candidate, override=False)

DEMO_PASSWORD = "Password123!"


def make_node_scrypt_hash(password: str) -> str:
    """Matches `apps/backend/src/common/security/password.util.ts` (`scrypt$<saltHex>$<derivedHex>`)."""
    salt_hex = secrets.token_hex(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt_hex.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
        dklen=64,
    ).hex()
    return f"scrypt${salt_hex}${derived}"


MALL_SHOPS: List[Dict[str, Any]] = [
    {
        "slug": "coolmate",
        "shopId": "d1c2c127-e2ce-5ae1-ad04-46d423223564",
        "userId": "user-mall-coolmate-s4-0001",
        "email": "seller.coolmate@vku.udn.vn",
        "fullName": "Quản Trị Gian Hàng Coolmate",
        "contactPhone": "1900272737",
        "themeColor": "#0f172a",
        "description": (
            "Coolmate Official Store — Giải pháp tủ đồ nam tối giản, ứng dụng công nghệ vải Excool, "
            "Cotton Compact chống nhăn thoáng khí. Tự hào sản xuất tại Việt Nam, đổi trả 60 ngày miễn phí."
        ),
        "logoUrl": "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=240&q=80",
        "coverUrl": "https://images.unsplash.com/photo-1441984904996-e0b6ba687e04?w=1400&q=80",
        "pickupAddress": {
            "recipientName": "Kho Tổng Coolmate Quận 7",
            "fullName": "Kho Tổng Coolmate Quận 7",
            "phone": "1900272737",
            "province": "Hồ Chí Minh",
            "district": "Quận 7",
            "ward": "Phường Tân Thuận Đông",
            "streetAddress": "Lô C, Đường số 10, KCX Tân Thuận",
            "addressLine": "Lô C, Đường số 10, KCX Tân Thuận, Quận 7, TP. Hồ Chí Minh",
            "lat": 10.7542,
            "lng": 106.7351,
            "isDefault": True,
        },
        "vouchers": [
            {
                "code": "COOL30K",
                "title": "Giảm 30.000đ đơn từ 299K",
                "discountType": "FIXED",
                "discountValue": 30000,
                "maxDiscount": None,
                "minOrderValue": 299000,
                "expiresAt": "2026-12-31",
                "isActive": True,
            },
            {
                "code": "COOLMATE12",
                "title": "Ưu đãi 12% tủ đồ Thu Đông",
                "discountType": "PERCENT",
                "discountValue": 12,
                "maxDiscount": 60000,
                "minOrderValue": 450000,
                "expiresAt": "2026-12-31",
                "isActive": True,
            },
        ],
        "basePolicy": "Chính hãng Coolmate 100%. Đổi trả miễn phí 60 ngày bất kỳ lý do, giao Hỏa tốc 2H nội thành.",
        "heroHeadline": "Tủ Đồ Nam Tối Giản · Công Nghệ Vải Excool & Cotton Compact",
        "heroCaption": "Thoáng khí gấp 2 lần · Giữ form sau 50 lần giặt · Đổi size tận nhà 60 ngày",
        "highlights": [
            "Đổi trả 60 ngày miễn phí",
            "100% sản xuất tại Việt Nam",
            "Review xác thực BamiBERT v3",
        ],
    },
    {
        "slug": "teelab",
        "shopId": "b596b21e-2eb4-54c4-b927-d6936d842f55",
        "userId": "user-mall-teelab-s4-0002",
        "email": "seller.teelab@vku.udn.vn",
        "fullName": "Quản Trị TEELAB Studio",
        "contactPhone": "0936888912",
        "themeColor": "#18181b",
        "description": (
            "TEELAB VIETNAM — Local Brand Streetwear Unisex hàng đầu cho GenZ. "
            "Form Boxy/Oversize chuẩn Hàn, định lượng cotton 2 chiều 250gsm dày dặn không xù lông."
        ),
        "logoUrl": "https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=240&q=80",
        "coverUrl": "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=1400&q=80",
        "pickupAddress": {
            "recipientName": "Kho TEELAB Đống Đa",
            "fullName": "Kho TEELAB Đống Đa",
            "phone": "0936888912",
            "province": "Hà Nội",
            "district": "Quận Đống Đa",
            "ward": "Phường Quang Trung",
            "streetAddress": "68 Đặng Văn Ngữ",
            "addressLine": "68 Đặng Văn Ngữ, Quận Đống Đa, Hà Nội",
            "lat": 21.0119,
            "lng": 105.8335,
            "isDefault": True,
        },
        "vouchers": [
            {
                "code": "TEELAB10",
                "title": "Giảm 10% BST Streetwear Mới",
                "discountType": "PERCENT",
                "discountValue": 10,
                "maxDiscount": 45000,
                "minOrderValue": 250000,
                "expiresAt": "2026-12-31",
                "isActive": True,
            },
            {
                "code": "TEE50K",
                "title": "Giảm 50K đơn nhóm bạn từ 599K",
                "discountType": "FIXED",
                "discountValue": 50000,
                "maxDiscount": None,
                "minOrderValue": 599000,
                "expiresAt": "2026-12-31",
                "isActive": True,
            },
        ],
        "basePolicy": "Local Brand chính hãng TEELAB. Hỗ trợ đổi size trong 7 ngày nếu còn nguyên tag mác.",
        "heroHeadline": "TEELAB Streetwear Drop · Form Boxy & Graphic Độc Quyền",
        "heroCaption": "Định lượng Cotton 250gsm đứng form · Phối chất cho cả Nam & Nữ",
        "highlights": [
            "Form Oversize/Boxy chuẩn mẫu",
            "Hình in lụa cao cấp không bong",
            "Hỗ trợ đổi size nhanh 7 ngày",
        ],
    },
    {
        "slug": "laroche",
        "shopId": "ac7f932f-2b55-5150-ada4-1622ca738cb6",
        "userId": "user-mall-laroche-s4-0003",
        "email": "seller.laroche@vku.udn.vn",
        "fullName": "Dược Sĩ La Roche-Posay Mall",
        "contactPhone": "1800545463",
        "themeColor": "#0284c7",
        "description": (
            "Gian hàng Chính Hãng La Roche-Posay Việt Nam — Nhãn hàng dược mỹ phẩm Pháp được hơn 90.000 "
            "bác sĩ da liễu khuyên dùng cho làn da dầu mụn và da nhạy cảm cần phục hồi."
        ),
        "logoUrl": "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=240&q=80",
        "coverUrl": "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?w=1400&q=80",
        "pickupAddress": {
            "recipientName": "Kho Chuẩn Mát La Roche-Posay Đà Nẵng",
            "fullName": "Kho Chuẩn Mát La Roche-Posay Đà Nẵng",
            "phone": "1800545463",
            "province": "Đà Nẵng",
            "district": "Quận Hải Châu",
            "ward": "Phường Thạch Thang",
            "streetAddress": "36 Bạch Đằng",
            "addressLine": "36 Bạch Đằng, Quận Hải Châu, Đà Nẵng",
            "lat": 16.0748,
            "lng": 108.2242,
            "isDefault": True,
        },
        "vouchers": [
            {
                "code": "LRPB540K",
                "title": "Giảm 40.000đ liệu trình phục hồi da B5",
                "discountType": "FIXED",
                "discountValue": 40000,
                "maxDiscount": None,
                "minOrderValue": 399000,
                "expiresAt": "2026-12-31",
                "isActive": True,
            },
            {
                "code": "DERMA15",
                "title": "Ưu đãi 15% bộ đôi Sữa rửa mặt + Kem dưỡng",
                "discountType": "PERCENT",
                "discountValue": 15,
                "maxDiscount": 80000,
                "minOrderValue": 650000,
                "expiresAt": "2026-12-31",
                "isActive": True,
            },
        ],
        "basePolicy": "Cam kết 100% chính hãng L'Oréal Việt Nam có tem phụ tiếng Việt. Đổi trả 7 ngày nếu kích ứng/lỗi NSX.",
        "heroHeadline": "Chuẩn Khoa Học Da Liễu Pháp · Phục Hồi & Bảo Vệ Da Nhạy Cảm",
        "heroCaption": "Cicaplast B5+ · Effaclar · Anthelios — An toàn cho cả nền da sau treatment",
        "highlights": [
            "Chính hãng có tem phụ L'Oréal VN",
            "Bảo quản kho lạnh tiêu chuẩn 22°C",
            "Đã kiểm định trên da nhạy cảm",
        ],
    },
    {
        "slug": "romand",
        "shopId": "d8d950c6-258b-52bc-aade-d01e204b157d",
        "userId": "user-mall-romand-s4-0004",
        "email": "seller.romand@vku.udn.vn",
        "fullName": "Quản Trị Rom&nd Vietnam Mall",
        "contactPhone": "02873008899",
        "themeColor": "#be185d",
        "description": (
            "Rom&nd Official Store Vietnam — Thương hiệu trang điểm Hàn Quốc dẫn đầu xu hướng son tint bóng "
            "Juicy Lasting Tint & son kem nhung Zero Velvet Tint chuẩn tông da châu Á."
        ),
        "logoUrl": "https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=240&q=80",
        "coverUrl": "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=1400&q=80",
        "pickupAddress": {
            "recipientName": "Kho Rom&nd Official Quận 1",
            "fullName": "Kho Rom&nd Official Quận 1",
            "phone": "02873008899",
            "province": "Hồ Chí Minh",
            "district": "Quận 1",
            "ward": "Phường Bến Nghé",
            "streetAddress": "45 Lý Tự Trọng",
            "addressLine": "45 Lý Tự Trọng, Quận 1, TP. Hồ Chí Minh",
            "lat": 10.7781,
            "lng": 106.7012,
            "isDefault": True,
        },
        "vouchers": [
            {
                "code": "ROMAND25K",
                "title": "Giảm 25.000đ từ 2 thỏi son bất kỳ",
                "discountType": "FIXED",
                "discountValue": 25000,
                "maxDiscount": None,
                "minOrderValue": 299000,
                "expiresAt": "2026-12-31",
                "isActive": True,
            },
            {
                "code": "GLOSSY10",
                "title": "Giảm 10% BST Son Bóng Thu Đông",
                "discountType": "PERCENT",
                "discountValue": 10,
                "maxDiscount": 40000,
                "minOrderValue": 249000,
                "expiresAt": "2026-12-31",
                "isActive": True,
            },
        ],
        "basePolicy": "Phân phối độc quyền Rom&nd Hàn Quốc chính ngạch, đầy đủ tem chống giả HiddenTag.",
        "heroHeadline": "Rom&nd K-Beauty · Bảng Màu MLBB Căng Mọng Trong Veo",
        "heroCaption": "Lên màu chuẩn ngay lần chạm đầu · Không khô môi · Hơn 400 đánh giá người mua thật",
        "highlights": [
            "Tem HiddenTag check chính hãng",
            "Bảng màu chuẩn da ấm & trung tính",
            "Giao nhanh đóng gói chống sốc 3 lớp",
        ],
    },
]

BUYER_DESTINATIONS = [
    {
        "fullName": "Nguyễn Minh Thư",
        "phone": "0905112233",
        "addressLine": "470 Trần Đại Nghĩa, Ngũ Hành Sơn, Đà Nẵng",
        "province": "Đà Nẵng",
        "lat": 15.9753,
        "lng": 108.2532,
    },
    {
        "fullName": "Trần Quốc Bảo",
        "phone": "0912334455",
        "addressLine": "122 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
        "province": "Hồ Chí Minh",
        "lat": 10.7745,
        "lng": 106.7035,
    },
    {
        "fullName": "Lê Hoàng Yến",
        "phone": "0988776655",
        "addressLine": "85 Xuân Thủy, Cầu Giấy, Hà Nội",
        "province": "Hà Nội",
        "lat": 21.0368,
        "lng": 105.7826,
    },
    {
        "fullName": "Phạm Gia Huy",
        "phone": "0935667788",
        "addressLine": "18 Lê Duẩn, Hải Châu, Đà Nẵng",
        "province": "Đà Nẵng",
        "lat": 16.0680,
        "lng": 108.2210,
    },
]


def format_policy_with_vouchers(base_policy: str, vouchers: List[Dict[str, Any]]) -> str:
    parts = [base_policy.strip()]
    active_parts = []
    for v in vouchers:
        if not v.get("isActive"):
            continue
        if v["discountType"] == "PERCENT":
            cap = f" (tối đa {v['maxDiscount']:,}đ)".replace(",", ".") if v.get("maxDiscount") else ""
            active_parts.append(
                f"Mã {v['code']}: giảm {v['discountValue']}%{cap} cho đơn từ {v['minOrderValue']:,}đ".replace(",", ".")
            )
        else:
            active_parts.append(
                f"Mã {v['code']}: giảm {v['discountValue']:,}đ cho đơn từ {v['minOrderValue']:,}đ".replace(",", ".")
            )
    if active_parts:
        parts.append("Voucher đang mở: " + "; ".join(active_parts) + ".")
    return " ".join(parts)


def build_storefront_layout(
    cfg: Dict[str, Any],
    products: List[Dict[str, Any]],
    now_iso: str,
) -> Dict[str, Any]:
    imgs = [
        (p.get("images") or [None])[0]
        for p in products
        if (p.get("images") or [None])[0]
    ]
    hero_1 = imgs[0] if imgs else cfg["coverUrl"]
    hero_2 = imgs[1] if len(imgs) > 1 else cfg["coverUrl"]
    p_ids = [str(p["_id"]) for p in products[:6]]

    sub_tiles: List[Dict[str, Any]] = []
    seen_subs = set()
    for p in products:
        sub = str(p.get("subCategory") or "").strip()
        p_img = (p.get("images") or [None])[0]
        if sub and sub not in seen_subs and p_img:
            seen_subs.add(sub)
            sub_tiles.append(
                {
                    "imageUrl": p_img,
                    "label": sub,
                    "targetSubCategory": sub,
                }
            )
        if len(sub_tiles) >= 3:
            break

    blocks: List[Dict[str, Any]] = [
        {
            "id": f"blk-{cfg['slug']}-hero",
            "type": "HERO_BANNER",
            "enabled": True,
            "title": cfg["heroHeadline"],
            "slides": [
                {
                    "imageUrl": cfg["coverUrl"],
                    "headline": cfg["heroHeadline"],
                    "caption": cfg["heroCaption"],
                    "ctaLabel": "Khám phá ngay",
                    "targetProductId": p_ids[0] if p_ids else None,
                    "targetSubCategory": None,
                },
                {
                    "imageUrl": hero_1,
                    "headline": f"Best-Seller Tại {cfg['email'].split('.')[1].upper()} Mall",
                    "caption": "Đã kiểm chứng đánh giá người mua thật bằng AI BamiBERT v3",
                    "ctaLabel": "Xem chi tiết mẫu hot",
                    "targetProductId": p_ids[1] if len(p_ids) > 1 else (p_ids[0] if p_ids else None),
                    "targetSubCategory": None,
                },
            ],
        },
        {
            "id": f"blk-{cfg['slug']}-promo",
            "type": "PROMO_HIGHLIGHT",
            "enabled": True,
            "title": "Ưu Đãi & Mã Giảm Giá Độc Quyền Gian Hàng",
            "subtitle": "Lưu mã giảm giá bên dưới để áp dụng trực tiếp khi đặt đơn",
        },
        {
            "id": f"blk-{cfg['slug']}-trusted",
            "type": "PRODUCT_COLLECTION",
            "enabled": True,
            "title": "Top Sản Phẩm Được Đánh Giá Thực Cao Nhất",
            "subtitle": "Xếp hạng theo điểm Sao Thực & AI Trust Score (đã lọc seeding)",
            "selectionMode": "TOP_TRUSTED",
            "productIds": p_ids[:4],
            "limit": 4,
        },
    ]

    if len(sub_tiles) >= 2:
        blocks.append(
            {
                "id": f"blk-{cfg['slug']}-lookbook",
                "type": "LOOKBOOK_GRID",
                "enabled": True,
                "title": "Danh Mục Nổi Bật Trong Shop",
                "subtitle": "Bấm chọn nhanh dòng sản phẩm bạn đang quan tâm",
                "tiles": sub_tiles,
            }
        )

    blocks.append(
        {
            "id": f"blk-{cfg['slug']}-newest",
            "type": "PRODUCT_COLLECTION",
            "enabled": True,
            "title": "Gợi Ý Giá Tốt Cho Người Mới",
            "subtitle": "Tuyển chọn mức giá dễ tiếp cận nhất của gian hàng",
            "selectionMode": "BEST_PRICE",
            "productIds": p_ids,
            "limit": 4,
        }
    )

    blocks.append(
        {
            "id": f"blk-{cfg['slug']}-story",
            "type": "BRAND_STORY",
            "enabled": True,
            "title": "Cam Kết Gian Hàng Chính Hãng Mall",
            "storyImageUrl": hero_2,
            "storyBody": cfg["description"],
            "highlights": cfg["highlights"],
        }
    )

    return {
        "version": 1,
        "publishedAt": now_iso,
        "blocks": blocks,
    }


def main() -> None:
    uri = os.getenv("MONGODB_URI")
    if not uri:
        raise RuntimeError("Thiếu biến môi trường MONGODB_URI.")
    db_name = os.getenv("MONGODB_DB_NAME", "dacn2_marketplace")
    client = MongoClient(uri, serverSelectionTimeoutMS=10000)
    db = client[db_name]

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    pw_hash = make_node_scrypt_hash(DEMO_PASSWORD)

    buyer_doc = db.users.find_one({"email": "buyer.demo@vku.udn.vn"})
    buyer_id = str(buyer_doc["_id"]) if buyer_doc else "buyer-demo-sprint4-0001"

    total_orders_upserted = 0
    summary_rows: List[str] = []

    for shop_idx, cfg in enumerate(MALL_SHOPS):
        shop_id = cfg["shopId"]
        shop_doc = db.shops.find_one({"_id": shop_id})
        if not shop_doc:
            raise RuntimeError(f"Không tìm thấy shop thật _id={shop_id} trên Atlas!")
        shop_name = str(shop_doc.get("name") or cfg["slug"])

        # 1. Upsert Seller User account (`Password123!`)
        existing_user = db.users.find_one({"email": cfg["email"]})
        user_id = str(existing_user["_id"]) if existing_user else cfg["userId"]
        db.users.update_one(
            {"_id": user_id},
            {
                "$set": {
                    "email": cfg["email"],
                    "passwordHash": pw_hash,
                    "fullName": cfg["fullName"],
                    "phone": cfg["contactPhone"],
                    "role": "SELLER",
                    "status": "ACTIVE",
                    "updatedAt": now,
                },
                "$setOnInsert": {
                    "addresses": [],
                    "createdAt": now,
                },
            },
            upsert=True,
        )

        # 2. Load shop's active products and inject realistic broken-size / low-stock signals on 1 secondary SKU
        products = list(db.products.find({"shopId": shop_id, "status": "ACTIVE"}))
        if products and len(products) >= 2:
            sec_prod = products[-1]
            sec_vars = list(sec_prod.get("variants") or [])
            if len(sec_vars) >= 2:
                sec_vars[-1]["stock"] = 0
                sec_vars[0]["stock"] = max(3, min(4, int(sec_vars[0].get("stock") or 4)))
                db.products.update_one(
                    {"_id": sec_prod["_id"]},
                    {"$set": {"variants": sec_vars}},
                )

        # 3. Update Shop record with ownerId, branding, pickupAddress, vouchers, policyAndPromotions, storefrontLayout
        synced_policy = format_policy_with_vouchers(cfg["basePolicy"], cfg["vouchers"])
        layout = build_storefront_layout(cfg, products, now_iso)
        db.shops.update_one(
            {"_id": shop_id},
            {
                "$set": {
                    "ownerId": user_id,
                    "description": cfg["description"],
                    "logoUrl": cfg["logoUrl"],
                    "coverUrl": cfg["coverUrl"],
                    "themeColor": cfg["themeColor"],
                    "contactPhone": cfg["contactPhone"],
                    "pickupAddress": cfg["pickupAddress"],
                    "shippingChannels": {
                        "standardEnabled": True,
                        "expressEnabled": True,
                    },
                    "vouchers": cfg["vouchers"],
                    "policyAndPromotions": synced_policy,
                    "storefrontLayout": layout,
                    "status": "ACTIVE",
                    "updatedAt": now,
                }
            },
        )

        # 4. Seed 11 deterministic orders spread over the last 26 days for rich 7d/30d charts & todo counts
        status_plan = [
            ("PENDING_CONFIRM", 0, "COD", "UNPAID"),
            ("PENDING_CONFIRM", 1, "VNPAY_SANDBOX", "PAID"),
            ("CONFIRMED", 1, "COD", "UNPAID"),
            ("SHIPPING", 2, "VNPAY_SANDBOX", "PAID"),
            ("COMPLETED", 3, "VNPAY_SANDBOX", "PAID"),
            ("COMPLETED", 5, "COD", "PAID"),
            ("COMPLETED", 8, "VNPAY_SANDBOX", "PAID"),
            ("COMPLETED", 12, "COD", "PAID"),
            ("COMPLETED", 17, "VNPAY_SANDBOX", "PAID"),
            ("COMPLETED", 23, "COD", "PAID"),
            ("CANCELLED", 14, "COD", "UNPAID"),
        ]

        for ord_idx, (ord_status, days_ago, pay_method, pay_status) in enumerate(status_plan, start=1):
            if not products:
                continue
            p_main = products[(ord_idx - 1) % len(products)]
            v_list = list(p_main.get("variants") or [])
            v_pick = v_list[0] if v_list else {"_id": f"{p_main['_id']}-v1", "skuCode": "SKU-01", "sellingPrice": 259000, "attributes": {}}
            unit_price = int(v_pick.get("sellingPrice") or 249000)
            qty = 1 if ord_idx % 3 != 0 else 2
            subtotal = unit_price * qty
            ship_fee = 18000 if ord_idx % 2 == 0 else 27000
            grand_total = subtotal + ship_fee

            created_dt = now - timedelta(days=days_ago, hours=(ord_idx * 2) % 12)
            dest = BUYER_DESTINATIONS[(shop_idx + ord_idx) % len(BUYER_DESTINATIONS)]
            pickup_geo = {
                "fullName": cfg["pickupAddress"]["fullName"],
                "phone": cfg["pickupAddress"]["phone"],
                "addressLine": cfg["pickupAddress"]["addressLine"],
                "province": cfg["pickupAddress"]["province"],
                "lat": cfg["pickupAddress"]["lat"],
                "lng": cfg["pickupAddress"]["lng"],
            }

            det_order_id = f"ord-s4-{cfg['slug']}-{ord_idx:02d}"
            order_code = f"DH2611{shop_idx + 1}{ord_idx:03d}"

            confirmed_at = created_dt + timedelta(hours=1) if ord_status in {"CONFIRMED", "SHIPPING", "COMPLETED"} else None
            shipped_at = created_dt + timedelta(hours=5) if ord_status in {"SHIPPING", "COMPLETED"} else None
            completed_at = created_dt + timedelta(days=1) if ord_status == "COMPLETED" else None
            cancelled_at = created_dt + timedelta(hours=3) if ord_status == "CANCELLED" else None

            db.orders.update_one(
                {"_id": det_order_id},
                {
                    "$set": {
                        "orderCode": order_code,
                        "checkoutSessionId": f"chk-s4-{cfg['slug']}-{ord_idx:02d}",
                        "buyerId": buyer_id,
                        "shopId": shop_id,
                        "shopName": shop_name,
                        "shippingAddress": dest,
                        "pickupAddress": pickup_geo,
                        "shippingChannel": "EXPRESS_2H" if dest["province"] == pickup_geo["province"] else "STANDARD",
                        "shippingZone": "SAME_PROVINCE" if dest["province"] == pickup_geo["province"] else "INTER_REGION",
                        "distanceKm": 6.4 if dest["province"] == pickup_geo["province"] else 760.0,
                        "durationMinutes": 22 if dest["province"] == pickup_geo["province"] else 2880,
                        "routePolyline": "",
                        "totalWeightGrams": int(p_main.get("weightGrams") or 250) * qty,
                        "shippingFee": ship_fee,
                        "goodsSubtotal": subtotal,
                        "grandTotal": grand_total,
                        "paymentMethod": pay_method,
                        "paymentStatus": pay_status,
                        "orderStatus": ord_status,
                        "completionSource": "BUYER_CONFIRMED" if ord_status == "COMPLETED" else None,
                        "items": [
                            {
                                "orderItemId": f"item-s4-{cfg['slug']}-{ord_idx:02d}",
                                "productId": str(p_main["_id"]),
                                "productName": str(p_main.get("name") or ""),
                                "variantId": str(v_pick.get("_id") or v_pick.get("id") or f"{p_main['_id']}-v0"),
                                "skuCode": str(v_pick.get("skuCode") or "SKU-01"),
                                "attributes": dict(v_pick.get("attributes") or {}),
                                "imageUrl": (p_main.get("images") or [None])[0],
                                "unitSellingPrice": unit_price,
                                "quantity": qty,
                                "weightGrams": int(p_main.get("weightGrams") or 250),
                                "isReviewed": ord_status == "COMPLETED",
                            }
                        ],
                        "confirmedAt": confirmed_at,
                        "shippedAt": shipped_at,
                        "completedAt": completed_at,
                        "cancelledAt": cancelled_at,
                        "createdAt": created_dt,
                        "updatedAt": completed_at or shipped_at or confirmed_at or created_dt,
                    }
                },
                upsert=True,
            )
            total_orders_upserted += 1

        # 5. Seed 2 official Seller Replies on 5-star reviews so Buyer PDP immediately showcases Seller Reply,
        # while leaving low-star (1-3★) reviews unreplied for Seller Sidekick CSKH demo!
        high_reviews = list(
            db.reviews.find({"shopId": shop_id, "rating": 5}).limit(2)
        )
        for hr in high_reviews:
            if not (hr.get("sellerReply") or {}).get("publishedText"):
                db.reviews.update_one(
                    {"_id": hr["_id"]},
                    {
                        "$set": {
                            "sellerReply": {
                                "draftText": None,
                                "publishedText": (
                                    f"Cảm ơn bạn đã tin tưởng lựa chọn sản phẩm chính hãng tại {shop_name}! "
                                    "Sự hài lòng của bạn là động lực lớn nhất để đội ngũ tiếp tục phục vụ chu đáo hơn mỗi ngày."
                                ),
                                "repliedAt": now - timedelta(days=2),
                                "repliedBy": user_id,
                            }
                        }
                    },
                )

        summary_rows.append(
            f"  - {cfg['email']} -> {shop_name} ({len(products)} SP, {len(cfg['vouchers'])} vouchers, {len(layout['blocks'])} storefront blocks)"
        )

    print(f"[DAC-36] Seeded 4 Mall Shops & {total_orders_upserted} historical orders on '{db_name}':")
    for row in summary_rows:
        print(row)


if __name__ == "__main__":
    main()
