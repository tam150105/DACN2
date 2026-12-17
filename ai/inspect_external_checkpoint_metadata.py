"""Inspect torch ZIP metadata without deserializing or executing pickle."""
import argparse
import hashlib
import json
import pickletools
import zipfile
from pathlib import Path


def inspect(path):
    with zipfile.ZipFile(path) as archive:
        member = next(n for n in archive.namelist() if n.endswith('/data.pkl'))
        strings = []
        globals_seen = []
        for op, arg, _ in pickletools.genops(archive.read(member)):
            if op.name in ('BINUNICODE', 'SHORT_BINUNICODE', 'UNICODE'):
                strings.append(arg)
            elif op.name == 'GLOBAL':
                globals_seen.append(arg)
    with path.open('rb') as stream:
        checksum = hashlib.file_digest(stream, 'sha256').hexdigest()
    return {'path': str(path), 'bytes': path.stat().st_size, 'sha256': checksum,
            'pickle_executed': False, 'declared_globals': sorted(set(globals_seen)),
            'metadata_strings': [s for s in strings if len(s) < 300],
            'limitation': 'String inspection does not verify label meaning, inference contract or model quality.'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('checkpoint', type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    result = inspect(args.checkpoint)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({k: v for k, v in result.items() if k != 'metadata_strings'}, indent=2))
