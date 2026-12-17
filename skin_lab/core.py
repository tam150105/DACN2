from __future__ import annotations

import io
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

ROOT = Path(__file__).resolve().parents[1]
REGISTRY_PATH = Path(__file__).with_name("models.json")
MODEL_ROOT = ROOT / "models" / "skin_lab"
MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 24_000_000


def registry():
    return json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))


def decode_image(raw: bytes) -> Image.Image:
    if not raw or len(raw) > MAX_BYTES:
        raise ValueError("Ảnh phải có dung lượng tối đa 10 MB.")
    try:
        with Image.open(io.BytesIO(raw)) as image:
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                raise ValueError("Chỉ nhận ảnh JPEG, PNG hoặc WebP.")
            if image.width * image.height > MAX_PIXELS:
                raise ValueError("Ảnh tối đa 24 megapixel; hãy giảm kích thước rồi thử lại.")
            image = ImageOps.exif_transpose(image).convert("RGB")
            image.thumbnail((1600, 1600))
            return image.copy()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Không đọc được ảnh. Hãy chọn ảnh khác.") from exc


def validate_landmarks(landmarks):
    points = np.asarray(landmarks, dtype=np.float64)
    if points.shape not in {(468, 2), (478, 2)} or not np.isfinite(points).all():
        raise ValueError('Điểm khuôn mặt không hợp lệ; hãy chụp lại.')
    if (points < 0).any() or (points > 1).any():
        raise ValueError('Khuôn mặt bị ra ngoài ảnh; hãy chụp lại.')
    return points


def landmark_box(image, landmarks):
    points = validate_landmarks(landmarks)[:468]
    left, top = points.min(axis=0) * image.size
    right, bottom = points.max(axis=0) * image.size
    width, height = right - left, bottom - top
    if width < 80 or height < 100 or not .45 < width / height < 1.5:
        raise ValueError('Khung mặt chưa hợp lệ; hãy nhìn thẳng và chụp lại.')
    # Small margin retains the forehead/chin; no oval mask or pixel stretching.
    return (max(0, int(np.floor(left - width * .035))),
            max(0, int(np.floor(top - height * .045))),
            min(image.width, int(np.ceil(right + width * .035))),
            min(image.height, int(np.ceil(bottom + height * .025))))


def face_regions(image, landmarks, crop_box):
    """Display-only regions anchored to actual landmarks, in crop coordinates."""
    if landmarks is None:
        return {}
    points = validate_landmarks(landmarks) * image.size
    groups = {'Trán': [10, 67, 297, 70, 300, 105, 334],
              'Quanh mắt bên trái ảnh': [33, 133, 159, 145, 70, 105],
              'Quanh mắt bên phải ảnh': [362, 263, 386, 374, 300, 334]}
    result = {}
    x, y, right, bottom = crop_box
    for name, indices in groups.items():
        region = points[indices]
        left, top = region.min(axis=0)
        r, b = region.max(axis=0)
        pad_x, pad_y = max(8, (r-left)*.18), max(8, (b-top)*.30)
        box = (max(0, int(left-pad_x)-x), max(0, int(top-pad_y)-y),
               min(right-x, int(np.ceil(r+pad_x))-x), min(bottom-y, int(np.ceil(b+pad_y))-y))
        if box[2]-box[0] >= 24 and box[3]-box[1] >= 24:
            result[name] = box
    return result


def face_crop(image: Image.Image, already_cropped=False, landmarks=None):
    rgb = np.asarray(image)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    if already_cropped:
        box = (0, 0, image.width, image.height)
    elif landmarks is not None:
        box = landmark_box(image, landmarks)
    else:
        detector = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        faces = detector.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(90, 90))
        if len(faces) != 1:
            raise ValueError("Cần đúng một khuôn mặt chính diện. Hãy dùng ảnh rõ hơn hoặc tự cắt khuôn mặt rồi chọn tùy chọn ảnh đã cắt.")
        x, y, w, h = map(int, faces[0])
        pad = int(min(w, h) * 0.08)
        box = (max(0, x-pad), max(0, y-pad), min(image.width, x+w+pad), min(image.height, y+h+pad))
    crop = image.crop(box)
    if min(crop.size) < 160:
        raise ValueError("Vùng mặt quá nhỏ. Hãy dùng ảnh có khuôn mặt ít nhất 160 × 160 pixel.")
    gray_crop = cv2.cvtColor(np.asarray(crop), cv2.COLOR_RGB2GRAY)
    warnings = []
    if gray_crop.mean() < 55 or gray_crop.mean() > 220:
        warnings.append("Ảnh tối hoặc sáng mạnh; dự đoán có thể thay đổi theo ánh sáng.")
    if cv2.Laplacian(gray_crop, cv2.CV_64F).var() < 35:
        warnings.append("Ảnh có thể bị mờ; nên chụp lại trước khi so sánh model.")
    return crop, box, warnings


def load_classifier(key):
    import torch
    from transformers import AutoImageProcessor, AutoModelForImageClassification

    info = registry()[key]
    folder = MODEL_ROOT / key
    if not info.get("revision") or not (folder / "model.safetensors").is_file():
        raise ValueError(f"Chưa tải checkpoint {info['name']}. Chạy python -m skin_lab.download trước.")
    # No remote Python, pickle checkpoints, network inference or implicit downloads.
    processor = AutoImageProcessor.from_pretrained(folder, local_files_only=True, trust_remote_code=False, use_fast=False)
    model = AutoModelForImageClassification.from_pretrained(folder, local_files_only=True,
        trust_remote_code=False, use_safetensors=True).eval().to("cpu")
    return processor, model


def classify(key, crop, loaded=None):
    import torch

    processor, model = loaded or load_classifier(key)
    inputs = processor(images=crop, return_tensors="pt")
    with torch.inference_mode():
        probabilities = torch.softmax(model(**inputs).logits[0], dim=-1).cpu().tolist()
    predictions = sorted([{"label": str(model.config.id2label[i]), "probability": round(float(p), 6)}
                          for i, p in enumerate(probabilities)], key=lambda row: row["probability"], reverse=True)
    info = registry()[key]
    return {"model": info["repo"], "revision": info["revision"], "license": info["license"],
            "predictions": predictions, "limitation": info["limitation"], "calibrated": False}
