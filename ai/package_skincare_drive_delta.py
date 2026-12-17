"""Prepare a small upload; reuse the snapshot and checkpoint already in Drive."""
import ast
import json
import zipfile
from pathlib import Path
from ai.package_skincare_5000_colab import make_notebook, CODE_FILES, ROOT, DEST
from ai.skincare_drive_delta import assemble, sha
from ai.workflow_data import read_jsonl, write_json

OUT = ROOT/'artifacts/skincare_drive_delta_20261024'
NOTEBOOK = ROOT/'notebooks/train_only/06_Train_Skincare5000_Reuse_Drive.ipynb'
ARCHIVE = 'skincare5000_drive_delta.zip'
RUN_NAME = 'bamibert_source_sqrt_capped_lr2e-05_20261010_105120_38d5ce'
LEGACY_HASHES = {
    'train': 'a92dbffbf0bf92e0cfb3f7a48fcd339b793862a72e14d662583ff90131fb5b84',
    'validation': '05525326b1d644ed2c0dd9976b5b31fb69db877799dcc98bf3e34f7dd99f6496',
    'test': '21a2045ff339d6d4054f87a3e210293bc292b7246cfda2ad7d30d69bf7779c28'}


def main():
    if OUT.exists() or NOTEBOOK.exists():
        raise FileExistsError('Keep package revisions separate')
    delta = OUT/'delta'
    delta.mkdir(parents=True)
    recipe = {'legacy_canonical_sha256': LEGACY_HASHES, 'order': {},
        'newline': '\r\n' if b'\r\n' in (DEST/'train.jsonl').read_bytes() else '\n',
        'target_files': {p.name:sha(p) for p in DEST.iterdir() if p.is_file()},
        'checkpoint_files': {p.relative_to(ROOT/'bamibert_source_sqrt_capped').as_posix():sha(p)
            for p in (ROOT/'bamibert_source_sqrt_capped').rglob('*') if p.is_file()},
        'drive_observed': {'snapshot_folder_id':'1EVxoFRuqsGIoB4YL_SgnyDL42hSiNmgD',
            'run_folder_id':'1HTwjIVco0xuohDbzBsLOuPWqBmLHNiJg','best_epoch':4,
            'run_snapshot_manifest_sha256':'4e4ad7cc3f35e66ccc2b9d52687ee823cf9a3bd6bd16829628bdb5db6493f6c6'}}
    for split in LEGACY_HASHES:
        fresh=[]; order=[]
        for r in read_jsonl(DEST/f'{split}.jsonl'):
            if r['source']=='skincare':
                order.append(len(fresh)); fresh.append(r)
            else:
                order.append([r['source'],r['id']])
        recipe['order'][split]=order
        (delta/f'skincare_{split}.jsonl').write_bytes(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in fresh).encode())
    metadata=delta/'snapshot_metadata'; metadata.mkdir()
    for p in DEST.iterdir():
        if p.is_file() and p.name not in {f'{s}.jsonl' for s in LEGACY_HASHES}:
            (metadata/p.name).write_bytes(p.read_bytes())
    write_json(delta/'recipe.json',recipe)
    # Full local round-trip: every split and metadata byte must match the sealed target.
    assembled=OUT/'local_roundtrip'
    assemble(ROOT/'data/processed/public_v2_grouped',delta,assembled)
    for name, expected in recipe['target_files'].items():
        assert sha(assembled/name)==expected
    # Keep this verification output out of the upload archive.
    files=[(ROOT/'ai'/n,'ai/'+n) for n in CODE_FILES+['skincare_drive_delta.py']]
    files += [(p,p.relative_to(OUT).as_posix()) for p in delta.rglob('*') if p.is_file()]
    contract={'files':{name:sha(p) for p,name in files},'snapshot_manifest_sha256':sha(DEST/'manifest.json')}
    write_json(OUT/'delta_contract.json',contract)
    with zipfile.ZipFile(OUT/ARCHIVE,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for p,name in files:z.write(p,name)
        z.write(OUT/'delta_contract.json','delta_contract.json')
    archive_sha=sha(OUT/ARCHIVE)
    nb=make_notebook(archive_sha)
    def replace(index, source):nb['cells'][index]['source']=source.splitlines(keepends=True)
    replace(0,'''# 06 — Tái sử dụng dữ liệu và checkpoint trên Drive
Chỉ upload `skincare5000_drive_delta.zip` và notebook này. Gói không chứa trọng số hoặc review cũ.
Mount Drive bằng tài khoản sở hữu DACN2_ABSA_TRAIN. Nếu dùng tài khoản được chia sẻ, cần shortcut thư mục trong MyDrive và chỉnh BASE cho đúng. Link được chia sẻ không tự xuất hiện ở đường dẫn MyDrive.
Bật GPU và chạy từ trên xuống. Giữ nhãn skincare là nhãn thử nghiệm, không gọi là gold độc lập.
''')
    replace(2,f'''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import os,sys,json,hashlib,zipfile
BASE=Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')  # Chỉnh nếu thư mục/shortcut nằm chỗ khác.
ARCHIVE=BASE/'{ARCHIVE}'
WORK=Path('/content/DACN2_SKINCARE5000_DRIVE_DELTA')
def file_sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
assert ARCHIVE.is_file(),f'Upload gói nhỏ vào {{ARCHIVE}}; kiểm tra tài khoản mount và đường dẫn BASE.'
assert file_sha(ARCHIVE)=='{archive_sha}','ZIP khác phiên bản hoặc upload chưa xong.'
WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
contract=json.loads((WORK/'delta_contract.json').read_text())
for name,expected in contract['files'].items():
    assert file_sha(WORK/name)==expected,f'Gói thay đổi: {{name}}'
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve()==WORK/'ai/__init__.py','Restart session do đã import notebook khác.'
os.chdir(WORK)
if str(WORK) not in sys.path:sys.path.insert(0,str(WORK))
os.environ['HF_HUB_OFFLINE']='1'
from ai.skincare_drive_delta import assemble
from ai.train_absa import checkpoint_dir
OLD=BASE/'snapshots/public_v2_grouped'
SOURCE_RUN=BASE/'runs/bamibert/full/{RUN_NAME}'
BASELINE=checkpoint_dir(SOURCE_RUN)
recipe=json.loads((WORK/'delta/recipe.json').read_text())
old_manifest=json.loads((OLD/'manifest.json').read_text())
history=json.loads((SOURCE_RUN/'run.json').read_text())
assert history['model']=='Qualcomm-AI-Research/BamiBERT' and history['smoke'] is False
assert file_sha(OLD/'manifest.json')==history['snapshot_manifest_sha256']==recipe['drive_observed']['run_snapshot_manifest_sha256'],'Manifest Drive không khớp lịch sử checkpoint.'
for split,expected in recipe['legacy_canonical_sha256'].items():
    assert old_manifest['files'][split]['sha256']==expected
    assert file_sha(OLD/f'{{split}}.jsonl')==expected,f'Dữ liệu Drive đã đổi: {{split}}'
assert BASELINE.name=='epoch_004','Con trỏ baseline đã đổi; cần kiểm tra trước khi chạy.'
for name,expected in recipe['checkpoint_files'].items():
    assert file_sha(BASELINE/name)==expected,f'Checkpoint khác bản đã chuẩn bị: {{name}}'
SNAPSHOT=BASE/'snapshots/bamibert_skincare_mixed_5000_v2_20261024'
assemble(OLD,WORK/'delta',SNAPSHOT)
print('Đã tái sử dụng dữ liệu cũ và checkpoint:',BASELINE)
print('Snapshot mới đã ghép, không ghi đè dữ liệu cũ:',SNAPSHOT)
''')
    source=''.join(nb['cells'][3]['source'])
    source='\n'.join(line for line in source.splitlines() if not line.startswith(('SNAPSHOT =','BASELINE =')))+'\n'
    replace(3,source)
    replace(len(nb['cells'])-1,'''## Sau khi chạy
Checkpoint mới lưu trên Drive tại `runs/skincare5000_v2/`. Đối chiếu validation từng nguồn và khía cạnh trước khi thay model web. Không chấm test trong notebook này. Tái sử dụng trọng số đã học, chưa hỗ trợ resume optimizer.
Notebook xác minh hash manifest lịch sử, từng split và các file checkpoint khi chạy Colab. Chỉ kiểm tra danh sách và nội dung manifest/run/pointer qua trình duyệt chưa chứng minh hash trọng số từ xa; kiểm tra đó sẽ diễn ra trước train.
''')
    nb['metadata']['colab']['name']=NOTEBOOK.name
    for cell in nb['cells']:
        if cell['cell_type']=='code' and not ''.join(cell['source']).startswith('%'):
            ast.parse(''.join(cell['source']))
    write_json(NOTEBOOK,nb);write_json(OUT/NOTEBOOK.name,nb)
    write_json(OUT/'package_manifest.json',{'archive':ARCHIVE,'bytes':(OUT/ARCHIVE).stat().st_size,
        'sha256':archive_sha,'local_roundtrip':'all frozen files byte-identical',
        'legacy_or_model_weights_in_archive':False,'training_started':False})
    print(json.dumps({'archive':str(OUT/ARCHIVE),'bytes':(OUT/ARCHIVE).stat().st_size,'notebook':str(NOTEBOOK)}))


if __name__=='__main__':main()
