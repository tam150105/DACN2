"""
DAC-24 Reproducible Visual Search Benchmark (`D-041` / `D-042`):
Evaluates 2-step YOLOv8n + Smart Fallback -> CLIP 512d retrieval accuracy using UNSEEN
secondary product photos (`images[1]`) queried against indexed primary photos (`images[0]`)
across all 3 industries (`FASHION`, `LIPSTICK`, `SKINCARE`) on MongoDB Atlas.

Outputs thesis-ready report to `docs/benchmarks/VISUAL_SEARCH_BENCHMARK_SPRINT3.md`.
"""

import datetime
import os
import statistics
import sys
from pathlib import Path
from typing import Dict, List

import dns.resolver
from dotenv import load_dotenv
from pymongo import MongoClient

from ..model_absa.service import WORKSPACE_ROOT
from .service import MODEL_VERSION, visual_search_service


def configure_public_dns() -> None:
    resolver = dns.resolver.Resolver(configure=False)
    resolver.nameservers = ["8.8.8.8", "1.1.1.1"]
    dns.resolver.default_resolver = resolver


def compute_rank(query_vec: List[float], target_id: str, candidates: list) -> int:
    scored = []
    for c in candidates:
        sim = sum(a * b for a, b in zip(query_vec, c["visualEmbedding"]))
        scored.append((sim, c["_id"]))
    scored.sort(key=lambda x: x[0], reverse=True)
    for idx, (_, cid) in enumerate(scored, start=1):
        if cid == target_id:
            return idx
    return len(candidates) + 1


def summarize_ranks(ranks: List[int]) -> Dict[str, float]:
    n = max(1, len(ranks))
    return {
        "count": len(ranks),
        "top1": round(sum(1 for r in ranks if r <= 1) / n * 100, 1),
        "top3": round(sum(1 for r in ranks if r <= 3) / n * 100, 1),
        "top5": round(sum(1 for r in ranks if r <= 5) / n * 100, 1),
        "mrr": round(sum(1.0 / r for r in ranks) / n, 4),
    }


