"""Fetch pinned upstream source and list/download official research checkpoints on E.

Run with .venv-skin/Scripts/python.exe -m skin_lab.setup_research.
Downloaded code is reviewed before it is imported by the adapters.
"""
import json
import hashlib
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[1] / 'models' / 'skin_lab' / 'research'
SOURCES = {
    'ffhq-wrinkle-dataset': ('labhai/ffhq-wrinkle-dataset', 'aa3c66c819c91034c72b5272caece92de545257f',
        ['unet/__init__.py', 'unet/unet_model.py', 'unet/unet_parts.py', 'License.txt', 'inference.py']),
    'acne-lds': ('openface-io/acne-lds', 'd913788c3cad7b43260a633073f10b6e764ef73c',
        ['model/resnet50.py', 'transforms/acne_transforms.py', 'predict.py', 'predict_on_img.py', 'LICENSE']),
    'face-parsing': ('zllrunning/face-parsing.PyTorch', 'd2e684cf1588b46145635e8fe7bcc29544e5537e',
        ['model.py', 'resnet.py', 'LICENSE', 'test.py']),
}


def main():
    for name, (repo, revision, paths) in SOURCES.items():
        folder = ROOT / name
        folder.mkdir(parents=True, exist_ok=True)
        manifest = {'repo': repo, 'revision': revision, 'files': {}}
        for path in paths:
            response = requests.get(f'https://raw.githubusercontent.com/{repo}/{revision}/{path}', timeout=40)
            if response.status_code == 404 and path.endswith('__init__.py'):
                continue
            response.raise_for_status()
            dest = folder / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(response.content)
            manifest['files'][path] = hashlib.sha256(response.content).hexdigest()
        (folder / 'source.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
        print('Source ready:', name, revision, flush=True)
    import gdown
    for name, drive_id in [
        ('ffhq-checkpoints.zip', '19653Ikj54SKqeoOXImgJXh-s14NmF0yk'),
        ('acne-lds/model_fold_0.pth', '1cfgwxh_NbCXkMShv2ITIK4939teu1UDJ'),
        ('face-parsing/79999_iter.pth', '154JgKpzCPW82qINcVieuPH3fZ2e0P812'),
    ]:
        dest = ROOT / name
        if not dest.exists():
            temporary = dest.with_suffix(dest.suffix + '.part')
            result = gdown.download(id=drive_id, output=str(temporary), quiet=False, use_cookies=False)
            if result is None:
                raise RuntimeError('Download failed: ' + name)
            temporary.replace(dest)
        print('Checkpoint ready:', name, flush=True)
    from skin_lab.prepare_research import main as prepare
    prepare()


if __name__ == '__main__':
    main()
