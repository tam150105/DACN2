"""Package the frozen 5,000-skincare experiment for Colab; do not train locally."""
import ast
import json
import zipfile
from ai.freeze_skincare_5000_mixed import DEST,ROOT
from ai.workflow_data import verify_snapshot,write_json
from ai.prepare_skincare_v2_stage import sha

OUT=ROOT/'artifacts/skincare_training_5000_v2_20261024'
NOTEBOOK=ROOT/'notebooks/train_only/05_Train_BamiBERT_Skincare5000.ipynb'
ARCHIVE_NAME='bamibert_skincare5000_v2.zip'
CODE_FILES=['__init__.py','prepare_fashion.py','combined_data.py','train_absa.py',
            'workflow_data.py','workflow_models.py','token_audit.py','source_sampling.py']


def make_notebook(archive_sha):
    cells=[]
    def add(kind,text):
        c={'cell_type':kind,'metadata':{},'id':f'skincare5000-{len(cells):03d}','source':text.splitlines(keepends=True)}
        if kind=='code':
            c.update(execution_count=None,outputs=[])
            if not text.startswith('%'):ast.parse(text)
        cells.append(c)
    add('markdown',f'''# 05 — Fine-tune BamiBERT với 5.000 skincare
**Bản dành cho snapshot mới: 93.675 train = 88.675 cũ + 5.000 skincare.**

1. Bật GPU trong Runtime → Change runtime type.
2. Upload `{ARCHIVE_NAME}` vào `MyDrive/DACN2_ABSA_TRAIN/` trên Google Drive.
3. Chạy các ô từ trên xuống. Nếu pip yêu cầu khởi động lại session, restart rồi chạy lại.

Gói có checkpoint `bamibert_source_sqrt_capped`, dữ liệu và code. Không cần tải lại model gốc. Nhãn skincare được chấp nhận để train thử, phần lớn vẫn tự động; không phải gold độc lập. Notebook chọn checkpoint bằng validation, không chạy đánh giá test và không đổi model web.
''')
    add('code','%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib\n')
    add('code',f'''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import os, sys, json, hashlib, zipfile, shutil
BASE = Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
ARCHIVE = BASE / '{ARCHIVE_NAME}'
WORK = Path('/content/DACN2_SKINCARE5000_V2')
INPUTS = BASE / 'inputs/skincare5000_v2_20261024'
EXPECTED_ARCHIVE_SHA256 = '{archive_sha}'
def file_sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()
assert ARCHIVE.is_file(), f'Upload gói ZIP vào {{ARCHIVE}} trước.'
assert file_sha(ARCHIVE) == EXPECTED_ARCHIVE_SHA256, 'ZIP khác phiên bản hoặc upload chưa xong.'
WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as bundle:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in bundle.namelist())
    bundle.extractall(WORK)
contract = json.loads((WORK/'bundle_contract.json').read_text())
for name, expected in contract['files'].items():
    assert file_sha(WORK/name)==expected, f'File trong ZIP sai hash: {{name}}'
    if name.startswith(('bamibert_source_sqrt_capped/','data/processed/')):
        target=INPUTS/name
        if target.exists():
            assert file_sha(target)==expected, f'Input trên Drive đã thay đổi: {{target}}. Giữ bản cũ và chọn INPUTS khác.'
        else:
            target.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(WORK/name,target)
            assert file_sha(target)==expected
# Code chạy local; checkpoint và snapshot nguồn giữ bền trên Drive để tra lineage.
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve()==WORK/'ai/__init__.py', 'Restart session nếu đã import code notebook cũ.'
os.chdir(WORK)
if str(WORK) not in sys.path: sys.path.insert(0,str(WORK))
os.environ['HF_HUB_OFFLINE']='1'
print('Đã xác minh và lưu input trên Drive:',INPUTS)
''')
    add('code', '''import torch
assert torch.cuda.is_available(), 'Bật GPU ở Runtime → Change runtime type rồi kết nối lại.'
print('GPU:',torch.cuda.get_device_name(0))
from ai.workflow_data import verify_snapshot,read_jsonl,write_json
from ai.workflow_models import train_encoder,select_encoder_run
SNAPSHOT = INPUTS/'data/processed/bamibert_skincare_mixed_5000_v2_20261024'
BASELINE = INPUTS/'bamibert_source_sqrt_capped'
manifest=verify_snapshot(SNAPSHOT)
assert file_sha(SNAPSHOT/'manifest.json')==contract['snapshot_manifest_sha256']
assert len(manifest['aspects'])==17
assert manifest['files']['train']['rows']==93675
assert manifest['files']['train']['sources']['skincare']==5000
assert manifest['files']['validation']['sources']['skincare']==750
assert manifest['files']['test']['sources']['skincare']==750
CONFIG=json.loads((SNAPSHOT/'train_request.json').read_text())['options']
RUN_ID='skincare5000_v2_seed42'
RUNS=BASE/'runs/skincare5000_v2'
RUNS.mkdir(parents=True,exist_ok=True)
OUTPUT=RUNS/RUN_ID
print('Nguồn train:',manifest['files']['train']['sources'])
print('Khía cạnh:',manifest['aspects'])
print('Checkpoint nguồn:',BASELINE)
print('Lưu run mới:',OUTPUT)
''')
    add('markdown','''## Kiểm tra độ dài và cấu hình
Chỉ đo train/validation bằng tokenizer checkpoint; không dùng test để chọn độ dài. Giữ effective batch 16, điều chỉnh batch vật lý khi chọn 384/512 token. Không dùng nội dung ghi chú/nhãn làm đầu vào model.
''')
    add('code', '''from transformers import AutoTokenizer
from ai.token_audit import audit_lengths,recommend_length
tokenizer=AutoTokenizer.from_pretrained(BASELINE/'tokenizer',use_fast=True,local_files_only=True)
parts={s:read_jsonl(SNAPSHOT/f'{s}.jsonl') for s in ('train','validation')}
def progress(split,done,total):
    if done==total or done%10240==0: print(f'{split}: {done}/{total}')
length_report=audit_lengths(parts,tokenizer,progress=progress)
max_length,within_budget=recommend_length(length_report)
MAX_LENGTH_OVERRIDE=None  # Chỉ đổi có chủ đích sau khi đọc báo cáo.
write_json(RUNS/f'{RUN_ID}_token_length_audit.json',length_report)
for row in length_report:
    if row['group_type']=='source':
        print(row['split'],row['group'],{k:v for k,v in row.items() if k.startswith(('p','truncated_pct'))})
assert within_budget or MAX_LENGTH_OVERRIDE in (256,384,512), '512 vẫn vượt ngân sách cắt 1%; đọc audit trước khi chọn override.'
CONFIG['max_length']=MAX_LENGTH_OVERRIDE or max_length
CONFIG['batch_size']=4 if CONFIG['max_length']<=256 else 2
CONFIG['gradient_accumulation_steps']=16//CONFIG['batch_size']
write_json(RUNS/f'{RUN_ID}_requested_config.json',{'snapshot_manifest_sha256':file_sha(SNAPSHOT/'manifest.json'),
    'init_checkpoint':str(BASELINE),'options':CONFIG,'evaluate_test_during_fit':False})
print('Cấu hình thực tế:',CONFIG)
print('Kỳ vọng 25% lượt lấy mẫu mỗi nguồn; có hoàn lại, không bảo đảm mọi review xuất hiện mỗi epoch.')
del parts
''')
    add('markdown', '''## Fine-tune — chạy ô này để bắt đầu
LR 1e-5, tối đa ba epoch, early stopping patience 2. 12.000 lượt lấy mẫu/epoch theo cấu hình đã chuẩn bị. Đây là lượt thử ban đầu. Giữ encoder và 13 đầu cũ khi khởi tạo, thêm bốn đầu skincare; trọng số có thể cập nhật khi train.

Checkpoint tốt được lưu trên Drive sau mỗi lần validation cải thiện. Không ghi đè checkpoint nguồn. Nếu RUN_ID đã tồn tại, ô train bỏ qua để không ghi đè; dùng ô khôi phục/chọn phía sau hoặc đổi RUN_ID cho một thí nghiệm mới. Không hỗ trợ resume optimizer giữa chừng trong notebook này.
''')
    add('code', '''if OUTPUT.exists():
    print('Run đã tồn tại, không train đè:',OUTPUT)
    print('Chạy ô chọn checkpoint bên dưới. Run chưa hoàn tất cần quyết định khôi phục partial riêng.')
else:
    model,tokenizer,trained_config,validation_metrics=train_encoder(
        SNAPSHOT,OUTPUT,init_checkpoint=str(BASELINE),**CONFIG)
    print('Đã kết thúc train và lưu trên Drive:',OUTPUT)
    del model,tokenizer
    import gc
    gc.collect()
    torch.cuda.empty_cache()
''')
    add('code', '''ALLOW_PARTIAL_RECOVERY=False  # True chỉ để xem checkpoint đã ghi xong của run bị ngắt, không gọi là full train.
selection=select_encoder_run(RUNS,SNAPSHOT,model_name='Qualcomm-AI-Research/BamiBERT',allow_partial=ALLOW_PARTIAL_RECOVERY)
write_json(RUNS/'selection_from_validation.json',selection)
print('Checkpoint được chọn bằng validation:',selection)
from ai.train_absa import checkpoint_dir
BEST=checkpoint_dir(selection['checkpoint'])
validation=json.loads((BEST/'validation_metrics.json').read_text())
for source,metrics in validation.get('by_source',{}).items():
    supported=[v['f1_macro'] for v in metrics.values() if v.get('support',0)>0]
    print(source, 'mean aspect joint F1:',sum(supported)/len(supported) if supported else None)
print('Metric đầy đủ:',BEST/'validation_metrics.json')
print('Test chưa được đánh giá. Model web chưa thay đổi.')
''')
    add('markdown', '''## Sau khi chạy xong
Giữ file `selection_from_validation.json`, `validation_metrics.json` và `config.json` của checkpoint được chọn để đối chiếu các nguồn/khía cạnh cũ và skincare. Đừng chỉ nhìn điểm trung bình. Việc có nhãn train được chấp nhận không chứng minh chất lượng trên dữ liệu gold độc lập.

Chưa chạy test ở notebook này. Trước báo cáo test xác nhận, cần kiểm tra lineage snapshot Colab lịch sử của baseline; gói local chưa chứng minh nó giống từng byte với bản lịch sử. Không bỏ kiểm tra exposure của workflow. Input mới và checkpoint nguồn của lượt này đã được lưu trên Drive để không mất lineage khi Colab disconnect.

Gói ZIP v1 và notebook 04 chỉ có 780 skincare; không dùng chúng cho lượt 5.000 này.
''')
    return {'nbformat':4,'nbformat_minor':5,'metadata':{'kernelspec':{'display_name':'Python 3','language':'python','name':'python3'},
        'colab':{'name':NOTEBOOK.name},'accelerator':'GPU'},'cells':cells}


