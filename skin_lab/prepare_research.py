"""Convert official tensor checkpoints to safetensors and make offline source adapters.

Run using .venv-skin/Scripts/python.exe -m skin_lab.prepare_research after downloads.
Uses torch>=2.6 weights_only=True; never unpickles arbitrary Python objects.
"""
import hashlib
import json
import zipfile
import shutil
from pathlib import Path

from skin_lab.research import ROOT


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def derive(folder, original, destination, replacements):
    manifest_path = folder / 'source.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    if digest(folder / original) != manifest['files'][original]:
        raise ValueError('Changed upstream source: ' + original)
    source = (folder / original).read_text(encoding='utf-8')
    for old, new in replacements:
        if source.count(old) != 1:
            raise ValueError('Unexpected upstream code: ' + original)
        source = source.replace(old, new)
    target = folder / destination
    target.write_text(source, encoding='utf-8')
    manifest['files'][destination] = digest(target)
    manifest.setdefault('local_adaptations', {})[destination] = 'Offline-only imports/initialization; original full checkpoint loaded strictly.'
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding='utf-8')


def main():
    import torch
    from safetensors.torch import save_file
    if tuple(map(int, torch.__version__.split('+')[0].split('.')[:2])) < (2, 6):
        raise RuntimeError('Use .venv-skin with torch>=2.6 for checkpoint conversion.')
    ffhq = ROOT / 'ffhq-wrinkle-dataset'
    with zipfile.ZipFile(ROOT / 'ffhq-checkpoints.zip') as archive:
        with archive.open('stage2_wrinkle_finetune_unet/stage2_unet.pth') as source, (ffhq / 'stage2_unet.pth').open('wb') as dest:
            shutil.copyfileobj(source, dest)
    derive(ROOT / 'acne-lds', 'model/resnet50.py', 'model/resnet50_local.py', [
        ('self.load_state_dict(model_zoo.load_url(model_urls["resnet50"]))',
         '# Offline adapter: full Acne-LDS checkpoint replaces ImageNet initialization.')])
    parsing = ROOT / 'face-parsing'
    derive(parsing, 'resnet.py', 'resnet_local.py', [
        ('state_dict = modelzoo.load_url(resnet18_url)',
         'state_dict = {}  # Offline adapter: full face-parsing checkpoint loaded by caller.')])
    derive(parsing, 'model.py', 'model_local.py', [
        ('from resnet import Resnet18', 'from _may_face_resnet import Resnet18')])
    checkpoints = [
        ('wrinkle_unet.safetensors', ffhq / 'stage2_unet.pth', 'model', '19653Ikj54SKqeoOXImgJXh-s14NmF0yk'),
        ('acne_lds_fold0.safetensors', ROOT / 'acne-lds/model_fold_0.pth', 'model_state_dict', '1cfgwxh_NbCXkMShv2ITIK4939teu1UDJ'),
        ('face_parser.safetensors', parsing / '79999_iter.pth', None, '154JgKpzCPW82qINcVieuPH3fZ2e0P812'),
    ]
    manifest = {}
    for name, path, field, drive_id in checkpoints:
        obj = torch.load(path, map_location='cpu', weights_only=True)
        state = obj[field] if field else obj
        tensors = {k.removeprefix('module.'): v.detach().cpu().contiguous() for k, v in state.items()}
        dest = ROOT / name
        save_file(tensors, str(dest), metadata={'source_drive_id': drive_id, 'original_sha256': digest(path)})
        manifest[name] = {'sha256': digest(dest), 'bytes': dest.stat().st_size,
            'original_sha256': digest(path), 'source_drive_id': drive_id, 'tensors': len(tensors)}
        print('Prepared', name, dest.stat().st_size, flush=True)
    (ROOT / 'checkpoints.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
