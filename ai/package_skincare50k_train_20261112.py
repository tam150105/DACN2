"""Create immutable Colab inputs for the single 50k skincare training run."""

import hashlib
import json
import zipfile
from pathlib import Path

from ai.workflow_data import verify_snapshot

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / 'data/processed/bamibert_skincare_50k_v2_audit_20261112'
OUTPUT = ROOT / 'artifacts/skincare50k_train_20261112'
DATA_NAME = 'bamibert_skincare50k_v2_audit_20261112.zip'
CODE_NAME = 'bamibert_absa_code_50k_20261112.zip'
CODE_FILES = (
    'ai/__init__.py',
    'ai/train_absa.py',
    'ai/source_sampling.py',
    'ai/combined_data.py',
    'ai/prepare_fashion.py',
    'ai/workflow_data.py',
)


def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def write_zip(path, members):
    temporary = path.with_suffix('.zip.tmp')
    with zipfile.ZipFile(temporary, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for source, target in members:
            archive.write(source, target)
    temporary.replace(path)


def main():
    manifest = verify_snapshot(SNAPSHOT)
    assert manifest['files']['train']['rows'] == 138675
    assert manifest['files']['train']['sources']['skincare'] == 50000
    assert manifest['files']['validation']['rows'] == 12236
    assert len(manifest['aspects']) == 17
    OUTPUT.mkdir(parents=True, exist_ok=True)
    data = OUTPUT / DATA_NAME
    code = OUTPUT / CODE_NAME
    write_zip(data, [(SNAPSHOT / name, SNAPSHOT.name + '/' + name)
                     for name in ('manifest.json', 'train.jsonl', 'validation.jsonl', 'test.jsonl')])
    write_zip(code, [(ROOT / name, name) for name in CODE_FILES])
    report = {
        'snapshot_manifest_sha256': sha(SNAPSHOT / 'manifest.json'),
        'data_archive': {'name': data.name, 'sha256': sha(data), 'bytes': data.stat().st_size},
        'code_archive': {'name': code.name, 'sha256': sha(code), 'bytes': code.stat().st_size},
        'source_checkpoint': 'runs/skincare_manual5000_fullcoverage_v3_20261106/low_lr3e6_e3_retry2_v4_seed42/checkpoints/epoch_002',
    }
    (OUTPUT / 'package_manifest.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
