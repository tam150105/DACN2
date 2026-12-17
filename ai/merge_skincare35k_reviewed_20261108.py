"""Merge an explicitly reviewed delta; never accept generated drafts implicitly."""
import argparse
import copy
import hashlib
import json
import shutil
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
PARENT=ROOT/'data/processed/bamibert_skincare_neutral_review_20261108'
SELECTION=ROOT/'artifacts/skincare35k_delta_20261108'
CLASSES=['not_mentioned','negative','neutral','positive']
ASPECTS=['skincare_texture','skincare_effectiveness','skin_suitability','skin_reaction','smell','price','packing','shipping']

def rows(p):
    with p.open(encoding='utf-8') as f:
        for s in f:
            if s.strip():yield json.loads(s)

def sha(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def merge(reviewed, dest):
    if dest.exists():raise FileExistsError('Preserve existing snapshot; choose a new output.')
    m=json.loads((PARENT/'manifest.json').read_text(encoding='utf-8'))
    report=json.loads((SELECTION/'selection_report.json').read_text(encoding='utf-8'))
    assert sha(PARENT/'manifest.json')==report['parent_manifest_sha256']
    candidates={r['pilot_id']:r for r in rows(SELECTION/'selection_provenance.jsonl')}
    accepted=[];seen=set();masks=0
    for r in rows(reviewed):
        ident=r['pilot_id']
        if ident not in candidates or ident in seen:raise ValueError('Unknown or duplicate candidate ID')
        seen.add(ident);c=candidates[ident]
        if (r['content'],r['text_hash'])!=(c['content'],c['text_hash']):raise ValueError('Candidate text/identity changed')
        if r.get('reviewed') is not True:raise ValueError('Unreviewed draft cannot be accepted')
        if r.get('content_disposition') not in ('candidate','review'):raise ValueError('Content must be explicitly accepted')
        if r.get('reviewer_type') not in ('assistant','human'):raise ValueError('Explicit reviewer_type required')
        if not r.get('review_reason'):raise ValueError('Review rationale required')
        labels=r['labels']
        if set(labels)!=set(ASPECTS):raise ValueError('Wrong taxonomy')
        if any(v not in CLASSES+['uncertain'] for v in labels.values()):raise ValueError('Invalid label')
        vector=[-100]*len(m['aspects']);weights=[0.0]*len(vector)
        for a,v in labels.items():
            j=m['aspects'].index(a)
            if v=='uncertain':masks+=1;continue
            vector[j]=CLASSES.index(v)
            weights[j]=1.0 if r.get('human_confirmed') is True and r['reviewer_type']=='human' else .5
        if all(v==-100 for v in vector):raise ValueError('All-masked row contributes no supervision')
        accepted.append({'id':ident,'text':c['content'],'text_hash':c['text_hash'],
            'source':'skincare','industry':'skincare','split':'train','product_name':c['product_name'],
            'labels':vector,'cell_weights':weights,'semantic_labels':labels,
            'gold':False,'reviewed':True,'reviewer_type':r['reviewer_type'],
            'human_confirmed':r.get('human_confirmed') is True and r['reviewer_type']=='human',
            'annotation_origin':'reviewed_skincare35k_delta_20261108',
            'review_reason':r['review_reason'],'content_disposition':r['content_disposition']})
    if len(accepted)!=10650:raise ValueError(f'Need 10650 accepted unique reviews; got {len(accepted)}. Replace rejected rows and screen replacements before merging.')
    hashes=set();keys=set();sources=Counter();industries=Counter();total=0
    # Validate before creating the output directory.
    for split in ('train','validation','test'):
        assert sha(PARENT/f'{split}.jsonl')==m['files'][split]['sha256']
        for r in rows(PARENT/f'{split}.jsonl'):
            hashes.add(r['text_hash']);keys.add((r['source'],r['id']))
    for r in accepted:
        if r['text_hash'] in hashes or (r['source'],r['id']) in keys:raise ValueError('Overlap with parent')
        hashes.add(r['text_hash']);keys.add((r['source'],r['id']))
    dest.mkdir(parents=True)
    with (dest/'train.jsonl').open('w',encoding='utf-8',newline='\n') as f:
        for r in list(rows(PARENT/'train.jsonl'))+accepted:
            total+=1;sources[r['source']]+=1;industries[r['industry']]+=1
            f.write(json.dumps(r,ensure_ascii=False)+'\n')
    assert total==123675 and sources['skincare']==35000
    for split in ('validation','test'):
        shutil.copyfile(PARENT/f'{split}.jsonl',dest/f'{split}.jsonl')
        assert sha(dest/f'{split}.jsonl')==m['files'][split]['sha256']
    m=copy.deepcopy(m)
    m['files']['train']={'sha256':sha(dest/'train.jsonl'),'rows':total,'sources':dict(sources),'industries':dict(industries)}
    m['protocol'].update(experiment='skincare35000_reviewed_delta_20261108',skincare_train_rows=35000,
        training_started=False,reviewed_delta_sha256=sha(reviewed),masked_new_cells=masks,
        parent_snapshot_manifest_sha256=sha(PARENT/'manifest.json'),
        label_limitations='Reviewed silver; not automatically independent human gold.')
    (dest/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Merged 123675 train, 35000 skincare; heldouts unchanged.')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('reviewed',type=Path);p.add_argument('output',type=Path)
    args=p.parse_args();merge(args.reviewed,args.output)
