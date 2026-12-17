"""Assemble a frozen train-only repair snapshot from a hash-bound label overlay."""
import hashlib
import json
import shutil
from pathlib import Path
from ai.workflow_data import verify_snapshot


def sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()


def patch_row(row, patch, aspects):
    if row['id']!=patch['id'] or row['text_hash']!=patch['text_hash'] or row['text']!=patch['text']:
        raise ValueError('Patch identity mismatch')
    if row['split']!='train' or (row['source'],patch['aspect']) not in [('lipstick','shipping'),('skincare','skin_reaction')]:
        raise ValueError('Patch outside authorized train heads')
    i=aspects.index(patch['aspect'])
    if row['labels'][i]!=patch['current_label'] or patch['new_label'] not in (-100,0,1,2,3):
        raise ValueError('Patch label mismatch')
    result={**row,'labels':list(row['labels'])}
    result['labels'][i]=patch['new_label']
    result['gold']=False
    result['focused_repair']={'old_label':patch['current_label'],'new_label':patch['new_label'],
        'aspect':patch['aspect'],'reason':patch['reason'],'assistant_reviewed':True,'human_confirmed':False}
    return result


def assemble(parent, delta, destination):
    parent,delta,destination=map(Path,(parent,delta,destination))
    contract=json.loads((delta/'contract.json').read_text(encoding='utf-8'))
    verify_snapshot(parent)
    if sha(parent/'manifest.json')!=contract['parent_manifest_sha256']:raise ValueError('Wrong parent')
    for name,digest in contract['files'].items():
        if sha(delta/name)!=digest:raise ValueError('Changed package file: '+name)
    if destination.exists():
        verify_snapshot(destination)
        if sha(destination/'manifest.json')!=contract['target_manifest_sha256']:raise ValueError('Different existing snapshot')
        return destination
    building=destination.with_name(destination.name+'.building')
    if building.exists():raise FileExistsError('Preserve incomplete assembly: '+str(building))
    building.mkdir(parents=True)
    manifest=json.loads((parent/'manifest.json').read_text(encoding='utf-8'))
    patches=[json.loads(x) for x in (delta/'correction_delta.jsonl').read_text(encoding='utf-8').splitlines()]
    by_id={p['id']:p for p in patches}
    if len(by_id)!=len(patches):raise ValueError('Duplicate patch ID')
    found=set()
    with (parent/'train.jsonl').open('rb') as source,(building/'train.jsonl').open('wb') as target:
        for raw in source:
            row=json.loads(raw)
            if row['id'] in by_id:
                row=patch_row(row,by_id[row['id']],manifest['aspects']);found.add(row['id'])
                raw=(json.dumps(row,ensure_ascii=False)+'\n').encode('utf-8')
            target.write(raw)
    if found!=set(by_id):raise ValueError('Missing patched rows')
    for split in ('validation','test'):shutil.copyfile(parent/f'{split}.jsonl',building/f'{split}.jsonl')
    for name in ('manifest.json','train_request.json'):shutil.copyfile(delta/name,building/name)
    verify_snapshot(building)
    if sha(building/'manifest.json')!=contract['target_manifest_sha256']:raise ValueError('Manifest differs')
    building.rename(destination)
    return destination
