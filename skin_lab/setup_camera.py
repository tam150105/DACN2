"""Copy pinned MediaPipe runtime and download its model into E: workspace assets."""
import hashlib
import json
import shutil
from pathlib import Path
import requests

root = Path(__file__).resolve().parents[1]
package = root / "frontend/node_modules/@mediapipe/tasks-vision"
assets = root / "skin_lab/camera_component/assets"
assets.mkdir(parents=True, exist_ok=True)
if not package.is_dir():
    raise SystemExit("Run pnpm add @mediapipe/tasks-vision@0.10.32 in frontend first.")
shutil.copy2(package/"vision_bundle.mjs", assets/"vision_bundle.mjs")
shutil.copytree(package/"wasm", assets/"wasm", dirs_exist_ok=True)
url = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
target = assets/"face_landmarker.task"
if not target.is_file():
    response = requests.get(url, timeout=60)
    response.raise_for_status()
    target.write_bytes(response.content)
manifest = {"package": "@mediapipe/tasks-vision", "version": "0.10.32", "source": url,
    "sha256": hashlib.sha256(target.read_bytes()).hexdigest(), "bytes": target.stat().st_size}
(assets/"manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
print(json.dumps(manifest))
