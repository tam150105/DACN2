"""Colab delta package: reuse existing data and warm-start run 2, no local fit."""
import ast
import json
import zipfile
from pathlib import Path
from ai.package_skincare_5000_colab import CODE_FILES
from ai.skincare_partial_snapshot import sha
from ai.workflow_data import write_json,verify_snapshot

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/skincare_partial_colab_20261025'
DATA=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
NOTEBOOK=ROOT/'notebooks/train_only/09_Train_Skincare_Partial_R15.ipynb'
ARCHIVE='skincare_partial_r15_drive_delta.zip'

def main():
    if (OUT/ARCHIVE).exists() or NOTEBOOK.exists():raise FileExistsError('Preserve delivered packages')
    manifest=verify_snapshot(DATA)
    files=[(ROOT/'ai'/name,'ai/'+name) for name in CODE_FILES+['skincare_partial_snapshot.py']]
    files += [(p,p.relative_to(OUT).as_posix()) for p in (OUT/'delta').iterdir() if p.is_file()]
    contract={'files':{name:sha(path) for path,name in files},'snapshot_manifest_sha256':sha(DATA/'manifest.json'),
        'parent_manifest_sha256':json.loads((OUT/'delta/assembly_contract.json').read_text(encoding='utf-8'))['parent_manifest_sha256']}
    write_json(OUT/'package_contract.json',contract)
    with zipfile.ZipFile(OUT/ARCHIVE,'w',zipfile.ZIP_DEFLATED) as z:
        for path,name in files:z.write(path,name)
        z.write(OUT/'package_contract.json','package_contract.json')
    archive_sha=sha(OUT/ARCHIVE)
    cells=[]
    def add(kind,source):
        if kind=='code' and not source.startswith('%'):ast.parse(source)
        c={'cell_type':kind,'id':f'partial-r15-{len(cells):03d}','metadata':{},'source':source.splitlines(keepends=True)}
        if kind=='code':c.update(execution_count=None,outputs=[])
        cells.append(c)
    add('markdown','''# 09 — Train thử skincare nhãn một phần từ coverage run 2
Chỉ upload `skincare_partial_r15_drive_delta.zip` và notebook này vào `DACN2_ABSA_TRAIN`.
Gói chỉ có dữ liệu skincare mới, code và thông tin kiểm tra; tái sử dụng snapshot 07 và checkpoint coverage run 2 trên Drive.
Đây là **thử nghiệm với nhãn yếu**, không phải gold. Giữ unknown = -100; các đầu ngoài skincare không có giám sát.
Validation/test không chia lại. Không chấm test hoặc đổi model web. Bật GPU rồi chạy từng ô từ trên xuống.
Trọng số được học tiếp; optimizer/scheduler khởi tạo mới, không resume nguyên trạng job cũ.
''')
    add('code','%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib\n')
    add('code',f'''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import os,sys,json,hashlib,zipfile
BASE=Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
ARCHIVE=BASE/'{ARCHIVE}'
WORK=Path('/content/DACN2_SKINCARE_PARTIAL_R15')
def file_sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
assert ARCHIVE.is_file(),f'Upload ZIP vào {{ARCHIVE}}; kiểm tra BASE và tài khoản Drive.'
assert file_sha(ARCHIVE)=='{archive_sha}','Gói khác phiên bản hoặc upload chưa xong.'
WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
contract=json.loads((WORK/'package_contract.json').read_text())
for name,digest in contract['files'].items():assert file_sha(WORK/name)==digest,name
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve()==WORK/'ai/__init__.py','Restart session nếu đang dùng code notebook khác.'
os.chdir(WORK)
if str(WORK) not in sys.path:sys.path.insert(0,str(WORK))
os.environ['HF_HUB_OFFLINE']='1'
from ai.skincare_partial_snapshot import assemble
from ai.workflow_data import verify_snapshot,read_jsonl,write_json
from ai.train_absa import checkpoint_dir
PARENT=BASE/'snapshots/bamibert_skincare_coverage_v4_20261024'
SOURCE_RUN=BASE/'runs/skincare5000_coverage_v4/skincare5000_coverage_v4_seed42'
assert file_sha(PARENT/'manifest.json')==contract['parent_manifest_sha256']
source_history=json.loads((SOURCE_RUN/'run.json').read_text())
assert source_history['snapshot_manifest_sha256']==contract['parent_manifest_sha256'],'Run 2 không gắn với snapshot 07 này.'
assert source_history['smoke'] is False
CHECKPOINT=checkpoint_dir(SOURCE_RUN)
source_config=json.loads((CHECKPOINT/'config.json').read_text())
assert source_config['model']=='Qualcomm-AI-Research/BamiBERT'
assert source_config['training_complete'] is True,'Chỉ lấy run 2 đã hoàn thành.'
assert source_config['word_segmenter']=='none'
SNAPSHOT=BASE/'snapshots/bamibert_skincare_partial_r15_20261025'
assemble(PARENT,WORK/'delta',SNAPSHOT)
manifest=verify_snapshot(SNAPSHOT)
assert file_sha(SNAPSHOT/'manifest.json')==contract['snapshot_manifest_sha256']
assert source_config['aspects']==manifest['aspects'] and source_config['classes']==manifest['classes']
for split in ('validation','test'):assert file_sha(SNAPSHOT/f'{{split}}.jsonl')==file_sha(PARENT/f'{{split}}.jsonl')
print('Warm start từ:',CHECKPOINT)
print('Nguồn train:',manifest['files']['train']['sources'])
print('Snapshot mới:',SNAPSHOT)
''')
    add('code','''import torch
assert torch.cuda.is_available(),'Bật GPU trong Runtime → Change runtime type.'
print('GPU:',torch.cuda.get_device_name(0))
from ai.workflow_models import train_encoder,select_encoder_run
CONFIG=json.loads((SNAPSHOT/'train_request.json').read_text())['options']
RUNS=BASE/'runs/skincare_partial_r15'
RUN_ID='skincare_partial_r15_seed42'
OUTPUT=RUNS/RUN_ID
RUNS.mkdir(exist_ok=True,parents=True)
parent_metrics_file=CHECKPOINT/'validation_metrics.json'
assert parent_metrics_file.is_file(),'Thiếu metric validation run 2; kiểm tra đúng checkpoint.'
parent_metrics=json.loads(parent_metrics_file.read_text())
write_json(RUNS/f'{RUN_ID}_initialization.json',{
    'source_run':str(SOURCE_RUN),'checkpoint':str(CHECKPOINT),
    'source_run_sha256':file_sha(SOURCE_RUN/'run.json'),
    'classifier_sha256':file_sha(CHECKPOINT/'classifier.pt'),
    'config_sha256':file_sha(CHECKPOINT/'config.json'),
    'snapshot_manifest_sha256':file_sha(SNAPSHOT/'manifest.json'),
    'optimizer_reset':True,'human_gold':False})
print('Cấu hình chuẩn bị:',CONFIG)
print('Mỗi epoch:',CONFIG['epoch_samples'],'lượt; mỗi nguồn',CONFIG['epoch_samples']//4,'lượt.')
''')
    add('markdown','''## Kiểm tra đầu vào trước train
Audit độ dài chỉ đọc train/validation. Mặc định max_length 256, batch 4, tích lũy 4 → batch hiệu dụng 16.
Giữ max_length bằng run 2 để so sánh; nếu cắt trên 1% review train, ô này dừng để xem báo cáo.
Giảm batch xuống 2 và tăng tích lũy lên 8 nếu gặp OOM; không sửa nhãn/test.
''')
    add('code','''from transformers import AutoTokenizer
from ai.token_audit import audit_lengths
tokenizer=AutoTokenizer.from_pretrained(CHECKPOINT/'tokenizer',use_fast=True,local_files_only=True)
parts={s:read_jsonl(SNAPSHOT/f'{s}.jsonl') for s in ('train','validation')}
def progress(split,done,total):
    if done==total or done%10240==0:print(f'{split}: {done}/{total}')
length_report=audit_lengths(parts,tokenizer,progress=progress)
write_json(RUNS/f'{RUN_ID}_token_length_audit.json',length_report)
for r in length_report:
    if r['group_type']=='source':print(r['split'],r['group'],r['truncated_pct_256'])
assert all(r['truncated_pct_256']<=1 for r in length_report if r['group_type']=='source' and r['split']=='train'),'Đọc audit cắt chuỗi trước khi chọn cấu hình khác.'
assert any(-100 in r['labels'] for r in parts['train'] if r['source']=='skincare')
assert all(any(y!=-100 for y in r['labels']) for r in parts['train'])
del parts,tokenizer
write_json(RUNS/f'{RUN_ID}_requested_config.json',{'options':CONFIG,'init_checkpoint':str(CHECKPOINT),'evaluate_test':False})
''')
    add('markdown','''## Bắt đầu lượt train thử
Chạy ô dưới để bắt đầu: LR 5e-6, tối đa 2 epoch, early stopping patience 1.
Mỗi skincare được lấy một lần/epoch; mỗi nguồn cũ có cùng số lượt replay, do đó nguồn ít hơn sẽ lặp.
Không đọc metric test. Run lưu riêng, không ghi đè coverage run 2.
''')
    add('code','''if OUTPUT.exists():
    print('Run đã tồn tại, không train đè:',OUTPUT)
    print('Chỉ chọn checkpoint đã hoàn tất ở ô sau; muốn lượt khác thì đổi RUN_ID.')
else:
    model,tokenizer,trained_config,validation_metrics=train_encoder(
        SNAPSHOT,OUTPUT,init_checkpoint=str(CHECKPOINT),**CONFIG)
    del model,tokenizer
    import gc
    gc.collect();torch.cuda.empty_cache()
    print('Đã lưu run trên Drive:',OUTPUT)
''')
    add('code','''selection=select_encoder_run(RUNS,SNAPSHOT,model_name='Qualcomm-AI-Research/BamiBERT',allow_partial=False)
write_json(RUNS/'selection_from_validation.json',selection)
BEST=checkpoint_dir(selection['checkpoint'])
metrics=json.loads((BEST/'validation_metrics.json').read_text())
def source_score(m,source):
    values=[d['f1_macro'] for d in m.get('by_source',{}).get(source,{}).values() if d.get('support',0)>0]
    return sum(values)/len(values) if values else None
comparison={}
for source in ('fashionreviews','lipstick','vicloabsa','skincare'):
    before,after=source_score(parent_metrics,source),source_score(metrics,source)
    comparison[source]={'before':before,'after':after,'delta':None if before is None or after is None else after-before}
    print(source,comparison[source])
print('Chi tiết skincare:')
for aspect,d in metrics.get('by_source',{}).get('skincare',{}).items():
    if d.get('support',0)>0:print(aspect,'F1:',d['f1_macro'],'classes:',d['class_support'])
regressions=[]
for source in ('fashionreviews','lipstick','vicloabsa'):
    delta=comparison[source]['delta']
    if delta is None or delta < -0.01:regressions.append(source)
    for aspect,d in metrics.get('by_source',{}).get(source,{}).items():
        old=parent_metrics.get('by_source',{}).get(source,{}).get(aspect,{})
        if d.get('support',0)>=30 and old.get('support',0)>=30 and d['f1_macro']-old['f1_macro'] < -0.02:
            regressions.append(source+':'+aspect)
skin_delta=comparison['skincare']['delta']
report={'comparison':comparison,'legacy_regression_flags':regressions,
    'skincare_improved':skin_delta is not None and skin_delta>0,
    'test_evaluated':False,'web_model_changed':False,'independent_human_gold':False,
    'interpretation':'Exploratory validation on unchanged AI-reviewed holdout; flags are operational, not statistical significance.'}
write_json(RUNS/f'{RUN_ID}_validation_comparison.json',report)
print('Cờ suy giảm nguồn/khía cạnh cũ:',regressions)
print('Chưa chấm test, chưa thay model web. Gửi validation_comparison.json và validation_metrics.json để phân tích.')
''')
    nb={'nbformat':4,'nbformat_minor':5,'metadata':{'kernelspec':{'display_name':'Python 3','language':'python','name':'python3'},'colab':{'name':NOTEBOOK.name},'accelerator':'GPU'},'cells':cells}
    write_json(NOTEBOOK,nb);write_json(OUT/NOTEBOOK.name,nb)
    write_json(OUT/'package_manifest.json',{'archive':ARCHIVE,'archive_sha256':archive_sha,'bytes':(OUT/ARCHIVE).stat().st_size,
        'notebook':NOTEBOOK.name,'notebook_sha256':sha(NOTEBOOK),'parent_reuse':True,'model_weights_in_archive':False,
        'training_started':False,'exploratory_weak_partial_labels':True,'snapshot_manifest_sha256':sha(DATA/'manifest.json')})
    print('Prepared:',OUT/ARCHIVE,NOTEBOOK)

if __name__=='__main__':main()
