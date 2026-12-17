"""Bundle candidates and a resumable R15 teacher pass, with no fit command."""
import ast
import json
import zipfile
from pathlib import Path
from ai.focused_repair_snapshot import sha
from ai.package_skincare_5000_colab import CODE_FILES

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/processed/skincare35000_candidates_20261027'
OUT=ROOT/'artifacts/skincare35000_preannotation_20261027'
NAME='13_Preannotate_Skincare35000.ipynb'
ARCHIVE='skincare35000_candidates.zip'


def main():
    if OUT.exists() or (ROOT/'notebooks/train_only'/NAME).exists():raise FileExistsError('Preserve published versions')
    report=json.loads((DATA/'report.json').read_text(encoding='utf-8'))
    assert report['selected_new_candidates']==15216 and report['existing_skincare_train']==19784
    OUT.mkdir()
    files=[(ROOT/'ai'/n,'ai/'+n) for n in CODE_FILES+['skincare_teacher_draft.py','skincare_preannotation_resume.py']]
    files +=[(DATA/n,'data/'+n) for n in ('selection_provenance.jsonl','weak_drafts_15216.jsonl','report.json')]
    contract={'files':{name:sha(p) for p,name in files},'candidate_rows':15216,
        'teacher_parent_manifest_sha256':'6c5e43651b499be17cc2013c438971b5a9185d0f130f66ddc72e592340864be5'}
    (OUT/'contract.json').write_text(json.dumps(contract,indent=2),encoding='utf-8')
    with zipfile.ZipFile(OUT/ARCHIVE,'w',zipfile.ZIP_DEFLATED) as z:
        for p,name in files:z.write(p,name)
        z.write(OUT/'contract.json','contract.json')
    cells=[]
    def add(kind,text):
        if kind=='code' and not text.startswith('%'):ast.parse(text)
        c={'cell_type':kind,'id':f'skin35k-{len(cells):03d}','metadata':{},'source':text.splitlines(keepends=True)}
        if kind=='code':c.update(execution_count=None,outputs=[])
        cells.append(c)
    add('markdown','''# 13 — Chuẩn bị nhãn cho mốc35.000 skincare train
Giữ19.784 review đang có, bổ sung15.216 ứng viên mới. Sau khi rà và chấp nhận mới đạt35.000; hiện chưa có thêm dòngtrain nào được chốt.
Upload ZIP và notebook này vào DACN2_ABSA_TRAIN. Mở session Colab mới, bật GPU rồi chạy lần lượt.
Chỉ suy luận R15 epoch001, không fine-tune, không chấm test hoặc thay web. Quy tắc và model đều là nhãn nháp; tất cả vẫn phải rà, không gọi là human gold.
Notebook tiếp tục từ các chunk512 câu đã hoàn thành nếu ngắt phiên: mount lại cùng tài khoản, chạy lại từ đầu với cùng PASS_ID/cấu hình. Chunk đang chạy dở được chạy lại. Đổi dữ liệu/checkpoint/cấu hình phải dùng PASS_ID mới.
''')
    add('code','%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib\n')
    add('code',f'''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import os,sys,json,hashlib,zipfile
BASE=Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
ARCHIVE=BASE/'{ARCHIVE}'
def sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
assert sha(ARCHIVE)=='{sha(OUT/ARCHIVE)}','Gói khác phiên bản hoặc chưa upload xong'
WORK=Path('/content/DACN2_SKINCARE35000_PREANNOTATE');WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
contract=json.loads((WORK/'contract.json').read_text())
for name,digest in contract['files'].items():assert sha(WORK/name)==digest,name
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve()==WORK/'ai/__init__.py','Restart session rồi chạy lại notebook này.'
sys.path.insert(0,str(WORK));os.chdir(WORK);os.environ['HF_HUB_OFFLINE']='1'
''')
    add('code','''import torch
from ai.workflow_models import load_encoder
from ai.skincare_teacher_draft import ASPECTS,CLASSES
from ai.skincare_preannotation_resume import teacher_pass
assert torch.cuda.is_available(),'Bật GPU trước khi suy luận'
SOURCE=BASE/'runs/skincare_partial_r15/skincare_partial_r15_seed42'
CHECKPOINT=SOURCE/'checkpoints/epoch_001'
assert sha(CHECKPOINT/'classifier.pt')=='f85aff9a5c97e6c859077da7f26cdbc700dc53229dda893e32c7a1f9419f1264'
history=json.loads((SOURCE/'run.json').read_text())
assert history['snapshot_manifest_sha256']==contract['teacher_parent_manifest_sha256']
model,tokenizer,config=load_encoder(CHECKPOINT)
assert config['training_complete'] is True and config['classes']==CLASSES
assert config['model']=='Qualcomm-AI-Research/BamiBERT' and config['word_segmenter']=='none'
assert all(a in config['aspects'] for a in ASPECTS)
drafts=[json.loads(x) for x in (WORK/'data/weak_drafts_15216.jsonl').read_text(encoding='utf-8').splitlines()]
assert len(drafts)==15216==len({r['text_hash'] for r in drafts})
assert not any(r['eligible_for_training'] or r['reviewed'] or r['gold'] for r in drafts)
BATCH_SIZE=32
THRESHOLD=.90  # Chỉ dùng ưu tiên rà; không phải độ chính xác được chứng minh.
PASS_ID='r15_pass1'
OUTPUT=BASE/'annotation/skincare35000_20261027'/PASS_ID
import importlib.metadata
provenance={'archive_sha256':sha(ARCHIVE),'checkpoint':str(CHECKPOINT),
    'classifier_sha256':sha(CHECKPOINT/'classifier.pt'),'config_sha256':sha(CHECKPOINT/'config.json'),
    'encoder_files_sha256':{p.relative_to(CHECKPOINT).as_posix():sha(p) for p in (CHECKPOINT/'encoder').rglob('*') if p.is_file()},
    'input_sha256':sha(WORK/'data/weak_drafts_15216.jsonl'),'batch_size':BATCH_SIZE,'threshold':THRESHOLD,
    'chunk_size':512,'max_length':config['max_length'],'versions':{n:importlib.metadata.version(n) for n in ('torch','transformers')},
    'inference_dtype':'float32','rows':15216,'training_started':False,'new_rows_training_ready':False}
print('Teacher:',CHECKPOINT,'; lưu:',OUTPUT)
print('Tất cả ứng viên cần rà; không có lệnh train trong notebook này.')
''')
    add('code','''summary=teacher_pass(model,tokenizer,config,drafts,OUTPUT,provenance,batch_size=BATCH_SIZE,threshold=THRESHOLD)
print(json.dumps(summary,ensure_ascii=False,indent=2))
print('Kết quả:',OUTPUT)
print('Đọc summary.json và review_sample.json trước khi xử lý tiếp các batch. Chưa train thêm.')
''')
    add('markdown','''## Tiếp theo
Có31 batch500câu (batch cuối216), cùng mẫu ngẫu nhiên300 và mẫu ưu tiên tối đa300; hai mẫu có thể giao nhau và ID được ghi riêng.
Rà nội dung, nguồn nhãn, phủ định và khác sản phẩm; không đổi uncertain thành absence hay tự bật reviewed/eligible chỉ để đủ35k.
Khi chấp nhận đủ review sạch mới đóng snapshottrain riêng; giữ nguyên các nguồn cũ/validation/test. Nếu có câu phải loại, tuyển câu thay thế để đạt mốc; sau35k mới tuyển thêm15k cho50k.
''')
    notebook={'nbformat':4,'nbformat_minor':5,'metadata':{'kernelspec':{'name':'python3','display_name':'Python 3','language':'python'},'accelerator':'GPU'},'cells':cells}
    for p in (OUT/NAME,ROOT/'notebooks/train_only'/NAME):p.write_text(json.dumps(notebook,ensure_ascii=False,indent=2),encoding='utf-8')
    (OUT/'package_manifest.json').write_text(json.dumps({'archive':ARCHIVE,'bytes':(OUT/ARCHIVE).stat().st_size,
        'archive_sha256':sha(OUT/ARCHIVE),'notebook':NAME,'notebook_sha256':sha(OUT/NAME),
        'candidate_rows':15216,'existing_train':19784,'target':35000,'training_started':False,'accepted_new_train_rows':0},indent=2),encoding='utf-8')
    print('Prepared:',OUT/NAME,OUT/ARCHIVE)


if __name__=='__main__':main()
