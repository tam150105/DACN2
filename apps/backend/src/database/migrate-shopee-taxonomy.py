"""
Idempotent MongoDB Atlas migration script to seed the Shopee-style category tree
(`categories` collection) and classify all products in `dacn2_marketplace.products`
with `targetGender`, `subCategory`, and 3-level `categoryPath` without breaking
the existing `category` (`FASHION` | `LIPSTICK` | `SKINCARE`) AI domain field.
"""

from datetime import datetime, timezone
import os
from pathlib import Path
import unicodedata
import dns.resolver
from dotenv import load_dotenv
from pymongo import MongoClient

WORKSPACE_ROOT = Path(__file__).resolve().parents[4]
load_dotenv(WORKSPACE_ROOT / ".env")
load_dotenv(WORKSPACE_ROOT / "backend" / ".env")

SHOPEE_CATEGORIES = [
    {
        "_id": "thoi-trang-nam",
        "slug": "thoi-trang-nam",
        "name": "Thời Trang Nam",
        "aiCategory": "FASHION",
        "aiCategories": ["FASHION"],
        "targetGender": "MALE",
        "order": 1,
        "subCategories": [
            {"slug": "ao-khoac-nam", "name": "Áo Khoác"},
            {"slug": "ao-vest-blazer-nam", "name": "Áo Vest và Blazer"},
            {"slug": "ao-hoodie-len-ni-nam", "name": "Áo Hoodie, Áo Len & Áo Nỉ"},
            {"slug": "quan-jeans-nam", "name": "Quần Jeans"},
            {"slug": "quan-dai-quan-au-nam", "name": "Quần Dài/Quần Âu"},
            {"slug": "quan-short-nam", "name": "Quần Short"},
            {"slug": "ao-nam", "name": "Áo"},
            {"slug": "ao-ba-lo-nam", "name": "Áo Ba Lỗ"},
            {"slug": "do-lot-nam", "name": "Đồ Lót"},
            {"slug": "do-ngu-nam", "name": "Đồ Ngủ"},
            {"slug": "do-bo-nam", "name": "Đồ Bộ"},
            {"slug": "vo-tat-nam", "name": "Vớ/Tất"},
            {"slug": "trang-phuc-truyen-thong-nam", "name": "Trang Phục Truyền Thống"},
            {"slug": "do-hoa-trang-nam", "name": "Đồ Hóa Trang"},
            {"slug": "trang-phuc-nganh-nghe-nam", "name": "Trang Phục Ngành Nghề"},
            {"slug": "trang-suc-nam", "name": "Trang Sức Nam"},
            {"slug": "kinh-mat-nam", "name": "Kính Mắt Nam"},
            {"slug": "that-lung-nam", "name": "Thắt Lưng Nam"},
            {"slug": "ca-vat-no-co", "name": "Cà vạt & Nơ cổ"},
            {"slug": "phu-kien-nam", "name": "Phụ Kiện Nam"},
            {"slug": "khac-nam", "name": "Khác"},
        ],
    },
    {
        "_id": "thoi-trang-nu",
        "slug": "thoi-trang-nu",
        "name": "Thời Trang Nữ",
        "aiCategory": "FASHION",
        "aiCategories": ["FASHION"],
        "targetGender": "FEMALE",
        "order": 2,
        "subCategories": [
            {"slug": "quan-nu", "name": "Quần"},
            {"slug": "quan-dui-nu", "name": "Quần đùi"},
            {"slug": "chan-vay", "name": "Chân váy"},
            {"slug": "quan-jeans-nu", "name": "Quần jeans"},
            {"slug": "dam-vay", "name": "Đầm/Váy"},
            {"slug": "vay-cuoi", "name": "Váy cưới"},
            {"slug": "do-lien-than", "name": "Đồ liền thân"},
            {"slug": "ao-khoac-choang-vest-nu", "name": "Áo khoác, Áo choàng & Vest"},
            {"slug": "ao-len-cardigan-nu", "name": "Áo len & Cardigan"},
            {"slug": "hoodie-ao-ni-nu", "name": "Hoodie và Áo nỉ"},
            {"slug": "bo-nu", "name": "Bộ"},
            {"slug": "do-lot-nu", "name": "Đồ lót"},
            {"slug": "do-ngu-nu", "name": "Đồ ngủ"},
            {"slug": "ao-nu", "name": "Áo"},
            {"slug": "do-tap-nu", "name": "Đồ tập"},
            {"slug": "do-bau", "name": "Đồ Bầu"},
            {"slug": "do-truyen-thong-nu", "name": "Đồ truyền thống"},
            {"slug": "do-hoa-trang-nu", "name": "Đồ hóa trang"},
            {"slug": "vai", "name": "Vải"},
            {"slug": "vo-tat-nu", "name": "Vớ/ Tất"},
            {"slug": "khac-nu", "name": "Khác"},
        ],
    },
    {
        "_id": "sac-dep",
        "slug": "sac-dep",
        "name": "Sắc Đẹp",
        "aiCategory": "SKINCARE",
        "aiCategories": ["LIPSTICK", "SKINCARE"],
        "targetGender": "UNISEX",
        "order": 3,
        "subCategories": [
            {"slug": "cham-soc-da-mat", "name": "Chăm sóc da mặt"},
            {"slug": "tam-cham-soc-co-the", "name": "Tắm & chăm sóc cơ thể"},
            {"slug": "trang-diem", "name": "Trang điểm"},
            {"slug": "cham-soc-toc", "name": "Chăm sóc tóc"},
            {"slug": "dung-cu-phu-kien-lam-dep", "name": "Dụng cụ & Phụ kiện Làm đẹp"},
            {"slug": "ve-sinh-rang-mieng", "name": "Vệ sinh răng miệng"},
            {"slug": "nuoc-hoa", "name": "Nước hoa"},
            {"slug": "cham-soc-nam-gioi", "name": "Chăm sóc nam giới"},
            {"slug": "cham-soc-phu-nu", "name": "Chăm sóc phụ nữ"},
            {"slug": "bo-san-pham-lam-dep", "name": "Bộ sản phẩm làm đẹp"},
            {"slug": "khac-sac-dep", "name": "Khác"},
        ],
    },
]


