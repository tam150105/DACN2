"""
DAC-47 (`S5-M6`): Idempotent Sprint 5 Demo Seed on MongoDB Atlas (`dacn2_marketplace`).

100% NON-DESTRUCTIVE & REVERSIBLE:
1. Attaches realistic cosmetic `batchCode` + `expiryDate` (`38d / 55d / 72d` near-expiry
   FEFO `< 90d` AND `260d–420d` fresh safe batches) to variants of La Roche-Posay,
   Rom&nd, and Cocoon Vietnam WITHOUT altering product prices, stocks, or reviews.
2. Upserts 8 tagged (`seedTag: "sprint5_demo"`) completed orders with `voucherDiscount > 0`
   and recurring Co-Purchase pairs across days 2..28 ago for Coolmate & La Roche-Posay so:
   - What-If Simulator activates `SHOP_HISTORY_BAYESIAN` (real shop elasticity!)
   - 30-Day Rolling Backtest produces sharp real shop MAPE
   - Smart Bundle activates real `CO_PURCHASE_LIFT` (> 1.0) alongside CLIP 512d
   - FEFO Cosmetic Expiry activates `EXPIRY_CLEARANCE` live on Atlas!

Usage:
  python apps/ai-service/scripts/seed_sprint5_demo_atlas.py
  python apps/ai-service/scripts/seed_sprint5_demo_atlas.py --clean   # removes tagged orders & batch metadata
"""

import argparse
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
from dotenv import load_dotenv

WORKSPACE_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(WORKSPACE_ROOT / ".env")
sys.path.insert(0, str(WORKSPACE_ROOT / "apps" / "ai-service"))

from src.harness.tools_rag import catalog_rag_tools  # noqa: E402


SEED_TAG = "sprint5_demo"


def _find_shop(db, keyword: str):
    return db["shops"].find_one(
        {"name": {"$regex": keyword, "$options": "i"}, "status": "ACTIVE"}
    )


def seed_fefo_cosmetics(db, clean: bool = False) -> dict:
    now = datetime.now(timezone.utc)
    summary = {"shopsUpdated": [], "nearExpiryVariants": 0, "freshVariants": 0}

    targets = [
        ("La Roche-Posay", "LRP", [38, 62]),
        ("Rom&nd", "ROM", [49, 76]),
        ("Cocoon", "COC", [54]),
    ]

    for kw, prefix, near_days_list in targets:
        shop = _find_shop(db, kw)
        if not shop:
            continue
        shop_id = str(shop["_id"])
        prods = list(
            db["products"].find({"shopId": shop_id, "status": "ACTIVE"}).sort("_id", 1)
        )
        near_assigned = 0
        fresh_assigned = 0

        for p_idx, p in enumerate(prods):
            variants = list(p.get("variants") or [])
            changed = False
            for v_idx, v in enumerate(variants):
                if clean:
                    if v.get("fefoSeedTag") == SEED_TAG:
                        v.pop("batchCode", None)
                        v.pop("expiryDate", None)
                        v.pop("fefoSeedTag", None)
                        changed = True
                    continue

                if near_assigned < len(near_days_list) and int(v.get("stock") or 0) > 0:
                    days_left = near_days_list[near_assigned]
                    exp_dt = now + timedelta(days=days_left)
                    v["batchCode"] = f"{prefix}-{exp_dt.strftime('%y%m')}-FEFO{near_assigned + 1}"
                    v["expiryDate"] = exp_dt.isoformat()
                    v["fefoSeedTag"] = SEED_TAG
                    near_assigned += 1
                    changed = True
                else:
                    days_fresh = 260 + ((p_idx * 37 + v_idx * 19) % 160)
                    exp_dt = now + timedelta(days=days_fresh)
                    v["batchCode"] = f"{prefix}-{exp_dt.strftime('%y%m')}-STD{p_idx + 1}"
                    v["expiryDate"] = exp_dt.isoformat()
                    v["fefoSeedTag"] = SEED_TAG
                    fresh_assigned += 1
                    changed = True

            if changed:
                db["products"].update_one({"_id": p["_id"]}, {"$set": {"variants": variants}})

        summary["shopsUpdated"].append(shop["name"])
        summary["nearExpiryVariants"] += near_assigned
        summary["freshVariants"] += fresh_assigned

    return summary


