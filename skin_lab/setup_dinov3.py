"""Download the pinned author source/checkpoint to E: and convert with safe loading.

Run with .venv-skin/Scripts/python.exe -m skin_lab.setup_dinov3.
No training, credentials, or Hugging Face gated backbone download required.
"""
import json
import os
import re
from html import unescape
from pathlib import Path

from skin_lab.dinov3 import FOLDER, REVISION, sha256

CHECKPOINT_ID = '1yHBL3_NYmljT1z_3LvoHCGlNS2-S-NzR'
CHECKPOINT_SHA = 'f8fc342a346f569ad17b3591d6ebcb9ab39e41fa7348f76a8db131b313395edb'
SOURCE = 'src/MultiTaskModule.py'


def download_checkpoint(target):
    import requests
    session = requests.Session()
    response = session.get('https://drive.google.com/uc', params={'id': CHECKPOINT_ID}, stream=True, timeout=60)
    response.raise_for_status()
    if 'text/html' in response.headers.get('Content-Type', ''):
        form = re.search(r'<form[^>]+id="download-form"[^>]+action="([^"]+)"[^>]*>(.*?)</form>', response.text, re.S)
        if not form:
            raise RuntimeError('Google Drive không cung cấp form tải công khai.')
        action = unescape(form.group(1))
        if action != 'https://drive.usercontent.google.com/download':
            raise RuntimeError('Đường tải Google Drive ngoài dự kiến.')
        params = {unescape(k): unescape(v) for k, v in
                  re.findall(r'name="([^"]+)"\s+value="([^"]*)"', form.group(2))}
        response.close()
        response = session.get(action, params=params, stream=True, timeout=(30, 120))
        response.raise_for_status()
    if 'text/html' in response.headers.get('Content-Type', ''):
        raise RuntimeError('Drive trả HTML thay vì checkpoint.')
    partial = target.with_suffix('.part')
    with response, partial.open('wb') as stream:
        for chunk in response.iter_content(8 * 1024 * 1024):
            stream.write(chunk)
    if sha256(partial) != CHECKPOINT_SHA:
        raise RuntimeError('Checkpoint đã đổi so với bản đã kiểm tra; không tự nạp.')
    os.replace(partial, target)


def main():
    import requests
    import torch
    from safetensors.torch import save_file

    FOLDER.mkdir(parents=True, exist_ok=True)
    source_path = FOLDER / SOURCE
    source_path.parent.mkdir(parents=True, exist_ok=True)
    if not source_path.exists():
        response = requests.get(f'https://raw.githubusercontent.com/Merligus/acne-detection/{REVISION}/{SOURCE}', timeout=60)
        response.raise_for_status()
        source_path.write_bytes(response.content)
    source_sha = sha256(source_path)
    # Hash of the reviewed module at the pinned revision; never import other repo files.
    expected = '991bde4f3d76f4777c9cae0579212efc8737a76f5a57c9ea8530d83729620fb8'
    if source_sha != expected:
        raise RuntimeError('Source DINOv3 đã thay đổi; không tự import.')
    (FOLDER / 'source.json').write_text(json.dumps({'repo': 'Merligus/acne-detection',
        'revision': REVISION, 'files': {SOURCE: expected}}, indent=2), encoding='utf-8')
    checkpoint = FOLDER / 'multitask.pt'
    if not checkpoint.exists():
        download_checkpoint(checkpoint)
    if sha256(checkpoint) != CHECKPOINT_SHA:
        raise RuntimeError('Checkpoint không khớp bản đã kiểm tra.')
    payload = torch.load(checkpoint, map_location='cpu', weights_only=True)
    save_file({k: v.contiguous() for k, v in payload['model_state_dict'].items()},
              str(FOLDER / 'model.safetensors'))
    (FOLDER / 'config.json').write_text(json.dumps({'config': payload['config'],
        'epoch': payload.get('epoch'), 'step': payload.get('step'),
        'original_sha256': CHECKPOINT_SHA}, indent=2), encoding='utf-8')
    manifest = {'repo': 'Merligus/acne-detection', 'revision': REVISION,
        'checkpoint_url': f'https://drive.google.com/file/d/{CHECKPOINT_ID}/view',
        'original_sha256': CHECKPOINT_SHA, 'checkpoint_run': 'Unconfirmed',
        'files': {name: sha256(FOLDER / name) for name in ['model.safetensors', 'config.json']}}
    (FOLDER / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    print('DINOv3 ready:', FOLDER)


if __name__ == '__main__':
    main()
