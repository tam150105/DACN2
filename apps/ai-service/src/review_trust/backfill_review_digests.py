"""
Backfill Script: Generate and cache structured Gemini AI Review Digests
(`products.reviewSummary.aiDigest`) for all ACTIVE products that have visible reviews
on MongoDB Atlas, using the exact same fingerprint contract as NestJS `ReviewsService`.

Usage (from `apps/ai-service`):
  python -m src.review_trust.backfill_review_digests [--force] [--limit N]
"""
from __future__ import annotations

import argparse
import concurrent.futures
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from pymongo import MongoClient

from .schemas import ReviewDigestAspectInput, ReviewDigestSampleItem, ReviewSummarizeRequest
from .summarizer import DIGEST_SCHEMA_VERSION, summarize_product_reviews

WORKSPACE_ROOT = Path(__file__).resolve().parents[4]


def _resolve_main_repo_root() -> Optional[Path]:
    git_marker = WORKSPACE_ROOT / ".git"
    if git_marker.is_file():
        try:
            raw = git_marker.read_text(encoding="utf-8", errors="ignore").strip()
            if raw.lower().startswith("gitdir:"):
                git_dir = Path(raw.split(":", 1)[1].strip())
                if not git_dir.is_absolute():
                    git_dir = (WORKSPACE_ROOT / git_dir).resolve()
                if git_dir.parent.name == "worktrees" and git_dir.parent.parent.name == ".git":
                    return git_dir.parent.parent.parent
        except Exception:
            pass
    return None


def _load_env() -> None:
    candidates = [
        WORKSPACE_ROOT / ".env",
        WORKSPACE_ROOT / "apps" / "backend" / ".env",
        WORKSPACE_ROOT / "backend" / ".env",
    ]
    main_root = _resolve_main_repo_root()
    if main_root is not None:
        candidates.extend(
            [
                main_root / ".env",
                main_root / "apps" / "backend" / ".env",
                main_root / "backend" / ".env",
            ]
        )
    for path in candidates:
        if path.exists():
            load_dotenv(path, override=False)


def _configure_public_dns() -> None:
    try:
        import dns.resolver

        resolver = dns.resolver.Resolver(configure=False)
        resolver.nameservers = ["8.8.8.8", "1.1.1.1"]
        dns.resolver.default_resolver = resolver
    except Exception:
        pass