def main() -> int:
    load_dotenv(WORKSPACE_ROOT / ".env")
    mongo_uri = os.getenv("MONGODB_URI")
    if not mongo_uri:
        print("ERROR: MONGODB_URI missing", file=sys.stderr)
        return 1

    configure_public_dns()
    client = MongoClient(mongo_uri, serverSelectionTimeoutMS=15000)
    db = client.get_default_database()
    if db is None:
        db = client["dacn2_marketplace"]

    prods = list(
        db["products"].find(
            {"status": "ACTIVE", "visualEmbedding": {"$exists": True}},
            {"_id": 1, "name": 1, "category": 1, "shopName": 1, "images": 1, "visualEmbedding": 1},
        )
    )
    query_prods = [p for p in prods if len(p.get("images") or []) >= 2]
    print(f"[DAC-24] Indexed gallery: {len(prods)} products | Unseen query set (images[1]): {len(query_prods)} photos.")

    # Warm up models once so latency stats reflect steady-state serving
    if query_prods:
        visual_search_service.crop_and_embed_url(query_prods[0]["images"][0])

    global_ranks: List[int] = []
    filtered_ranks: List[int] = []
    by_cat_global: Dict[str, List[int]] = {"FASHION": [], "LIPSTICK": [], "SKINCARE": []}
    by_cat_filtered: Dict[str, List[int]] = {"FASHION": [], "LIPSTICK": [], "SKINCARE": []}
    latencies: List[float] = []
    yolo_count = 0
    fallback_count = 0
    per_item_rows = []

    for p in query_prods:
        cat = p["category"]
        q_url = p["images"][1]
        res = visual_search_service.crop_and_embed_url(q_url)
        q_vec = res.embedding
        latencies.append(res.latencyMs)
        if res.detection.cropMode == "YOLO_BBOX":
            yolo_count += 1
        else:
            fallback_count += 1

        rank_all = compute_rank(q_vec, p["_id"], prods)
        same_cat = [c for c in prods if c["category"] == cat]
        rank_cat = compute_rank(q_vec, p["_id"], same_cat)

        global_ranks.append(rank_all)
        filtered_ranks.append(rank_cat)
        by_cat_global.setdefault(cat, []).append(rank_all)
        by_cat_filtered.setdefault(cat, []).append(rank_cat)
        per_item_rows.append(
            {
                "category": cat,
                "name": p["name"],
                "cropMode": res.detection.cropMode,
                "label": res.detection.detectedLabel or "—",
                "rankAll": rank_all,
                "rankCat": rank_cat,
                "latencyMs": res.latencyMs,
            }
        )

    all_metrics = summarize_ranks(global_ranks)
    cat_metrics = summarize_ranks(filtered_ranks)
    lat_sorted = sorted(latencies)
    p50_ms = round(statistics.median(lat_sorted), 1) if lat_sorted else 0.0
    mean_ms = round(statistics.mean(lat_sorted), 1) if lat_sorted else 0.0
    p95_idx = min(len(lat_sorted) - 1, int(round(0.95 * (len(lat_sorted) - 1)))) if lat_sorted else 0
    p95_ms = round(lat_sorted[p95_idx], 1) if lat_sorted else 0.0

    today = datetime.date.today().isoformat()
    lines = [
        f"# Benchmark Thực Nghiệm Visual Search 2 Bước — Sprint 3 (`DAC-24`)",
        "",
        f"- **Ngày đo:** `{today}`",
        f"- **Pipeline (`D-041`):** `YOLOv8n` (`conf >= 0.25`, lọc nhãn TMĐT hợp lệ + Smart Fallback) → `openai/clip-vit-base-patch32` (`512d` L2-normalized) → `MongoDB Atlas $vectorSearch` (`cosine`).",
        f"- **Model Version:** `{MODEL_VERSION}`",
        f"- **Tập chỉ mục (Gallery):** `{len(prods)}` sản phẩm `ACTIVE` (ảnh chính `images[0]` lưu trên Cloudflare R2 `cuoiki`).",
        f"- **Tập truy vấn kiểm thử (Unseen Query):** `{len(query_prods)}` ảnh góc chụp phụ (`images[1]`, hoàn toàn chưa xuất hiện trong gallery) phủ đủ 3 ngành `FASHION`, `LIPSTICK`, `SKINCARE`.",
        "",
        "---",
        "",
        "## 1. Tổng Hợp Độ Chính Xác Truy Xuất (`Top-K Recall` & `MRR`)",
        "",
        "| Chế độ truy vấn | Số ảnh test | Top-1 Recall | Top-3 Recall | Top-5 Recall | MRR |",
        "| :--- | :---: | :---: | :---: | :---: | :---: |",
        f"| **Toàn sàn (Không lọc ngành)** | {all_metrics['count']} | **{all_metrics['top1']}%** | **{all_metrics['top3']}%** | **{all_metrics['top5']}%** | `{all_metrics['mrr']}` |",
        f"| **Hybrid Pre-filter theo Ngành (`D-042`)** | {cat_metrics['count']} | **{cat_metrics['top1']}%** | **{cat_metrics['top3']}%** | **{cat_metrics['top5']}%** | `{cat_metrics['mrr']}` |",
        "",
        "---",
        "",
        "## 2. Phân Tích Theo Từng Ngành Hàng",
        "",
        "| Ngành hàng | Số ảnh test | Global Top-1 | Global Top-5 | Hybrid (Lọc ngành) Top-1 | Hybrid (Lọc ngành) Top-5 |",
        "| :--- | :---: | :---: | :---: | :---: | :---: |",
    ]

    for cat in ("FASHION", "LIPSTICK", "SKINCARE"):
        mg = summarize_ranks(by_cat_global.get(cat, []))
        mf = summarize_ranks(by_cat_filtered.get(cat, []))
        lines.append(
            f"| `{cat}` | {mg['count']} | {mg['top1']}% | {mg['top5']}% | **{mf['top1']}%** | **{mf['top5']}%** |"
        )

    lines.extend(
        [
            "",
            "---",
            "",
            "## 3. Tỷ Lệ Phân Bổ `YOLOv8n` vs `Smart Fallback` & Độ Trễ Suy Luận (CPU)",
            "",
            "| Chỉ số vận hành | Giá trị thực đo |",
            "| :--- | :--- |",
            f"| Số ảnh dùng `YOLO_BBOX` (khoanh vùng vật thể) | `{yolo_count}/{len(query_prods)}` (`{round(yolo_count/max(1,len(query_prods))*100, 1)}%`) |",
            f"| Số ảnh dùng `FULL_IMAGE_FALLBACK` (mỹ phẩm/son/tuýp) | `{fallback_count}/{len(query_prods)}` (`{round(fallback_count/max(1,len(query_prods))*100, 1)}%`) |",
            f"| Độ trễ trung bình (`Mean Latency`) | **`{mean_ms} ms / ảnh`** |",
            f"| Độ trễ trung vị (`P50 Latency`) | **`{p50_ms} ms / ảnh`** |",
            f"| Độ trễ phân vị 95 (`P95 Latency`) | **`{p95_ms} ms / ảnh`** |",
            "",
            "---",
            "",
            "## 4. Chi Tiết Từng Ảnh Truy Vấn Kiểm Thử",
            "",
            "| # | Ngành | Sản phẩm mục tiêu | Chế độ Crop | Nhãn YOLO | Rank Toàn Sàn | Rank Lọc Ngành | Độ trễ (ms) |",
            "| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |",
        ]
    )

    for idx, row in enumerate(per_item_rows, start=1):
        lines.append(
            f"| {idx} | `{row['category']}` | {row['name'][:46]} | `{row['cropMode']}` | `{row['label']}` | #{row['rankAll']} | **#{row['rankCat']}** | {row['latencyMs']:.1f} |"
        )

    out_path = WORKSPACE_ROOT / "docs" / "benchmarks" / "VISUAL_SEARCH_BENCHMARK_SPRINT3.md"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(
        f"[DAC-24] Benchmark saved to {out_path}\n"
        f"  Global: Top-1={all_metrics['top1']}%, Top-3={all_metrics['top3']}%, Top-5={all_metrics['top5']}%, MRR={all_metrics['mrr']}\n"
        f"  Hybrid: Top-1={cat_metrics['top1']}%, Top-3={cat_metrics['top3']}%, Top-5={cat_metrics['top5']}%, MRR={cat_metrics['mrr']}\n"
        f"  Latency (CPU): mean={mean_ms}ms, p50={p50_ms}ms, p95={p95_ms}ms | YOLO={yolo_count}, Fallback={fallback_count}"
    )
    client.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
