"""Local adapters for the authors' FFHQ-Wrinkle U-Net and Acne-LDS weights.

No training, implicit ImageNet download, or remote inference in this module.
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import sys
import types
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from skin_lab.core import MODEL_ROOT

ROOT = MODEL_ROOT / 'research'
RESEARCH = {
    'acne_dinov3': {
        'name': 'Mụn đa tác vụ · DINOv3 + TTA',
        'repo': 'Merligus/acne-detection',
        'url': 'https://github.com/Merligus/acne-detection',
        'revision': '0d7cc9d1316f6364105860ae519e2de00f7a81b6',
        'license': 'Research demo; upstream repository has no explicit LICENSE',
        'limitation': 'Ba mức nhẹ/vừa/nặng và số nốt ước lượng từ mật độ, không phải mask từng nốt. Lớp nhẹ gồm cả 0–5 nốt; không có lớp da sạch riêng. Checkpoint tác giả chia sẻ chưa xác nhận thuộc run nào; chưa đánh giá trên selfie Mây.',
    },
    'wrinkle_unet': {
        'name': 'Nếp nhăn · U-Net FFHQ',
        'repo': 'labhai/ffhq-wrinkle-dataset',
        'url': 'https://github.com/labhai/ffhq-wrinkle-dataset',
        'revision': 'aa3c66c819c91034c72b5272caece92de545257f',
        'license': 'Research / non-commercial; FFHQ-Wrinkle CC BY-NC-SA 4.0; upstream U-Net GPLv3',
        'limitation': 'Mask là vùng nếp nhăn dự đoán, không đo độ sâu hoặc tuổi da. Có thể nhầm tóc, bóng và texture. Chưa đánh giá trên selfie Mây.',
    },
    'acne_lds': {
        'name': 'Mức độ mụn · Acne-LDS',
        'repo': 'openface-io/acne-lds',
        'url': 'https://github.com/openface-io/acne-lds',
        'revision': 'd913788c3cad7b43260a633073f10b6e764ef73c',
        'license': 'MIT source; ACNE04 academic-use restrictions; research demo',
        'limitation': 'Checkpoint fold 0, không phải ensemble 5 fold. Chỉ có 4 mức mụn, KHÔNG có lớp da sạch: ảnh không mụn vẫn có thể bị ép vào một mức. Không khoanh vị trí mụn; số lượng là ước lượng từ 1–65, chưa kiểm chứng trên selfie Mây.',
    },
}


def ready(key):
    if key == 'acne_dinov3':
        return all((ROOT / 'dinov3-acne' / f).is_file() for f in
                   ['model.safetensors', 'config.json', 'manifest.json', 'source.json', 'src/MultiTaskModule.py'])
    files = ['wrinkle_unet.safetensors', 'face_parser.safetensors'] if key == 'wrinkle_unet' else ['acne_lds_fold0.safetensors']
    return all((ROOT / f).is_file() for f in files) and (ROOT / 'checkpoints.json').is_file()


def _module(name, folder, filename):
    """Import reviewed, hash-checked source from the pinned local checkout."""
    manifest = json.loads((folder / 'source.json').read_text(encoding='utf-8'))
    for relative, expected in manifest['files'].items():
        if hashlib.sha256((folder / relative).read_bytes()).hexdigest() != expected:
            raise ValueError('Source đã đổi: ' + relative + '. Chạy lại setup_research.')
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, folder / filename)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def load_research(key):
    import torch
    from safetensors.torch import load_file

    torch.set_num_threads(min(4, torch.get_num_threads()))
    if not ready(key):
        raise ValueError('Chưa có trọng số nghiên cứu. Xem skin_lab/README.md.')
    if key == 'acne_dinov3':
        from skin_lab.dinov3 import load
        return load()
    manifest = json.loads((ROOT / 'checkpoints.json').read_text(encoding='utf-8'))
    for filename in (['wrinkle_unet.safetensors', 'face_parser.safetensors'] if key == 'wrinkle_unet' else ['acne_lds_fold0.safetensors']):
        if hashlib.sha256((ROOT / filename).read_bytes()).hexdigest() != manifest[filename]['sha256']:
            raise ValueError('Checkpoint không khớp manifest: ' + filename)
    if key == 'wrinkle_unet':
        folder = ROOT / 'ffhq-wrinkle-dataset'
        package = types.ModuleType('_may_ffhq_unet')
        package.__path__ = [str(folder / 'unet')]
        sys.modules.setdefault('_may_ffhq_unet', package)
        unet = _module('_may_ffhq_unet.unet_model', folder, 'unet/unet_model.py').UNet(4, 2, bilinear=True)
        unet.load_state_dict(load_file(str(ROOT / 'wrinkle_unet.safetensors')), strict=True)
        _module('_may_face_resnet', ROOT / 'face-parsing', 'resnet_local.py')
        parser = _module('_may_face_parser', ROOT / 'face-parsing', 'model_local.py').BiSeNet(19)
        parser.load_state_dict(load_file(str(ROOT / 'face_parser.safetensors')), strict=True)
        return unet.eval(), parser.eval()
    model = _module('_may_acne_lds', ROOT / 'acne-lds', 'model/resnet50_local.py').resnet50(num_acne_cls=13)
    model.load_state_dict(load_file(str(ROOT / 'acne_lds_fold0.safetensors')), strict=True)
    # Upstream overrides train() without returning self, so eval() also returns None.
    model.eval()
    return model


def texture_map(rgb, skin):
    """Paper eq.1: 21x21 Gaussian, sigma=5; retain skin/nose only."""
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    blur = cv2.GaussianBlur(gray, (21, 21), 5)
    texture = np.clip((1 - gray / (1 + blur)) * 255, 0, 255).astype(np.uint8)
    texture[~skin] = 0
    return texture


def acne_probabilities(cls, counting):
    """Same 13→4 mapping and averaging as upstream predict.py, then normalize epsilon."""
    bins = [(0, 1), (1, 4), (4, 10), (10, 13)]
    counts = [(0, 5), (5, 20), (20, 50), (50, 65)]
    grade = np.array([cls[a:b].sum() for a, b in bins])
    count_grade = np.array([counting[a:b].sum() for a, b in counts])
    combined = (grade + count_grade) / 2
    return combined / combined.sum()


def infer_research(key, crop, loaded=None):
    import torch
    from torchvision import transforms

    loaded = loaded if loaded is not None else load_research(key)
    info = RESEARCH[key]
    result = {k: info[k] for k in ['revision', 'license', 'limitation']}
    result.update(model=info['repo'], calibrated=False)
    if key == 'acne_dinov3':
        from skin_lab.dinov3 import infer
        result.update(infer(crop, loaded))
        return result, None
    if key == 'acne_lds':
        preprocess = transforms.Compose([transforms.Resize((224, 224)), transforms.ToTensor(),
            transforms.Normalize([0.45815152, 0.361242, 0.29348266], [0.2814769, 0.226306, 0.20132513])])
        with torch.inference_mode():
            cls, counting, _ = loaded(preprocess(crop)[None])
        cls, counting = cls[0].numpy(), counting[0].numpy()
        probabilities = acne_probabilities(cls, counting)
        labels = ['Mức 0 · mild (nhẹ)', 'Mức 1 · moderate (vừa)', 'Mức 2 · severe (nặng)', 'Mức 3 · very severe (rất nặng)']
        result.update(kind='acne_grading', fold=0, estimated_count=int(counting.argmax()) + 1,
            predictions=sorted([{'label': label, 'probability': float(p)} for label, p in zip(labels, probabilities)], key=lambda x: x['probability'], reverse=True))
        return result, None
    unet, parser = loaded
    prep = transforms.Compose([transforms.Resize((512, 512), interpolation=transforms.InterpolationMode.BILINEAR), transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
    with torch.inference_mode():
        parsing = parser(prep(crop)[None])[0].argmax(1)[0].numpy().astype(np.uint8)
    skin = cv2.resize(np.isin(parsing, [1, 10]).astype(np.uint8), (1024, 1024), interpolation=cv2.INTER_NEAREST).astype(bool)
    if skin.mean() < 0.05:
        raise ValueError('Không tách được vùng da mặt đủ lớn; hãy chụp chính diện rõ hơn.')
    rgb = np.array(crop.resize((1024, 1024), Image.Resampling.BILINEAR))
    texture = texture_map(rgb, skin)
    masked = rgb.copy()
    masked[~skin] = 0
    # Match upstream inference.py normalization, including zero-only texture behavior.
    channels = [masked.transpose(2, 0, 1).astype(np.float32), texture[None].astype(np.float32)]
    channels = [x / 255 * 2 - 1 if x.max() > 1 else x for x in channels]
    with torch.inference_mode():
        mask = unet(torch.from_numpy(np.concatenate(channels))[None]).argmax(1)[0].numpy().astype(bool)
    mask &= skin
    mask = cv2.resize(mask.astype(np.uint8), crop.size, interpolation=cv2.INTER_NEAREST).astype(bool)
    overlay = np.array(crop).copy()
    overlay[mask] = (overlay[mask] * 0.4 + np.array([240, 65, 120]) * 0.6).astype(np.uint8)
    result.update(kind='wrinkle_segmentation', input_resolution=1024, wrinkle_pixels=int(mask.sum()),
        preprocessing='BiSeNet skin/nose (labels 1,10), masked RGB + Gaussian texture; 1024px',
        notice='Vùng hồng là dự đoán của U-Net; không phải điểm mức độ nếp nhăn.')
    return result, {'overlay': Image.fromarray(overlay), 'mask': Image.fromarray(mask.astype(np.uint8) * 255)}
