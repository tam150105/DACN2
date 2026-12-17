"""Prepare a label-repair delta reusing R15; don't duplicate audited training reviews."""
import copy
import json
import shutil
import zipfile
from collections import Counter
from pathlib import Path
from ai.focused_repair_snapshot import sha,patch_row,assemble
from ai.workflow_data import verify_snapshot
from ai.package_skincare_5000_colab import CODE_FILES

ROOT=Path(__file__).resolve().parents[1]
PARENT=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
AUDIT=ROOT/'artifacts/targeted300_train_audit_20261026'
OUT=ROOT/'artifacts/targeted492_colab_20261026'
DEST=ROOT/'data/processed/bamibert_targeted492_20261026'


def main():
    if OUT.exists() or DEST.exists():raise FileExistsError('Preserve published artifacts')
    verify_snapshot(PARENT)
    old=list(map(json.loads,(ROOT/'artifacts/focused_repair_colab_20261026/delta/audit_192.jsonl').read_text(encoding='utf-8').splitlines()))
    new=list(map(json.loads,(AUDIT/'audit_300.jsonl').read_text(encoding='utf-8').splitlines()))
    audited=old+new
    assert len(audited)==492 and len({r['id'] for r in audited})==492
    assert len({r['text_hash'] for r in audited})==492
    patches=[r for r in audited if r['new_label']!=r['current_label']]
    assert len(patches)==127
    OUT.mkdir();delta=OUT/'delta';delta.mkdir()
    def write(name,obj):(delta/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')
    for name,rows in [('audit_492.jsonl',audited),('correction_delta.jsonl',patches)]:
        (delta/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    guide=ROOT/'docs/ABSA_FOCUSED_BOUNDARIES_20261026.md'
    shutil.copyfile(guide,delta/guide.name)
    write('legacy_semantics_note.json',{'source':'vicloabsa','head':'service_combined','reviewed_rows':120,
        'labels_changed':0,'scope':'includes shipping, packing, replies, order fulfillment',
        'neutral_limit':'30 source-neutral reviewed examples include mixed or accepted service experiences; preserved as legacy conventions, not newly confirmed pure neutral gold.'})
    manifest=copy.deepcopy(json.loads((PARENT/'manifest.json').read_text(encoding='utf-8')))
    aspects=manifest['aspects'];patches_by_id={r['id']:r for r in patches};found=set()
    temporary=OUT/'train_assembly_check.jsonl'
    with (PARENT/'train.jsonl').open('rb') as source,temporary.open('wb') as target:
        for raw in source:
            row=json.loads(raw)
            if row['id'] in patches_by_id:
                row=patch_row(row,patches_by_id[row['id']],aspects);found.add(row['id'])
                raw=(json.dumps(row,ensure_ascii=False)+'\n').encode('utf-8')
            target.write(raw)
    assert found==set(patches_by_id)
    manifest['files']['train']['sha256']=sha(temporary)
    manifest['protocol'].update(experiment='targeted492_label_repair_exploratory',
        parent_snapshot_manifest_sha256=sha(PARENT/'manifest.json'),
        init_checkpoint='Drive runs/skincare_partial_r15/skincare_partial_r15_seed42/checkpoints/epoch_001',
        changed_train_cells=127,assistant_reviewed_train_rows=492,independent_human_gold=False,
        limitations='192 prior +300 additional targeted short reviews read by assistant; not all6584 and not independent gold; legacy service neutrals may be mixed; unchanged evaluation conventions.',
        new_reviews_added=0,holdout_unchanged=True)
    write('manifest.json',manifest)
    request=json.loads((ROOT/'data/processed/bamibert_focused_repair_20261026/train_request.json').read_text(encoding='utf-8'))
    write('train_request.json',request)
    contract={'parent_manifest_sha256':sha(PARENT/'manifest.json'),'target_manifest_sha256':sha(delta/'manifest.json'),
        'files':{p.name:sha(p) for p in delta.iterdir() if p.is_file()}}
    write('contract.json',contract)
    assemble(PARENT,delta,DEST)
    assert sha(temporary)==sha(DEST/'train.jsonl')
    for split in ('validation','test'):assert sha(DEST/f'{split}.jsonl')==sha(PARENT/f'{split}.jsonl')
    files=[(ROOT/'ai'/n,'ai/'+n) for n in CODE_FILES+['focused_repair_snapshot.py']]
    files +=[(p,'delta/'+p.name) for p in delta.iterdir() if p.is_file()]
    (OUT/'package_contract.json').write_text(json.dumps({'files':{n:sha(p) for p,n in files}},indent=2),encoding='utf-8')
    archive=OUT/'targeted492_delta.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for p,n in files:z.write(p,n)
        z.write(OUT/'package_contract.json','package_contract.json')
    import ai.prepare_focused_repair_20261026 as builder
    builder.OUT=OUT
    builder.make_notebook(archive,contract,replacements={
        '# 11 —':'# 12 —','focused_repair_192':'targeted492','FOCUSED_REPAIR_192':'TARGETED492',
        'bamibert_focused_repair_20261026':'bamibert_targeted492_20261026',
        '192 câu':'492 câu','192,':'492,','6584':'6584',
        "references={'coverage_run2':coverage,'r15_epoch1':INIT}":"references={'coverage_run2':coverage,'r15_epoch1':INIT,'focused_repair_192':checkpoint_dir(BASE/'runs/focused_repair_192/focused_repair_192_seed42')}",
        "[('lipstick','shipping'),('skincare','skin_reaction')]":"[('lipstick','shipping'),('skincare','skin_reaction'),('vicloabsa','service_combined')]",
        'Chỉ upload notebook':'Chỉ upload notebook','Đây là thử nghiệm sửa lỗi nhỏ':'Bao gồm192 câu cũ và300 câu mới, không thêm review; giữ nhãn120 service nguồn. Đây là thử nghiệm sửa lỗi nhỏ'},
        notebook_name='12_Train_Targeted492_From_R15.ipynb')
    summary={'audited_reviews':492,'additional_reviews_read':300,'targeted_cells_changed':127,
        'changes_by_source':dict(Counter(r['source'] for r in patches)),
        'train_rows':manifest['files']['train']['rows'],'new_reviews_added':0,'holdouts_byte_identical':True,
        'init_checkpoint':'R15 epoch001, not focused_repair_192','epochs':1,'learning_rate':2e-6,
        'training_started':False,'independent_human_gold':False,
        'archive_sha256':sha(archive),'snapshot_manifest_sha256':sha(DEST/'manifest.json')}
    (OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(summary,ensure_ascii=False,indent=2))


if __name__=='__main__':main()
