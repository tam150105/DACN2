"""Create a portable, checksummed first experiment; never starts a training job."""
import json
import zipfile
from pathlib import Path
from ai.build_skincare_training_snapshot import DEST, ROOT
from ai.workflow_data import verify_snapshot, write_json
from ai.prepare_skincare_v2_stage import sha

OUT=ROOT/'artifacts/skincare_training_v1_20261023'

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    archive=OUT/'skincare_experiment_v1.zip'
    if archive.exists():raise FileExistsError(archive)
    verify_snapshot(DEST)
    baseline=ROOT/'bamibert_source_sqrt_capped'
    config={'model_name':'Qualcomm-AI-Research/BamiBERT','epochs':3,'batch_size':4,
        'gradient_accumulation_steps':4,'learning_rate':1e-5,'max_length':256,
        'epoch_samples':12000,'patience':2,'seed':42,'gradient_checkpointing':True,
        'class_balance':'source_sqrt_capped','weight_decay':0.01,'warmup_ratio':0.1,'max_grad_norm':1.0,
        'smoke':False}
    file_hashes={str(p.relative_to(ROOT)):sha(p) for p in baseline.rglob('*') if p.is_file()}
    write_json(OUT/'train_config.json',config)
    write_json(OUT/'baseline_hashes.json',file_hashes)
    cells=[]
    def cell(kind,source):
        c={'cell_type':kind,'metadata':{},'source':source.splitlines(keepends=True)}
        if kind=='code':c.update(execution_count=None,outputs=[])
        cells.append(c)
    cell('markdown', '''# BamiBERT + skincare: lượt thử đầu tiên
Chuyển Runtime sang GPU. Upload `skincare_experiment_v1.zip` vào thư mục `DACN2_ABSA_TRAIN` trên Google Drive.
Gói chứa mã nguồn, checkpoint gốc và snapshot đã khóa. Notebook chỉ train/chọn checkpoint bằng validation, không dự đoán hoặc hiển thị nhãn test.
780 skincare là tập development được đưa vào train cùng dữ liệu cũ. Validation/test skincare do AI rà, chưa phải gold độc lập; đánh giá trên sản phẩm đã xuất hiện và các review ít mơ hồ.
''')
    cell('code','%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib\n')
    cell('code', '''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import zipfile, os, sys, json, hashlib
BASE = Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
ARCHIVE = BASE / 'skincare_experiment_v1.zip'
WORK = Path('/content/skincare_experiment_v1')
WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
os.chdir(WORK)
sys.path.insert(0,str(WORK))
import torch
assert torch.cuda.is_available(), 'Bật GPU trong Runtime trước khi train.'
print(torch.cuda.get_device_name())
''')
    cell('code', '''from ai.workflow_data import verify_snapshot, digest, read_jsonl
from ai.workflow_models import train_encoder, select_encoder_run
SNAPSHOT = WORK / 'data/processed/bamibert_skincare_mixed_v1_20261023'
BASELINE = WORK / 'bamibert_source_sqrt_capped'
MANIFEST = verify_snapshot(SNAPSHOT)
assert digest(SNAPSHOT/'manifest.json') == json.loads((WORK/'package_contract.json').read_text())['snapshot_manifest_sha256']
for filename, expected in json.loads((WORK/'baseline_hashes.json').read_text()).items():
    assert digest(WORK/filename)==expected, filename
print('Rows:',{s:f['rows'] for s,f in MANIFEST['files'].items()})
print('Train sources:',MANIFEST['files']['train']['sources'])
CONFIG = json.loads((WORK/'train_config.json').read_text())
print(CONFIG)
''')
    cell('markdown', '''## Train
12.000 lượt lấy mẫu mỗi epoch, lấy có hoàn lại và cân bằng bốn nguồn: kỳ vọng 3.000 lượt/nguồn/epoch. Không bảo đảm mỗi review cũ đều xuất hiện.
Giữ effective batch 16. Đây là cấu hình thử ban đầu, chưa chứng minh tối ưu. Không thay cấu hình dựa trên test.
Đổi RUN_ID nếu cần thí nghiệm mới; không ghi đè checkpoint cũ. Checkpoint được lưu trên Drive.
''')
    cell('code', '''RUN_ID = 'skincare_mixed_v1_seed42'
RUNS = BASE/'runs/skincare_mixed_v1'
RUNS.mkdir(parents=True,exist_ok=True)
OUTPUT = RUNS/RUN_ID
assert not OUTPUT.exists(), 'Run đã tồn tại; dùng tên mới hoặc xem checkpoint đã lưu.'
result = train_encoder(SNAPSHOT, OUTPUT, init_checkpoint=str(BASELINE), **CONFIG)
print(result)
''')
    cell('code', '''selection = select_encoder_run(RUNS,SNAPSHOT,model_name='Qualcomm-AI-Research/BamiBERT')
print('Chọn bằng validation:',selection)
# Xem từng ngành/khía cạnh trong validation_metrics.json của checkpoint được chọn.
# Chưa mở test. Xác minh snapshot lịch sử của baseline từ Colab trước báo cáo test xác nhận.
''')
    cell('markdown', '''## Sau khi train
Đối chiếu validation theo từng nguồn, từng khía cạnh và lớp cảm xúc. Mục tiêu đề xuất: nguồn cũ giảm không quá 0,01 F1 tuyệt đối; khía cạnh quan trọng đủ mẫu giảm không quá 0,02. Chưa có điểm baseline trên validation skincare nên không khẳng định cải thiện trước khi đo.
Test vẫn niêm phong. Workflow kiểm tra lịch sử parent checkpoint và từ chối khi snapshot gốc không còn truy xuất được. Bản baseline hiện tham chiếu snapshot Colab cũ chưa được byte-verify với bản local; cần khôi phục/đối chiếu lịch sử đó trước lượt test xác nhận. Không bỏ kiểm tra này để tạo điểm đẹp.
Không triển khai checkpoint mới vào backend trước kiểm tra chất lượng. Nhãn tự động và bộ hard-case cách ly vẫn lưu riêng.
''')
    notebook={'nbformat':4,'nbformat_minor':5,'metadata':{'kernelspec':{'display_name':'Python 3','language':'python','name':'python3'}},'cells':cells}
    for i,c in enumerate(cells):c['id']=f'skincare-{i:03d}'
    path=ROOT/'notebooks/train_only/04_Train_BamiBERT_Skincare.ipynb'
    write_json(path,notebook)
    write_json(OUT/'package_contract.json',{'snapshot_manifest_sha256':sha(DEST/'manifest.json'),
        'test_status':'sealed_not_scored','baseline_history_verified':False,'training_started':False})
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=1) as z:
        for p in sorted((ROOT/'ai').glob('*.py')):z.write(p,p.relative_to(ROOT).as_posix())
        for folder in [DEST,baseline]:
            for p in sorted(folder.rglob('*')):
                if p.is_file():z.write(p,p.relative_to(ROOT).as_posix())
        for name in ['train_config.json','baseline_hashes.json','package_contract.json']:
            z.write(OUT/name,name)
        z.write(path,'04_Train_BamiBERT_Skincare.ipynb')
    with zipfile.ZipFile(archive) as z:assert z.testzip() is None
    write_json(OUT/'package_manifest.json',{'file':archive.name,'bytes':archive.stat().st_size,
        'sha256':sha(archive),'notebook_sha256':sha(path),'training_started':False,'test_scored':False})
    print(json.dumps({'package':str(archive),'bytes':archive.stat().st_size,'notebook':str(path)}))

if __name__=='__main__':main()
