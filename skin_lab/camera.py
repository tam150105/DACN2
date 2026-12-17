"""Custom camera bridge: no third-party image uploads."""
import base64
import io
from pathlib import Path
import streamlit.components.v1 as components
from skin_lab.core import MAX_BYTES, validate_landmarks

_capture = components.declare_component("may_face_capture_v3", path=str(Path(__file__).with_name("camera_component")))


def camera_capture(key):
    value = _capture(key=key, default=None)
    if value is None:
        return None
    if not isinstance(value, dict) or not isinstance(value.get("image"), str):
        raise ValueError("Dữ liệu camera không hợp lệ.")
    encoded = value["image"]
    prefix = "data:image/jpeg;base64,"
    if not encoded.startswith(prefix) or len(encoded) > MAX_BYTES * 1.4:
        raise ValueError("Ảnh camera không hợp lệ hoặc vượt 10 MB.")
    try:
        raw = base64.b64decode(encoded[len(prefix):], validate=True)
    except ValueError as exc:
        raise ValueError("Không đọc được ảnh camera.") from exc
    if len(raw) > MAX_BYTES:
        raise ValueError("Ảnh camera vượt 10 MB.")
    result = io.BytesIO(raw)
    landmarks = value.get('landmarks')
    result.face_landmarks = validate_landmarks(landmarks).tolist() if landmarks is not None else None
    return result
