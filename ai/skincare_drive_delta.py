"""Rebuild the exact frozen snapshot from existing legacy rows plus new skincare."""
import hashlib
import json
from pathlib import Path


def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def assemble(old, delta, destination):
    old, delta, destination = map(Path, (old, delta, destination))
    recipe = json.loads((delta/'recipe.json').read_text(encoding='utf-8'))
    # Validate every source before writing anything. The heldout is reconstructed,
    # never scored or used for configuration selection by this function.
    sources = {}
    for split in ('train', 'validation', 'test'):
        rows = [json.loads(x) for x in (old/f'{split}.jsonl').read_text(encoding='utf-8').splitlines() if x.strip()]
        canonical = ''.join(json.dumps(dict(r, split=split), ensure_ascii=False)+'\n' for r in rows).encode()
        if hashlib.sha256(canonical).hexdigest() != recipe['legacy_canonical_sha256'][split]:
            raise ValueError('Legacy split differs from the reviewed Drive version: '+split)
        sources[split] = {(r['source'], r['id']): r for r in rows}
        if len(sources[split]) != len(rows):
            raise ValueError('Duplicate legacy identity')
    payloads = {}
    for split, entries in recipe['order'].items():
        fresh = [json.loads(x) for x in (delta/f'skincare_{split}.jsonl').read_text(encoding='utf-8').splitlines() if x.strip()]
        rows = []
        for entry in entries:
            if isinstance(entry, int):
                row = fresh[entry]
            else:
                original = sources[split][tuple(entry)]
                row = dict(original, labels=original['labels']+[-100]*4)
            rows.append(json.dumps(dict(row, split=split), ensure_ascii=False))
        raw = (recipe['newline'].join(rows)+recipe['newline']).encode()
        expected = recipe['target_files'][f'{split}.jsonl']
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError('Reconstructed split differs from frozen snapshot: '+split)
        payloads[f'{split}.jsonl'] = raw
    for name, expected in recipe['target_files'].items():
        raw = payloads.get(name)
        if raw is None:
            raw = (delta/'snapshot_metadata'/name).read_bytes()
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError('Delta metadata changed: '+name)
        payloads[name] = raw
    if destination.exists():
        for name, expected in recipe['target_files'].items():
            if not (destination/name).is_file() or sha(destination/name) != expected:
                raise ValueError('Existing snapshot differs; preserve it and choose a new destination: '+name)
        return recipe
    staging = destination.with_name(destination.name+'.building')
    if staging.exists():
        raise FileExistsError('Incomplete staging folder exists; inspect it before retrying: '+str(staging))
    staging.mkdir(parents=True)
    for name, raw in payloads.items():
        (staging/name).write_bytes(raw)
    staging.rename(destination)
    return recipe
