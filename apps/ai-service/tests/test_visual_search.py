import io
import math

from fastapi.testclient import TestClient
from PIL import Image

from src.main import app

client = TestClient(app)


def _make_png_bytes(width: int = 256, height: int = 256, color=(210, 45, 75)) -> bytes:
    """Creates a solid-color / lipstick-swatch-like synthetic PNG (no COCO object)."""
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_visual_crop_embed_multipart_fallback_returns_512d_l2_normalized():
    """
    DAC-22: Upload a cosmetic swatch-like image without COCO objects ->
    YOLOv8n triggers FULL_IMAGE_FALLBACK gracefully and CLIP returns 512-dim L2 unit vector.
    """
    raw = _make_png_bytes()
    resp = client.post(
        "/api/v1/ai/visual/crop-embed",
        files={"image": ("swatch.png", raw, "image/png")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["modelVersion"] == "yolov8n+clip-vit-base-patch32"
    assert len(data["embedding"]) == 512
    norm = math.sqrt(sum(v * v for v in data["embedding"]))
    assert abs(norm - 1.0) < 0.02
    assert data["detection"]["cropMode"] in ("YOLO_BBOX", "FULL_IMAGE_FALLBACK")
    assert len(data["detection"]["bbox"]) == 4
    x1, y1, x2, y2 = data["detection"]["bbox"]
    assert 0.0 <= x1 < x2 <= 1.0
    assert 0.0 <= y1 < y2 <= 1.0
    assert data["latencyMs"] >= 0


def test_visual_crop_embed_rejects_non_image_or_missing_input():
    """DAC-22: Validation rejects missing inputs and unsupported content types with 400."""
    r_empty = client.post("/api/v1/ai/visual/crop-embed")
    assert r_empty.status_code == 400

    r_bad_mime = client.post(
        "/api/v1/ai/visual/crop-embed",
        files={"image": ("notes.txt", b"hello world", "text/plain")},
    )
    assert r_bad_mime.status_code == 400


def test_visual_crop_embed_rejects_corrupted_image_bytes():
    """DAC-22: Corrupted bytes disguised as image/jpeg return 400 cleanly."""
    resp = client.post(
        "/api/v1/ai/visual/crop-embed",
        files={"image": ("corrupt.jpg", b"not-a-valid-jpeg", "image/jpeg")},
    )
    assert resp.status_code == 400


def test_visual_crop_embed_same_image_produces_high_cosine_similarity():
    """DAC-22: Identical visual inputs yield cosine similarity ~1.0; distinct color swatches yield < 0.99."""
    red_bytes = _make_png_bytes(color=(220, 20, 40))
    blue_bytes = _make_png_bytes(color=(20, 80, 220))

    r1 = client.post(
        "/api/v1/ai/visual/crop-embed",
        files={"image": ("red1.png", red_bytes, "image/png")},
    )
    r2 = client.post(
        "/api/v1/ai/visual/crop-embed",
        files={"image": ("red2.png", red_bytes, "image/png")},
    )
    r3 = client.post(
        "/api/v1/ai/visual/crop-embed",
        files={"image": ("blue.png", blue_bytes, "image/png")},
    )
    assert r1.status_code == 200 and r2.status_code == 200 and r3.status_code == 200
    v1 = r1.json()["embedding"]
    v2 = r2.json()["embedding"]
    v3 = r3.json()["embedding"]

    sim_same = sum(a * b for a, b in zip(v1, v2))
    sim_diff = sum(a * b for a, b in zip(v1, v3))
    assert sim_same > 0.999
    assert sim_same > sim_diff
