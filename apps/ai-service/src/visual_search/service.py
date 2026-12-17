import io
import math
import os
import threading
import time
from pathlib import Path
from typing import List, Optional, Tuple

import httpx
from PIL import Image, ImageOps

from ..model_absa.service import WORKSPACE_ROOT
from .schemas import AiVisualCropEmbedResponse, VisualDetectionDto

MODEL_VERSION = "yolov8n+clip-vit-base-patch32"
CLIP_MODEL_ID = os.getenv("CLIP_MODEL_ID", "openai/clip-vit-base-patch32")
YOLO_WEIGHTS_PATH = Path(
    os.getenv(
        "YOLO_WEIGHTS_PATH",
        str(WORKSPACE_ROOT / "models" / "visual_search" / "yolov8n.pt"),
    )
)

YOLO_CONF_THRESHOLD = 0.25
MIN_BOX_AREA_RATIO = 0.04
BBOX_PADDING_RATIO = 0.04
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

# Only accept COCO-80 labels that make sense in fashion/cosmetics/skincare e-commerce.
# Reject nonsensical COCO false-positives (e.g. "toilet", "refrigerator", "surfboard")
# so they fall back cleanly to FULL_IMAGE_FALLBACK for CLIP encoding.
ALLOWED_ECOMMERCE_LABELS = {
    "person",
    "backpack",
    "handbag",
    "suitcase",
    "tie",
    "bottle",
    "cup",
    "vase",
    "toothbrush",
    "scissors",
    "book",
    "umbrella",
}


