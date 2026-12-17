"""Manual inference smoke; no accuracy evaluation. Supply a local image path."""
import argparse
import json
from pathlib import Path
from skin_lab.core import registry, decode_image, face_crop, classify

parser = argparse.ArgumentParser()
parser.add_argument("image", type=Path)
parser.add_argument("--already-cropped", action="store_true")
args = parser.parse_args()
crop, box, warnings = face_crop(decode_image(args.image.read_bytes()), args.already_cropped)
print(json.dumps({"crop": box, "warnings": warnings}), flush=True)
for key in registry():
    print(json.dumps({"key": key, **classify(key, crop)}), flush=True)
