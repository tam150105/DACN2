"""
DAC-22 Backfill Script: Compute 512-dim L2-normalized CLIP visual embeddings (with YOLOv8n
2-step crop + Smart Fallback) for all ACTIVE products on MongoDB Atlas from their primary
Cloudflare R2 image (`images[0]`).

Usage (from repo root):
  .venv-skin/Scripts/python.exe -m apps.ai_service_backfill   (or run from apps/ai-service):
  cd apps/ai-service && ../../.venv-skin/Scripts/python.exe -m src.visual_search.backfill_atlas_embeddings
"""

import datetime
import math
import os
import sys
from pathlib import Path

import dns.resolver
from dotenv import load_dotenv
from pymongo import MongoClient

from ..model_absa.service import WORKSPACE_ROOT
from .service import MODEL_VERSION, visual_search_service


def configure_public_dns() -> None:
    """Ensure SRV DNS resolution for MongoDB Atlas works reliably on Windows."""
    resolver = dns.resolver.Resolver(configure=False)
    resolver.nameservers = ["8.8.8.8", "1.1.1.1"]
    dns.resolver.default_resolver = resolver


def main() -> int:
    load_dotenv(WORKSPACE_ROOT / ".env")
    mongo_uri = os.getenv("MONGODB_URI")
    if not mongo_uri:
        print("ERROR: MONGODB_URI missing in .env", file=sys.stderr)
        return 1

    configure_public_dns()
    client = MongoClient(mongo_uri, serverSelectionTimeoutMS=15000)
    db = client.get_default_database()
    if db is None:
        db = client["dacn2_marketplace"]
    products_col = db["products"]

    active_products = list(
        products_col.find(
            {"status": "ACTIVE"},
            {"_id": 1, "name": 1, "category": 1, "images": 1},
        )
    )
    print(f"[DAC-22] Found {len(active_products)} ACTIVE products on MongoDB Atlas ({db.name}).")

    ok_cnt = 0
    yolo_cnt = 0
    fallback_cnt = 0
    fail_cnt = 0
    now = datetime.datetime.now(datetime.timezone.utc)

    for prod in active_products:
        pid = prod["_id"]
        name = (prod.get("name") or "")[:40]
        cat = prod.get("category") or "UNKNOWN"
        imgs = [u for u in (prod.get("images") or []) if isinstance(u, str) and u.strip()]
        if not imgs:
            print(f"  SKIP [{cat:8s}] {name:40s} | no images")
            fail_cnt += 1
            continue

        try:
            res = visual_search_service.crop_and_embed_url(imgs[0])
            norm = math.sqrt(sum(v * v for v in res.embedding))
            assert len(res.embedding) == 512, f"Expected 512d, got {len(res.embedding)}"
            assert abs(norm - 1.0) < 0.02, f"Expected L2 norm ~1.0, got {norm}"

            products_col.update_one(
                {"_id": pid},
                {
                    "$set": {
                        "visualEmbedding": res.embedding,
                        "visualEmbeddingModel": MODEL_VERSION,
                        "visualEmbeddingUpdatedAt": now,
                    }
                },
            )
            ok_cnt += 1
            if res.detection.cropMode == "YOLO_BBOX":
                yolo_cnt += 1
            else:
                fallback_cnt += 1
            print(
                f"  OK   [{cat:8s}] {name:40s} | mode={res.detection.cropMode:19s} "
                f"| lbl={str(res.detection.detectedLabel):10s} | norm={norm:.4f} | {res.latencyMs:.0f}ms"
            )
        except Exception as exc:
            fail_cnt += 1
            print(f"  FAIL [{cat:8s}] {name:40s} | {exc}")

    print(
        f"\n[DAC-22] Backfill complete: {ok_cnt}/{len(active_products)} embedded "
        f"(YOLO_BBOX={yolo_cnt}, FULL_IMAGE_FALLBACK={fallback_cnt}, failed={fail_cnt})."
    )
    client.close()
    return 0 if fail_cnt == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
