"""Immutable partial-label trial snapshot plus portable parent-reuse assembler."""
import hashlib
import json
import shutil
from pathlib import Path

from ai.workflow_data import verify_snapshot

def sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def assemble(parent,delta,destination):
    parent,delta,destination=map(Path,(parent,delta,destination))
    contract=json.loads((delta/'assembly_contract.json').read_text(encoding='utf-8'))
    verify_snapshot(parent)
    if sha(parent/'manifest.json')!=contract['parent_manifest_sha256']:raise ValueError('Wrong parent snapshot')
    for name,digest in contract['delta_files'].items():
        if sha(delta/name)!=digest:raise ValueError('Changed delta: '+name)
    if destination.exists():
        if not (destination/'manifest.json').exists():raise FileExistsError('Incomplete destination; preserve it and choose a different snapshot path.')
        if sha(destination/'manifest.json')!=contract['target_manifest_sha256']:raise ValueError('Existing snapshot differs')
        verify_snapshot(destination);return destination
    building=destination.with_name(destination.name+'.building')
    if building.exists():raise FileExistsError('Prior incomplete assembly retained: '+str(building))
    building.mkdir(parents=True)
    with (building/'train.jsonl').open('wb') as target:
        with (parent/'train.jsonl').open('rb') as f:shutil.copyfileobj(f,target)
        with (delta/'new_skincare_train.jsonl').open('rb') as f:shutil.copyfileobj(f,target)
    for split in ['validation','test']:
        shutil.copyfile(parent/f'{split}.jsonl',building/f'{split}.jsonl')
    for name in contract['metadata_files']:shutil.copyfile(delta/name,building/name)
    if sha(building/'manifest.json')!=contract['target_manifest_sha256']:raise ValueError('Target manifest mismatch')
    verify_snapshot(building)
    building.rename(destination)
    return destination