class VisualSearchService:
    """
    DAC-22 (`D-041`): Lazy-loaded 2-step Computer Vision pipeline:
    1. YOLOv8n object localization with Smart Fallback to full image when conf < 0.25
       (crucial for lipstick, eyeshadow palettes, acne patches not in COCO-80).
    2. openai/clip-vit-base-patch32 -> L2-normalized 512-dim visual embedding.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._yolo = None
        self._clip_model = None
        self._clip_processor = None
        self._torch = None
        self._loaded = False

    def _ensure_loaded(self) -> None:
        if self._loaded:
            return
        with self._lock:
            if self._loaded:
                return
            import torch
            from transformers import CLIPModel, CLIPProcessor
            from ultralytics import YOLO

            YOLO_WEIGHTS_PATH.parent.mkdir(parents=True, exist_ok=True)
            yolo_arg = (
                str(YOLO_WEIGHTS_PATH)
                if YOLO_WEIGHTS_PATH.is_file()
                else str(YOLO_WEIGHTS_PATH)
            )
            self._yolo = YOLO(yolo_arg)
            self._clip_processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID)
            self._clip_model = CLIPModel.from_pretrained(CLIP_MODEL_ID)
            self._clip_model.eval()
            self._torch = torch
            self._loaded = True

    @staticmethod
    def decode_image_bytes(raw_bytes: bytes) -> Image.Image:
        if not raw_bytes:
            raise ValueError("Dữ liệu ảnh trống.")
        if len(raw_bytes) > MAX_IMAGE_BYTES:
            raise ValueError("Dung lượng ảnh vượt quá giới hạn 5MB.")
        try:
            img = Image.open(io.BytesIO(raw_bytes))
            img = ImageOps.exif_transpose(img)
            return img.convert("RGB")
        except Exception as exc:
            raise ValueError(f"Không thể đọc tệp ảnh hợp lệ: {exc}") from exc

    @staticmethod
    def fetch_image_bytes(image_url: str) -> bytes:
        url = (image_url or "").strip()
        if not url.startswith(("http://", "https://")):
            raise ValueError("imageUrl phải bắt đầu bằng http:// hoặc https://")
        last_err: Optional[Exception] = None
        for attempt in range(3):
            try:
                with httpx.Client(timeout=20.0, follow_redirects=True) as client:
                    resp = client.get(
                        url,
                        headers={"User-Agent": "DACN2-VisualSearch/1.0"},
                    )
                    if resp.status_code != 200:
                        raise ValueError(
                            f"Không tải được ảnh từ URL (HTTP {resp.status_code})."
                        )
                    data = resp.content
                    if len(data) > MAX_IMAGE_BYTES:
                        raise ValueError("Ảnh từ URL vượt quá giới hạn 5MB.")
                    return data
            except ValueError:
                raise
            except Exception as exc:
                last_err = exc
                if attempt < 2:
                    time.sleep(0.5 * (attempt + 1))
        raise ValueError(f"Không thể kết nối tải ảnh từ URL: {last_err}")

    def _detect_and_crop(self, img: Image.Image) -> Tuple[Image.Image, VisualDetectionDto]:
        width, height = img.size
        img_area = float(max(1, width * height))

        results = self._yolo.predict(
            source=img,
            conf=YOLO_CONF_THRESHOLD,
            verbose=False,
        )

        best_candidate = None
        if results and len(results) > 0 and results[0].boxes is not None:
            boxes = results[0].boxes
            names = results[0].names or {}
            xyxy_list = boxes.xyxy.cpu().tolist()
            conf_list = boxes.conf.cpu().tolist()
            cls_list = boxes.cls.cpu().tolist()

            for xyxy, conf, cls_idx in zip(xyxy_list, conf_list, cls_list):
                if conf < YOLO_CONF_THRESHOLD:
                    continue
                x1, y1, x2, y2 = xyxy
                bw = max(0.0, x2 - x1)
                bh = max(0.0, y2 - y1)
                area_ratio = (bw * bh) / img_area
                if area_ratio < MIN_BOX_AREA_RATIO:
                    continue

                label = str(names.get(int(cls_idx), str(int(cls_idx))))
                if label not in ALLOWED_ECOMMERCE_LABELS:
                    continue
                score = float(conf) * math.sqrt(area_ratio)
                if best_candidate is None or score > best_candidate[0]:
                    best_candidate = (score, float(conf), label, x1, y1, x2, y2)

        if best_candidate is None:
            return img, VisualDetectionDto(
                cropMode="FULL_IMAGE_FALLBACK",
                detectedLabel=None,
                confidence=None,
                bbox=[0.0, 0.0, 1.0, 1.0],
            )

        _, best_conf, best_label, x1, y1, x2, y2 = best_candidate
        pad_x = (x2 - x1) * BBOX_PADDING_RATIO
        pad_y = (y2 - y1) * BBOX_PADDING_RATIO
        px1 = max(0, int(round(x1 - pad_x)))
        py1 = max(0, int(round(y1 - pad_y)))
        px2 = min(width, int(round(x2 + pad_x)))
        py2 = min(height, int(round(y2 + pad_y)))

        if px2 - px1 < 16 or py2 - py1 < 16:
            return img, VisualDetectionDto(
                cropMode="FULL_IMAGE_FALLBACK",
                detectedLabel=None,
                confidence=None,
                bbox=[0.0, 0.0, 1.0, 1.0],
            )

        cropped = img.crop((px1, py1, px2, py2))
        norm_bbox = [
            round(px1 / width, 4),
            round(py1 / height, 4),
            round(px2 / width, 4),
            round(py2 / height, 4),
        ]
        return cropped, VisualDetectionDto(
            cropMode="YOLO_BBOX",
            detectedLabel=best_label,
            confidence=round(best_conf, 4),
            bbox=norm_bbox,
        )

    def _extract_clip_512d(self, img: Image.Image) -> List[float]:
        inputs = self._clip_processor(images=img, return_tensors="pt")
        with self._torch.no_grad():
            feats = self._clip_model.get_image_features(**inputs)
            if not isinstance(feats, self._torch.Tensor):
                # transformers >= 5.x compatibility if BaseModelOutputWithPooling is returned
                feats = getattr(feats, "pooler_output", None)
                if feats is None:
                    feats = getattr(feats, "image_embeds", None)
            vec = feats[0].detach().cpu().float().tolist()

        norm = math.sqrt(sum(v * v for v in vec))
        if norm <= 1e-12:
            return [0.0] * len(vec)
        return [round(v / norm, 6) for v in vec]

    def crop_and_embed_bytes(self, raw_bytes: bytes) -> AiVisualCropEmbedResponse:
        t0 = time.perf_counter()
        img = self.decode_image_bytes(raw_bytes)
        self._ensure_loaded()
        cropped, detection = self._detect_and_crop(img)
        embedding = self._extract_clip_512d(cropped)
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        return AiVisualCropEmbedResponse(
            modelVersion=MODEL_VERSION,
            embedding=embedding,
            detection=detection,
            latencyMs=elapsed_ms,
        )

    def crop_and_embed_url(self, image_url: str) -> AiVisualCropEmbedResponse:
        raw_bytes = self.fetch_image_bytes(image_url)
        return self.crop_and_embed_bytes(raw_bytes)


visual_search_service = VisualSearchService()
