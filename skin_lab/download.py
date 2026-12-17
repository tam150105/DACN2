"""Download only public model configs and safetensors, never execute model code."""
import argparse
import json
import os
from pathlib import Path

# Set before importing huggingface_hub: keep Xet/Hub caches on E as requested.
_cache = Path(__file__).resolve().parents[1] / "models" / "skin_lab" / ".cache"
os.environ["HF_HOME"] = str(_cache)
os.environ["HF_HUB_CACHE"] = str(_cache / "hub")
os.environ["HF_XET_CACHE"] = str(_cache / "xet")
from huggingface_hub import HfApi, snapshot_download
from skin_lab.core import MODEL_ROOT, REGISTRY_PATH, registry


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", nargs="+", choices=list(registry()), default=list(registry()))
    args = parser.parse_args()
    models = registry()
    for key in args.models:
        info = models[key]
        revision = info["revision"] or HfApi(token=False).model_info(info["repo"]).sha
        print(f"Downloading {key}: {info['repo']} @ {revision}", flush=True)
        snapshot_download(repo_id=info["repo"], revision=revision, token=False,
            local_dir=MODEL_ROOT / key, cache_dir=_cache / "hub",
            allow_patterns=["config.json", "preprocessor_config.json", "model.safetensors", "README.md", "LICENSE", "LICENSE.*"])
        info["revision"] = revision
        REGISTRY_PATH.write_text(json.dumps(models, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Ready: {key}", flush=True)


if __name__ == "__main__":
    main()