def _to_epoch_ms(val: Any) -> int:
    if isinstance(val, datetime):
        dt = val if val.tzinfo is not None else val.replace(tzinfo=timezone.utc)
        return int(dt.timestamp()) * 1000 + (dt.microsecond // 1000)
    if isinstance(val, str) and val.strip():
        try:
            dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return int(dt.timestamp()) * 1000 + (dt.microsecond // 1000)
        except Exception:
            return 0
    return 0


def _is_effectively_suspicious(doc: Dict[str, Any]) -> bool:
    ai = doc.get("aiSummary") or {}
    if not ai.get("isSuspicious"):
        return False
    mod = doc.get("moderation") or {}
    if mod.get("clearedFlag") is True and mod.get("revision") == doc.get("revision"):
        return False
    return True


def _compute_fingerprint(docs: List[Dict[str, Any]]) -> str:
    if not docs:
        return f"v{DIGEST_SCHEMA_VERSION}:0:0:0"
    trusted = 0
    suspicious = 0
    latest_ms = 0
    rating_sum = 0
    for d in docs:
        if _is_effectively_suspicious(d):
            suspicious += 1
        else:
            trusted += 1
        rating_sum += int(d.get("rating") or 0)
        ts = _to_epoch_ms(d.get("updatedAt") or d.get("createdAt"))
        if ts > latest_ms:
            latest_ms = ts
    return f"v{DIGEST_SCHEMA_VERSION}:{len(docs)}:{trusted}:{suspicious}:{rating_sum}:{latest_ms}"


def _process_one(
    prod: Dict[str, Any],
    reviews_col: Any,
    products_col: Any,
    force: bool,
) -> tuple[str, str, str]:
    pid = str(prod["_id"])
    name = str(prod.get("name") or "Sản phẩm")
    category = str(prod.get("category") or "FASHION")
    if category not in ("FASHION", "LIPSTICK", "SKINCARE"):
        category = "FASHION"

    docs = list(
        reviews_col.find(
            {
                "productId": pid,
                "isHiddenByAdmin": {"$ne": True},
                "$or": [
                    {"source": "VERIFIED_PURCHASE"},
                    {"source": "CSV_IMPORT", "shopeeSource.reviewId": {"$exists": True}},
                ],
            },
            {
                "_id": 1,
                "rating": 1,
                "content": 1,
                "skuCode": 1,
                "source": 1,
                "helpfulCount": 1,
                "aiSummary": 1,
                "moderation": 1,
                "revision": 1,
                "createdAt": 1,
                "updatedAt": 1,
            },
        )
        .sort("createdAt", -1)
        .limit(200)
    )

    if not docs:
        return ("SKIP_EMPTY", pid, name[:45])

    fp = _compute_fingerprint(docs)
    summary = prod.get("reviewSummary")
    existing = summary.get("aiDigest") if isinstance(summary, dict) else None
    if (
        not force
        and isinstance(existing, dict)
        and existing.get("version") == DIGEST_SCHEMA_VERSION
        and existing.get("fingerprint") == fp
        and not str(existing.get("modelUsed", "")).startswith("fallback")
    ):
        return ("SKIP_FRESH", pid, name[:45])

    trusted_docs = [d for d in docs if not _is_effectively_suspicious(d)]
    effective_docs = trusted_docs if trusted_docs else docs
    suspicious_count = len(docs) - len(trusted_docs)

    avg_rating = 0.0
    if isinstance(summary, dict) and summary.get("trustWeightedRating"):
        avg_rating = float(summary.get("trustWeightedRating") or 0)
    elif isinstance(summary, dict) and summary.get("avgRating"):
        avg_rating = float(summary.get("avgRating") or 0)
    elif effective_docs:
        avg_rating = round(sum(float(d.get("rating") or 0) for d in effective_docs) / len(effective_docs), 2)

    wilson_map = {}
    if isinstance(summary, dict):
        wilson_map = summary.get("wilsonAspectScores") or summary.get("aspectScores") or {}

    sample_items: List[ReviewDigestSampleItem] = []
    for d in effective_docs:
        ai = d.get("aiSummary") or {}
        raw_aspects = ai.get("aspects") or []
        aspects = [
            ReviewDigestAspectInput(
                aspect=str(a.get("aspect", "")),
                sentiment=str(a.get("sentiment", "NEUTRAL")),
            )
            for a in raw_aspects
            if isinstance(a, dict) and a.get("aspect")
        ]
        sample_items.append(
            ReviewDigestSampleItem(
                id=str(d.get("_id", "")),
                rating=max(1, min(5, int(round(float(d.get("rating") or 5))))),
                content=str(d.get("content") or ""),
                skuCode=str(d.get("skuCode") or ""),
                credibilityWeight=float(ai.get("credibilityWeight") or 1.0),
                isVerifiedPurchase=(d.get("source") == "VERIFIED_PURCHASE"),
                helpfulCount=int(d.get("helpfulCount") or 0),
                aspects=aspects,
            )
        )

    req = ReviewSummarizeRequest(
        productId=pid,
        productName=name,
        category=category,  # type: ignore[arg-type]
        totalReviews=len(effective_docs),
        verifiedReviewCount=int((summary or {}).get("verifiedReviewCount") or len(trusted_docs)),
        suspiciousReviewCount=int((summary or {}).get("suspiciousReviewCount") or suspicious_count),
        trustWeightedRating=max(0.0, min(5.0, avg_rating)),
        trustScorePercent=max(0, min(100, int((summary or {}).get("trustScorePercent") or 100))),
        wilsonAspectScores=wilson_map if isinstance(wilson_map, dict) else {},
        reviews=sample_items,
    )

    digest_res = summarize_product_reviews(req)
    digest_doc = digest_res.model_dump()
    digest_doc["fingerprint"] = fp

    if isinstance(summary, dict):
        products_col.update_one(
            {"_id": prod["_id"]},
            {"$set": {"reviewSummary.aiDigest": digest_doc}},
        )
    else:
        products_col.update_one(
            {"_id": prod["_id"]},
            {
                "$set": {
                    "reviewSummary": {
                        "reviewCount": len(effective_docs),
                        "avgRating": avg_rating,
                        "aspectScores": {},
                        "verifiedReviewCount": len(trusted_docs),
                        "suspiciousReviewCount": suspicious_count,
                        "rawAvgRating": avg_rating,
                        "trustWeightedRating": avg_rating,
                        "trustScorePercent": 100,
                        "wilsonAspectScores": {},
                        "skuShieldHint": None,
                        "skuShield": None,
                        "aiDigest": digest_doc,
                        "updatedAt": datetime.now(timezone.utc),
                    }
                }
            },
        )

    return (
        f"OK({digest_res.modelUsed}, rev={len(effective_docs)}, pros={len(digest_res.pros)}, cons={len(digest_res.cons)})",
        pid,
        name[:45],
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Backfill structured Gemini AI review digests.")
    parser.add_argument("--force", action="store_true", help="Regenerate even if fresh digest exists")
    parser.add_argument("--limit", type=int, default=0, help="Max products to process (0 = all)")
    parser.add_argument("--workers", type=int, default=3, help="Concurrent worker count")
    args = parser.parse_args()

    _load_env()
    mongo_uri = os.getenv("MONGODB_URI")
    if not mongo_uri:
        print("ERROR: MONGODB_URI not found in .env", file=sys.stderr)
        return 1

    _configure_public_dns()
    client = MongoClient(mongo_uri, serverSelectionTimeoutMS=15000)
    db = client.get_default_database()
    if db is None:
        db = client["dacn2_marketplace"]

    products_col = db["products"]
    reviews_col = db["reviews"]

    query: Dict[str, Any] = {"status": "ACTIVE"}
    cursor = products_col.find(query, {"_id": 1, "name": 1, "category": 1, "reviewSummary": 1})
    products = list(cursor)
    if args.limit > 0:
        products = products[: args.limit]

    print(f"[AI-Digest-Backfill] Connected to DB '{db.name}'. Scanning {len(products)} ACTIVE products...")
    t0 = time.time()
    stats = {"ok": 0, "fresh": 0, "empty": 0, "err": 0}

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        future_map = {
            pool.submit(_process_one, prod, reviews_col, products_col, args.force): prod
            for prod in products
        }
        for idx, fut in enumerate(concurrent.futures.as_completed(future_map), start=1):
            prod = future_map[fut]
            try:
                status, pid, label = fut.result()
                if status.startswith("OK"):
                    stats["ok"] += 1
                    print(f"  [{idx:03d}/{len(products):03d}] {status} | {label}")
                elif status == "SKIP_FRESH":
                    stats["fresh"] += 1
                else:
                    stats["empty"] += 1
            except Exception as exc:
                stats["err"] += 1
                print(f"  [{idx:03d}/{len(products):03d}] ERR ({exc}) | {str(prod.get('name', ''))[:45]}")

    elapsed = time.time() - t0
    print(
        f"[AI-Digest-Backfill] Done in {elapsed:.1f}s -> generated={stats['ok']}, "
        f"already_fresh={stats['fresh']}, no_reviews={stats['empty']}, errors={stats['err']}"
    )
    return 0 if stats["err"] == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