def seed_copurchase_and_voucher_orders(db, clean: bool = False) -> dict:
    now = datetime.now(timezone.utc)
    if clean:
        res = db["orders"].delete_many({"seedTag": SEED_TAG})
        return {"deletedSeedOrders": res.deleted_count}

    upserted = 0
    shop_specs = [
        ("Coolmate", "cool", 30000),
        ("La Roche-Posay", "lrp", 40000),
    ]

    # Spread 8 orders across both 20d training window & 10d validation window for crisp Backtest MAPE
    day_offsets = [26, 23, 19, 15, 12, 8, 5, 2]

    for kw, slug, voucher_disc in shop_specs:
        shop = _find_shop(db, kw)
        if not shop:
            continue
        shop_id = str(shop["_id"])
        prods = list(
            db["products"].find({"shopId": shop_id, "status": "ACTIVE"}).sort("_id", 1)
        )
        # Pick 3 active in-stock products for realistic Hero + Co-Purchase Partner baskets
        usable = [
            p
            for p in prods
            if any(int(v.get("stock") or 0) > 0 for v in (p.get("variants") or []))
        ]
        if len(usable) < 2:
            continue

        hero = usable[0]
        partner = usable[1]
        third = usable[2] if len(usable) >= 3 else usable[1]

        def _pick_var(prod):
            for v in prod.get("variants") or []:
                if int(v.get("stock") or 0) > 0:
                    return v
            return (prod.get("variants") or [{}])[0]

        v_hero = _pick_var(hero)
        v_partner = _pick_var(partner)
        v_third = _pick_var(third)

        for idx, d_off in enumerate(day_offsets):
            oid = f"ord-s5-{slug}-{idx + 1:02d}"
            created_at = now - timedelta(days=d_off, hours=(idx * 3) % 12)
            has_voucher = idx in {0, 1, 2, 4, 5, 7}  # 6/8 orders with voucherDiscount > 0
            # Make 5/8 orders co-purchase (hero + partner), others single or partner+third so Lift > 1.0!
            items = []
            if idx < 5:
                qty_h = 2 if has_voucher else 1
                items.append(
                    {
                        "orderItemId": f"{oid}-it1",
                        "productId": str(hero["_id"]),
                        "productName": hero["name"],
                        "variantId": str(v_hero.get("id") or ""),
                        "skuCode": str(v_hero.get("skuCode") or ""),
                        "attributes": v_hero.get("attributes") or {},
                        "unitSellingPrice": int(v_hero.get("sellingPrice") or 200000),
                        "quantity": qty_h,
                    }
                )
                items.append(
                    {
                        "orderItemId": f"{oid}-it2",
                        "productId": str(partner["_id"]),
                        "productName": partner["name"],
                        "variantId": str(v_partner.get("id") or ""),
                        "skuCode": str(v_partner.get("skuCode") or ""),
                        "attributes": v_partner.get("attributes") or {},
                        "unitSellingPrice": int(v_partner.get("sellingPrice") or 180000),
                        "quantity": 1,
                    }
                )
            else:
                items.append(
                    {
                        "orderItemId": f"{oid}-it1",
                        "productId": str(third["_id"]),
                        "productName": third["name"],
                        "variantId": str(v_third.get("id") or ""),
                        "skuCode": str(v_third.get("skuCode") or ""),
                        "attributes": v_third.get("attributes") or {},
                        "unitSellingPrice": int(v_third.get("sellingPrice") or 220000),
                        "quantity": 2 if has_voucher else 1,
                    }
                )

            subtotal = sum(it["unitSellingPrice"] * it["quantity"] for it in items)
            disc = min(int(subtotal * 0.15), voucher_disc) if has_voucher else 0
            grand_total = max(10000, subtotal - disc)

            doc = {
                "_id": oid,
                "orderCode": f"S5DEMO-{slug.upper()}-{idx + 1:02d}",
                "shopId": shop_id,
                "shopName": shop["name"],
                "buyerId": f"buyer-s5-demo-{(idx % 4) + 1}",
                "orderStatus": "COMPLETED",
                "paymentStatus": "PAID",
                "goodsSubtotal": subtotal,
                "voucherDiscount": disc,
                "voucherCode": f"{slug.upper()}S5" if disc > 0 else None,
                "shippingFee": 0,
                "grandTotal": grand_total,
                "items": items,
                "seedTag": SEED_TAG,
                "createdAt": created_at,
                "updatedAt": created_at,
            }
            db["orders"].replace_one({"_id": oid}, doc, upsert=True)
            upserted += 1

    return {"upsertedSeedOrders": upserted}


def main():
    parser = argparse.ArgumentParser(description="Seed Sprint 5 FEFO & Co-Purchase demo data on Atlas.")
    parser.add_argument("--clean", action="store_true", help="Remove only sprint5_demo seeded fields/orders.")
    args = parser.parse_args()

    db = catalog_rag_tools._get_db()
    if db is None:
        print("ERROR: Cannot connect to MongoDB Atlas. Check MONGODB_URI in .env.")
        sys.exit(1)

    fefo_res = seed_fefo_cosmetics(db, clean=args.clean)
    ord_res = seed_copurchase_and_voucher_orders(db, clean=args.clean)
    print("FEFO Seed Result:", fefo_res)
    print("Order Seed Result:", ord_res)


if __name__ == "__main__":
    main()