def classify_product(doc: dict) -> dict:
    category = str(doc.get("category") or "FASHION").upper()
    shop_name = unicodedata.normalize("NFC", str(doc.get("shopName") or "")).lower()
    name = unicodedata.normalize("NFC", str(doc.get("name") or "")).lower()

    if category == "FASHION":
        # Coolmate is Men's fashion; Teelab & Việt Hàn Style streetwear are Unisex (fit both Men & Women)
        if "coolmate" in shop_name or ("nam" in name and "nữ" not in name):
            gender = "MALE"
        elif "nữ" in name and "nam" not in name:
            gender = "FEMALE"
        else:
            gender = "UNISEX"

        root_label = "Thời Trang Nữ" if gender == "FEMALE" else "Thời Trang Nam"

        if any(k in name for k in ["quần lót", "sịp", "boxer"]):
            return {
                "targetGender": "MALE" if "nam" in name or "coolmate" in shop_name else gender,
                "subCategory": "Đồ Lót",
                "categoryPath": ["Thời Trang Nam", "Đồ Lót", "Quần Lót Nam"],
            }
        if any(k in name for k in ["quần jean", "denim"]):
            return {
                "targetGender": gender,
                "subCategory": "Quần Jeans",
                "categoryPath": [root_label, "Quần Jeans", "Quần Jeans Ống Rộng"],
            }
        if any(k in name for k in ["set nỉ", "hoodie set", "hoodie zip set", "đồ bộ"]):
            return {
                "targetGender": gender,
                "subCategory": "Đồ Bộ",
                "categoryPath": [root_label, "Đồ Bộ", "Set Nỉ Hoodie"],
            }
        if any(k in name for k in ["hoodie", "sweater", "áo nỉ", "giữ nhiệt"]):
            leaf = (
                "Áo Hoodie"
                if "hoodie" in name
                else "Áo Giữ Nhiệt"
                if "giữ nhiệt" in name
                else "Áo Nỉ"
            )
            return {
                "targetGender": gender,
                "subCategory": "Áo Hoodie, Áo Len & Áo Nỉ",
                "categoryPath": [root_label, "Áo Hoodie, Áo Len & Áo Nỉ", leaf],
            }
        if any(k in name for k in ["áo khoác", "jacket", "bomber"]):
            return {
                "targetGender": gender,
                "subCategory": "Áo Khoác",
                "categoryPath": [root_label, "Áo Khoác", "Áo Khoác"],
            }
        if any(k in name for k in ["balo", "backpack"]):
            return {
                "targetGender": gender,
                "subCategory": "Phụ Kiện Nam",
                "categoryPath": [root_label, "Phụ Kiện Nam", "Balo & Túi"],
            }
        if "túi giấy" in name:
            return {
                "targetGender": gender,
                "subCategory": "Khác",
                "categoryPath": [root_label, "Khác", "Túi Giấy"],
            }
        return {
            "targetGender": gender,
            "subCategory": "Áo",
            "categoryPath": [root_label, "Áo", "Áo Thun"],
        }

    if category == "LIPSTICK":
        if any(k in name for k in ["cọ trang điểm", "bộ cọ"]):
            return {
                "targetGender": "FEMALE",
                "subCategory": "Dụng cụ & Phụ kiện Làm đẹp",
                "categoryPath": ["Sắc Đẹp", "Dụng cụ & Phụ kiện Làm đẹp", "Cọ trang điểm"],
            }
        if "combo" in name:
            return {
                "targetGender": "FEMALE",
                "subCategory": "Bộ sản phẩm làm đẹp",
                "categoryPath": ["Sắc Đẹp", "Bộ sản phẩm làm đẹp", "Bộ trang điểm"],
            }
        if "son" in name:
            return {
                "targetGender": "FEMALE",
                "subCategory": "Trang điểm",
                "categoryPath": ["Sắc Đẹp", "Trang điểm", "Trang điểm môi"],
            }
        if any(k in name for k in ["phấn mắt", "kẻ mắt", "eyeliner"]):
            return {
                "targetGender": "FEMALE",
                "subCategory": "Trang điểm",
                "categoryPath": ["Sắc Đẹp", "Trang điểm", "Trang điểm mắt"],
            }
        return {
            "targetGender": "FEMALE",
            "subCategory": "Trang điểm",
            "categoryPath": ["Sắc Đẹp", "Trang điểm", "Trang điểm mặt"],
        }

    # SKINCARE (under Sắc Đẹp)
    if any(k in name for k in ["bộ đôi", "bộ kem"]):
        return {
            "targetGender": "UNISEX",
            "subCategory": "Bộ sản phẩm làm đẹp",
            "categoryPath": ["Sắc Đẹp", "Bộ sản phẩm làm đẹp", "Bộ chăm sóc da"],
        }
    if any(k in name for k in ["rửa mặt", "tẩy trang", "micellar", "foaming"]):
        return {
            "targetGender": "UNISEX",
            "subCategory": "Chăm sóc da mặt",
            "categoryPath": ["Sắc Đẹp", "Chăm sóc da mặt", "Sữa rửa mặt & Tẩy trang"],
        }
    if any(k in name for k in ["serum", "tinh chất"]):
        return {
            "targetGender": "UNISEX",
            "subCategory": "Chăm sóc da mặt",
            "categoryPath": ["Sắc Đẹp", "Chăm sóc da mặt", "Serum & Tinh chất"],
        }
    if any(k in name for k in ["dán mụn", "lấy nhân mụn", "duo+"]):
        return {
            "targetGender": "UNISEX",
            "subCategory": "Chăm sóc da mặt",
            "categoryPath": ["Sắc Đẹp", "Chăm sóc da mặt", "Đặc trị mụn"],
        }
    return {
        "targetGender": "UNISEX",
        "subCategory": "Chăm sóc da mặt",
        "categoryPath": ["Sắc Đẹp", "Chăm sóc da mặt", "Kem dưỡng & Phục hồi"],
    }


