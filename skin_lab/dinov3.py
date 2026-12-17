"""Offline inference for Merligus' published multi-task DINOv3 checkpoint."""
from __future__ import annotations

import hashlib
import json
from PIL import Image
import numpy as np

from skin_lab.core import MODEL_ROOT

FOLDER = MODEL_ROOT / 'research' / 'dinov3-acne'
REVISION = '0d7cc9d1316f6364105860ae519e2de00f7a81b6'


def sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(8 * 1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def letterbox(image, size=512):
    """Author's dataset preprocessing: aspect-preserving LANCZOS, black padding."""
    image = image.convert('RGB')
    scale = size / max(image.size)
    width, height = (max(1, round(x * scale)) for x in image.size)
    canvas = Image.new('RGB', (size, size), (0, 0, 0))
    canvas.paste(image.resize((width, height), Image.Resampling.LANCZOS),
                 ((size - width) // 2, (size - height) // 2))
    return canvas


def load():
    import torch
    from transformers import AutoConfig, AutoModel, DINOv3ViTImageProcessor
    from safetensors.torch import load_file
    from skin_lab.research import _module

    manifest = json.loads((FOLDER / 'manifest.json').read_text(encoding='utf-8'))
    for filename, expected in manifest['files'].items():
        if sha256(FOLDER / filename) != expected:
            raise ValueError('DINOv3: file không khớp manifest: ' + filename)
    metadata = json.loads((FOLDER / 'config.json').read_text(encoding='utf-8'))
    config = metadata['config']
    if config['classes'] != [0, 1, 2] or config['backbone']['model_type'] != 'dinov3_vit':
        raise ValueError('Checkpoint DINOv3 có cấu hình chưa hỗ trợ.')
    processor_config = dict(config['image_processor'])
    if processor_config.pop('image_processor_type') != 'DINOv3ViTImageProcessor':
        raise ValueError('Image processor khác cấu hình tác giả.')
    processor = DINOv3ViTImageProcessor(**processor_config)
    backbone = AutoModel.from_config(AutoConfig.for_model(**config['backbone']))
    module = _module('_may_dinov3_acne', FOLDER, 'src/MultiTaskModule.py')
    model = module.MultiTaskDinoV3(backbone, 3, config.get('freeze_backbone', True),
                                 config.get('density_map_size', 56))
    model.load_state_dict(load_file(str(FOLDER / 'model.safetensors')), strict=True)
    model.eval()
    return model, processor, metadata


def infer(crop, loaded):
    import torch
    import torchvision.transforms.functional as TF

    model, processor, metadata = loaded
    image = letterbox(crop)
    variants = [image, TF.hflip(image), TF.rotate(image, 5.0, fill=0), TF.rotate(image, -5.0, fill=0)]
    probabilities, counts = [], []
    # Sequential views bound CPU memory while matching the author's four-view TTA.
    with torch.inference_mode():
        for variant in variants:
            inputs = processor(images=variant, return_tensors='pt')
            logits, density = model(inputs['pixel_values'])
            probabilities.append(torch.softmax(logits, dim=-1)[0].float().numpy())
            counts.append(float(density.sum()))
    probs = np.mean(probabilities, axis=0)
    if not np.isfinite(probs).all() or not np.isfinite(counts).all():
        raise ValueError('DINOv3 trả kết quả không hữu hạn.')
    labels = ['Mức 0 · mild (nhẹ)', 'Mức 1 · moderate (vừa)', 'Mức 2 · severe (nặng)']
    return dict(kind='acne_dinov3', estimated_count=float(np.mean(counts)),
                count_per_view=counts, tta_views=4, input_resolution=512,
                checkpoint_epoch=metadata['epoch'], checkpoint_step=metadata['step'],
                checkpoint_run='Unconfirmed; shared author checkpoint',
                checkpoint_sha256=metadata['original_sha256'],
                preprocessing='Face crop; 512px black letterbox; saved processor; identity/hflip/rotation +/-5deg; mean softmax and count',
                predictions=sorted([{'label': label, 'probability': float(p)}
                                    for label, p in zip(labels, probs)],
                                   key=lambda x: x['probability'], reverse=True))