def main():
    if OUT.exists() or NOTEBOOK.exists():raise FileExistsError('Preserve package revision.')
    manifest=verify_snapshot(DEST)
    assert manifest['files']['train']['sources']['skincare']==5000
    baseline=ROOT/'bamibert_source_sqrt_capped'
    files=[ROOT/'ai'/name for name in CODE_FILES]
    files += [p for folder in [DEST,baseline] for p in sorted(folder.rglob('*')) if p.is_file()]
    assert all(p.is_file() for p in files)
    OUT.mkdir(parents=True)
    contract={'snapshot_manifest_sha256':sha(DEST/'manifest.json'),'training_started':False,'test_scored':False,
        'files':{p.relative_to(ROOT).as_posix():sha(p) for p in files}}
    write_json(OUT/'bundle_contract.json',contract)
    archive=OUT/ARCHIVE_NAME
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=1) as z:
        for p in files:z.write(p,p.relative_to(ROOT).as_posix())
        z.write(OUT/'bundle_contract.json','bundle_contract.json')
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert not any('.env' in PathPart.split('/')[-1] for PathPart in z.namelist())
    archive_sha=sha(archive)
    notebook=make_notebook(archive_sha)
    write_json(NOTEBOOK,notebook)
    write_json(OUT/NOTEBOOK.name,notebook)
    write_json(OUT/'package_manifest.json',{'archive':archive.name,'archive_bytes':archive.stat().st_size,
        'archive_sha256':archive_sha,'notebook':str(NOTEBOOK.relative_to(ROOT)),
        'notebook_sha256':sha(NOTEBOOK),'snapshot_manifest_sha256':contract['snapshot_manifest_sha256'],
        'train_rows':93675,'skincare_train_rows':5000,'training_started':False,'test_scored':False})
    print(json.dumps({'archive':str(archive),'bytes':archive.stat().st_size,'notebook':str(NOTEBOOK)},ensure_ascii=False),flush=True)

if __name__=='__main__':main()