def main() -> None:
    dns.resolver.default_resolver = dns.resolver.Resolver(configure=False)
    dns.resolver.default_resolver.nameservers = ["8.8.8.8", "1.1.1.1"]

    uri = os.getenv("MONGODB_URI", "").strip()
    if not uri:
        raise RuntimeError("MONGODB_URI is missing in .env / backend/.env")

    db_name = uri.rsplit("/", 1)[-1].split("?")[0] or "dacn2_marketplace"
    client = MongoClient(uri, serverSelectionTimeoutMS=8000)
    db = client[db_name]
    now = datetime.now(timezone.utc)

    # 1. Upsert Shopee 3-root category tree into `categories` collection and prune old split docs
    cat_col = db["categories"]
    valid_ids = [c["_id"] for c in SHOPEE_CATEGORIES]
    cat_col.delete_many({"_id": {"$nin": valid_ids}})
    for cat in SHOPEE_CATEGORIES:
        cat_doc = dict(cat)
        cat_doc["updatedAt"] = now
        cat_col.update_one(
            {"_id": cat["_id"]},
            {"$set": cat_doc, "$setOnInsert": {"createdAt": now}},
            upsert=True,
        )
    cat_col.create_index([("slug", 1)], unique=True)
    cat_col.create_index([("order", 1)])
    print(f"Upserted {len(SHOPEE_CATEGORIES)} Shopee root categories into `{db_name}.categories`.")

    # 2. Classify and update all products
    prod_col = db["products"]
    prod_col.create_index([("category", 1), ("targetGender", 1), ("subCategory", 1)])
    prod_col.create_index([("targetGender", 1)])
    prod_col.create_index([("subCategory", 1)])

    docs = list(prod_col.find({}))
    summary: dict[str, int] = {}
    for doc in docs:
        tax = classify_product(doc)
        prod_col.update_one(
            {"_id": doc["_id"]},
            {"$set": tax},
        )
        key = f"{doc.get('category')} | {tax['targetGender']} | {tax['subCategory']}"
        summary[key] = summary.get(key, 0) + 1
        print(
            f"  - [{tax['targetGender']:6s}] {' > '.join(tax['categoryPath'])} :: {doc.get('name', '')[:58]}"
        )

    print(f"\nMigrated {len(docs)}/{len(docs)} products on Atlas. Breakdown:")
    for k in sorted(summary):
        print(f"  {k}: {summary[k]}")


if __name__ == "__main__":
    main()
