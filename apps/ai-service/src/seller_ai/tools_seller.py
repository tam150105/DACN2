"""
Seller Business Intelligence & Privacy-Safe Market Benchmark RAG Tools (`DAC-35` / `PB-07`).
Strictly isolates internal shop data by `shop_id` (`BR-CAT-01`), while exposing anonymized
category-level aggregates for competitive benchmarking without cross-shop data leakage.
"""

from datetime import datetime, timedelta, timezone
import statistics
from typing import Any, Dict, List, Optional

from ..harness.concierge_helpers import extract_review_metrics
from ..harness.guardrails import sanitize_untrusted_text
from ..harness.tools_rag import FALLBACK_PRODUCTS, FALLBACK_SHOPS, catalog_rag_tools
from ..review_trust.sku_shield import ASPECT_LABELS_VI


class SellerBiTools:
    def _db(self):
        return catalog_rag_tools._get_db()

    def get_shop_record(self, shop_id: str) -> Optional[Dict[str, Any]]:
        if not shop_id:
            return None
        db = self._db()
        if db is not None:
            doc = db["shops"].find_one({"_id": shop_id})
            if doc:
                return {
                    "id": str(doc["_id"]),
                    "name": str(doc.get("name") or ""),
                    "description": str(doc.get("description") or ""),
                    "policyAndPromotions": str(doc.get("policyAndPromotions") or ""),
                    "themeColor": str(doc.get("themeColor") or "#111827"),
                    "vouchers": list(doc.get("vouchers") or []),
                    "status": str(doc.get("status") or "ACTIVE"),
                }
        for s in FALLBACK_SHOPS:
            if s["id"] == shop_id:
                return {
                    "id": s["id"],
                    "name": s["name"],
                    "description": "",
                    "policyAndPromotions": s.get("policyAndPromotions", ""),
                    "themeColor": "#111827",
                    "vouchers": [],
                    "status": s.get("status", "ACTIVE"),
                }
        return None

    def get_other_shop_names(self, shop_id: str) -> List[str]:
        return catalog_rag_tools.get_other_shop_names(shop_id)

    def get_owned_products(self, shop_id: str) -> List[Dict[str, Any]]:
        """
        Returns ALL products belonging to `shop_id` (both ACTIVE and INACTIVE drafts owned by this Seller),
        stripping only vector embeddings and account secrets.
        """
        db = self._db()
        if db is not None:
            docs = list(db["products"].find({"shopId": shop_id}))
            if docs:
                return [catalog_rag_tools._strip_secret_fields(d) for d in docs]
        return [
            catalog_rag_tools._strip_secret_fields(p)
            for p in FALLBACK_PRODUCTS
            if p["shopId"] == shop_id
        ]

    # --- Tool 1: Revenue, Orders & Dead-Stock Pulse ---
    def get_shop_revenue_and_orders(self, shop_id: str, days: int = 30) -> Dict[str, Any]:
        db = self._db()
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(days=days)

        day_map: Dict[str, Dict[str, Any]] = {}
        for i in range(min(days, 14) - 1, -1, -1):
            d_key = (now - timedelta(days=i)).strftime("%m-%d")
            day_map[d_key] = {"date": d_key, "revenueVnd": 0, "orderCount": 0}

        orders: List[Dict[str, Any]] = []
        if db is not None:
            raw_orders = list(db["orders"].find({"shopId": shop_id}).sort("createdAt", -1).limit(200))
            for o in raw_orders:
                created = o.get("createdAt")
                if isinstance(created, datetime):
                    if created.tzinfo is None:
                        created = created.replace(tzinfo=timezone.utc)
                    if created < cutoff:
                        continue
                orders.append(o)

        gross_rev = 0
        settled_rev = 0
        pending_rev = 0
        pending_confirm = 0
        ready_to_ship = 0
        shipping_cnt = 0
        completed_cnt = 0
        cancelled_cnt = 0
        sold_by_prod: Dict[str, Dict[str, Any]] = {}

        for o in orders:
            st = str(o.get("orderStatus") or o.get("status") or "PENDING_CONFIRM").upper()
            total = int(o.get("grandTotal") or o.get("totalAmount") or 0)
            created = o.get("createdAt")
            d_key = created.strftime("%m-%d") if isinstance(created, datetime) else None

            if st == "PENDING_CONFIRM":
                pending_confirm += 1
            elif st == "CONFIRMED":
                ready_to_ship += 1
            elif st == "SHIPPING":
                shipping_cnt += 1
            elif st == "COMPLETED":
                completed_cnt += 1
            elif st == "CANCELLED":
                cancelled_cnt += 1

            if st != "CANCELLED":
                gross_rev += total
                if st == "COMPLETED":
                    settled_rev += total
                else:
                    pending_rev += total
                if d_key and d_key in day_map:
                    day_map[d_key]["revenueVnd"] += total
                    day_map[d_key]["orderCount"] += 1

                for it in o.get("items") or []:
                    pid = str(it.get("productId") or "")
                    if not pid:
                        continue
                    qty = int(it.get("quantity") or 1)
                    line = int(it.get("lineTotal") or (int(it.get("unitPrice") or 0) * qty))
                    rec = sold_by_prod.setdefault(
                        pid,
                        {"productId": pid, "name": str(it.get("productName") or ""), "soldQty": 0, "revenueVnd": 0},
                    )
                    rec["soldQty"] += qty
                    rec["revenueVnd"] += line

        owned_products = self.get_owned_products(shop_id)
        dead_stock = [
            {
                "id": p["id"],
                "name": p["name"],
                "totalStock": sum(int(v.get("stock") or 0) for v in p.get("variants", [])),
                "minPrice": min((int(v.get("sellingPrice") or 0) for v in p.get("variants", [])), default=0),
            }
            for p in owned_products
            if p.get("status") == "ACTIVE" and p["id"] not in sold_by_prod
        ]
        top_selling = sorted(sold_by_prod.values(), key=lambda x: (x["revenueVnd"], x["soldQty"]), reverse=True)[:5]

        total_orders = len(orders)
        valid_orders = max(0, total_orders - cancelled_cnt)
        aov = round(gross_rev / valid_orders) if valid_orders > 0 else 0
        cancel_rate = round((cancelled_cnt / total_orders) * 100, 1) if total_orders > 0 else 0.0

        return {
            "daysWindow": days,
            "totalOrders": total_orders,
            "pendingConfirmOrders": pending_confirm,
            "readyToShipOrders": ready_to_ship,
            "shippingOrders": shipping_cnt,
            "completedOrders": completed_cnt,
            "cancelledOrders": cancelled_cnt,
            "cancelRatePercent": cancel_rate,
            "grossRevenueVnd": gross_rev,
            "settledRevenueVnd": settled_rev,
            "pendingSettlementVnd": pending_rev,
            "avgOrderValueVnd": aov,
            "dailySeries": list(day_map.values()),
            "topSellingProducts": top_selling,
            "zeroOrderProducts": dead_stock[:5],
        }

    # --- Tool 2: Granular SKU Color x Size Heatmap & Broken-Size Detector ---
    def get_shop_sku_inventory_matrix(
        self,
        shop_id: str,
        focus_product_ids: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        products = self.get_owned_products(shop_id)
        if focus_product_ids:
            focused = [p for p in products if p["id"] in set(focus_product_ids)]
            if focused:
                products = focused

        out_of_stock_skus: List[Dict[str, Any]] = []
        low_stock_skus: List[Dict[str, Any]] = []
        broken_size_products: List[Dict[str, Any]] = []
        inactive_products: List[str] = []

        # Build a clean Color x Size heatmap for top / focused product(s)
        heatmap_rows: List[Dict[str, Any]] = []
        all_size_cols: List[str] = []
        standard_order = ["XS", "S", "M", "L", "XL", "2XL", "XXL", "3XL", "Tiêu chuẩn"]

        for p in products:
            if p.get("status") == "INACTIVE":
                inactive_products.append(p["name"])
            variants = p.get("variants") or []
            total_stock = sum(int(v.get("stock") or 0) for v in variants)
            zero_sizes: List[str] = []
            abundant_sizes: List[str] = []

            by_color: Dict[str, Dict[str, int]] = {}
            for v in variants:
                stk = int(v.get("stock") or 0)
                sku = str(v.get("skuCode") or "")
                attrs = v.get("attributes") or {}
                color = str(
                    attrs.get("color")
                    or attrs.get("shade")
                    or attrs.get("màu")
                    or attrs.get("skinType")
                    or "Mặc định"
                ).strip()
                size = str(
                    attrs.get("size")
                    or attrs.get("volume")
                    or attrs.get("weight")
                    or attrs.get("kích cỡ")
                    or "Tiêu chuẩn"
                ).strip()

                if size not in all_size_cols:
                    all_size_cols.append(size)
                by_color.setdefault(color, {})[size] = by_color.get(color, {}).get(size, 0) + stk

                if stk <= 0:
                    zero_sizes.append(f"{color}/{size}")
                    out_of_stock_skus.append(
                        {"productName": p["name"], "skuCode": sku, "variant": f"{color} · {size}", "stock": 0}
                    )
                elif stk <= 5:
                    low_stock_skus.append(
                        {"productName": p["name"], "skuCode": sku, "variant": f"{color} · {size}", "stock": stk}
                    )
                elif stk >= 10:
                    abundant_sizes.append(f"{color}/{size} ({stk})")

            if zero_sizes and total_stock >= 8:
                broken_size_products.append(
                    {
                        "productId": p["id"],
                        "productName": p["name"],
                        "totalStock": total_stock,
                        "depletedVariants": zero_sizes[:4],
                        "abundantVariants": abundant_sizes[:3],
                    }
                )

            if len(heatmap_rows) < 6:
                for color_label, sz_map in list(by_color.items())[:2]:
                    heatmap_rows.append(
                        {
                            "productName": p["name"][:38],
                            "color": color_label[:22],
                            "cells": sz_map,
                        }
                    )

        all_size_cols.sort(
            key=lambda s: standard_order.index(s.upper()) if s.upper() in standard_order else 99
        )

        return {
            "totalProducts": len(products),
            "inactiveDraftProducts": inactive_products[:5],
            "outOfStockSkuCount": len(out_of_stock_skus),
            "lowStockSkuCount": len(low_stock_skus),
            "outOfStockSkus": out_of_stock_skus[:8],
            "lowStockSkus": low_stock_skus[:8],
            "brokenSizeProducts": broken_size_products[:5],
            "sizeColumns": all_size_cols[:6],
            "heatmapRows": heatmap_rows[:6],
        }

    # --- Tool 3: Review Root-Cause Diagnostics (Amazon Amelia style) ---
    def get_shop_review_diagnostics(
        self,
        shop_id: str,
        focus_product_ids: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        products = self.get_owned_products(shop_id)
        prod_by_id = {p["id"]: p for p in products}
        target_set = set(focus_product_ids) if focus_product_ids else None

        warning_shield_items: List[Dict[str, Any]] = []
        trust_scores: List[int] = []
        ratings: List[float] = []

        for p in products:
            if target_set and p["id"] not in target_set:
                continue
            m = extract_review_metrics(p)
            if m["reviewCount"] > 0:
                trust_scores.append(m["trustScorePercent"])
                ratings.append(m["trustWeightedRating"])
            shield = m["skuShield"]
            if shield and shield.status == "WARNING":
                warning_shield_items.append(
                    {
                        "productId": p["id"],
                        "productName": p["name"],
                        "category": p.get("category", "FASHION"),
                        "affectedAspect": shield.affectedAspect,
                        "aspectLabel": ASPECT_LABELS_VI.get(shield.affectedAspect, shield.affectedAspect),
                        "negativeCount": shield.negativeCount,
                        "positiveCount": shield.positiveCount,
                        "shieldTitle": shield.title,
                        "shieldMessage": shield.message,
                    }
                )

        unreplied_low_star: List[Dict[str, Any]] = []
        unreplied_total = 0
        suspicious_reviews: List[Dict[str, Any]] = []

        db = self._db()
        if db is not None:
            query: Dict[str, Any] = {"shopId": shop_id, "isHiddenByAdmin": {"$ne": True}}
            if target_set:
                query["productId"] = {"$in": list(target_set)}
            revs = list(db["reviews"].find(query).sort("createdAt", -1).limit(120))
            for r in revs:
                reply_obj = r.get("sellerReply") or {}
                published = str(reply_obj.get("publishedText") or "").strip()
                if not published:
                    unreplied_total += 1
                rating = int(r.get("rating") or 5)
                pid = str(r.get("productId") or "")
                pname = (prod_by_id.get(pid) or {}).get("name", "Sản phẩm của shop")
                pcat = (prod_by_id.get(pid) or {}).get("category", "FASHION")
                ai_sum = r.get("aiSummary") or {}

                if not published and rating <= 3 and len(unreplied_low_star) < 5:
                    unreplied_low_star.append(
                        {
                            "reviewId": str(r["_id"]),
                            "productId": pid,
                            "productName": pname,
                            "category": pcat,
                            "buyerDisplayName": str(r.get("buyerDisplayName") or "Khách hàng"),
                            "rating": rating,
                            "skuCode": str(r.get("skuCode") or ""),
                            "content": sanitize_untrusted_text(str(r.get("content") or ""))[:220],
                            "aspects": ai_sum.get("aspects") or [],
                        }
                    )
                if ai_sum.get("isSuspicious") and len(suspicious_reviews) < 5:
                    suspicious_reviews.append(
                        {
                            "reviewId": str(r["_id"]),
                            "productName": pname,
                            "rating": rating,
                            "credibilityWeight": round(float(ai_sum.get("credibilityWeight") or 0.2), 2),
                            "reasons": list(ai_sum.get("suspicionReasons") or []),
                            "snippet": sanitize_untrusted_text(str(r.get("content") or ""))[:140],
                        }
                    )

        return {
            "avgShopTrustRating": round(statistics.mean(ratings), 2) if ratings else 0.0,
            "avgShopTrustScorePercent": round(statistics.mean(trust_scores)) if trust_scores else 100,
            "warningShieldCount": len(warning_shield_items),
            "warningShieldProducts": warning_shield_items[:5],
            "unrepliedReviewCount": unreplied_total,
            "unrepliedLowStarReviews": unreplied_low_star,
            "suspiciousSeedingCount": len(suspicious_reviews),
            "suspiciousReviewSamples": suspicious_reviews,
        }

    # --- Tool 4: Privacy-Safe Anonymized Category Benchmark ---
    def get_anonymized_category_benchmark(self, shop_id: str) -> Dict[str, Any]:
        """
        Computes anonymized category-wide median price, P25–P75 price band, and average AI Trust Score
        so a Seller can benchmark positioning WITHOUT seeing any competitor shop's private metrics.
        """
        owned = [p for p in self.get_owned_products(shop_id) if p.get("status") == "ACTIVE"]
        primary_cat = "FASHION"
        if owned:
            counts: Dict[str, int] = {}
            for p in owned:
                c = str(p.get("category") or "FASHION").upper()
                counts[c] = counts.get(c, 0) + 1
            primary_cat = max(counts.items(), key=lambda kv: kv[1])[0]

        all_public = [
            p
            for p in catalog_rag_tools.search_public_products("")
            if str(p.get("category") or "").upper() == primary_cat
        ]
        cat_prices: List[int] = []
        cat_trust: List[int] = []
        cat_ratings: List[float] = []
        shop_prices: List[int] = []
        shop_trust: List[int] = []

        for p in all_public:
            prices = [int(v.get("sellingPrice") or 0) for v in p.get("variants", []) if v.get("sellingPrice")]
            if prices:
                mp = min(prices)
                cat_prices.append(mp)
                if p.get("shopId") == shop_id:
                    shop_prices.append(mp)
            m = extract_review_metrics(p)
            if m["reviewCount"] > 0:
                cat_trust.append(m["trustScorePercent"])
                cat_ratings.append(m["trustWeightedRating"])
                if p.get("shopId") == shop_id:
                    shop_trust.append(m["trustScorePercent"])

        cat_prices.sort()
        n = len(cat_prices)
        p25 = cat_prices[int(n * 0.25)] if n else 0
        median_p = int(statistics.median(cat_prices)) if n else 0
        p75 = cat_prices[min(n - 1, int(n * 0.75))] if n else 0
        shop_median_p = int(statistics.median(shop_prices)) if shop_prices else 0
        cat_avg_trust = round(statistics.mean(cat_trust)) if cat_trust else 90
        shop_avg_trust = round(statistics.mean(shop_trust)) if shop_trust else cat_avg_trust

        return {
            "primaryCategory": primary_cat,
            "anonymizedPeerProductCount": n,
            "categoryPriceP25Vnd": p25,
            "categoryMedianPriceVnd": median_p,
            "categoryPriceP75Vnd": p75,
            "shopMedianPriceVnd": shop_median_p,
            "categoryAvgTrustScorePercent": cat_avg_trust,
            "categoryAvgTrustRating": round(statistics.mean(cat_ratings), 2) if cat_ratings else 4.5,
            "shopAvgTrustScorePercent": shop_avg_trust,
            "privacyGuarantee": "ANONYMIZED_AGGREGATE_ONLY_NO_COMPETITOR_SECRETS",
        }


seller_bi_tools = SellerBiTools()
