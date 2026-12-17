"""Portable preannotation notebook for the 15k expansion; no training command."""
import ast
import json
import zipfile
from pathlib import Path
from ai.package_skincare_5000_colab import CODE_FILES
from ai.skincare_drive_delta import sha
from ai.workflow_data import write_json

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/processed/skincare_20000_candidates_20261025'
OUT=ROOT/'artifacts/skincare_20000_preannotation_20261025'
NOTEBOOK=ROOT/'notebooks/train_only/08_Preannotate_Skincare20000.ipynb'
ARCHIVE='skincare20000_candidates.zip'


def main():
    if OUT.exists() or NOTEBOOK.exists():raise FileExistsError('Preserve revisions')
    report=json.loads((DATA/'report.json').read_text(encoding='utf-8'))
    assert report['selected_new']==15000 and report['preserved_train']==5000
    OUT.mkdir(parents=True)
    files=[(ROOT/'ai'/n,'ai/'+n) for n in CODE_FILES+['skincare_teacher_draft.py']]
    files += [(DATA/name,'data/'+name) for name in ('selection_provenance.jsonl','weak_drafts_15000.jsonl','report.json')]
    contract={'files':{name:sha(p) for p,name in files},
        'base_snapshot_manifest_sha256':sha(ROOT/'data/processed/bamibert_skincare_coverage_v4_20261024/manifest.json')}
    write_json(OUT/'contract.json',contract)
    with zipfile.ZipFile(OUT/ARCHIVE,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for p,name in files:z.write(p,name)
        z.write(OUT/'contract.json','contract.json')
    digest=sha(OUT/ARCHIVE)
    cells=[]
    def add(kind,text):
        if kind=='code' and not text.startswith('%'):ast.parse(text)
        c={'cell_type':kind,'id':f'skincare20k-{len(cells):03d}','metadata':{},'source':text.splitlines(keepends=True)}
        if kind=='code':c.update(execution_count=None,outputs=[])
        cells.append(c)
    add('markdown','''# 08 — Đề xuất nhãn cho mốc 20.000 skincare
Giữ 5.000 đã có, thêm 15.000 ứng viên mới. Notebook chỉ chạy suy luận bằng checkpoint skincare của notebook 07, không fine-tune và không chấm validation/test.
Upload `skincare20000_candidates.zip` vào DACN2_ABSA_TRAIN, bật GPU rồi chạy từ trên xuống. Nhãn từ quy tắc/model đều là bản nháp, không tạo gold hay tự cho phép train. Điểm tự tin chưa hiệu chuẩn; hai cách đồng ý cũng có thể cùng sai.
''')
    add('code','%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib\n')
    setup='''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import json,os,sys,hashlib,zipfile
BASE=Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
ARCHIVE=BASE/'skincare20000_candidates.zip'
WORK=Path('/content/DACN2_SKINCARE20K_PREANNOTATE')
def file_sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
assert ARCHIVE.is_file(),f'Upload gói mới vào {ARCHIVE}; kiểm tra tài khoản mount/BASE.'
assert file_sha(ARCHIVE)=='ARCHIVE_SHA','Gói khác phiên bản hoặc upload chưa xong.'
WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
contract=json.loads((WORK/'contract.json').read_text())
for name,digest in contract['files'].items():assert file_sha(WORK/name)==digest,name
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve()==WORK/'ai/__init__.py','Restart session nếu đang dùng notebook khác.'
os.chdir(WORK)
if str(WORK) not in sys.path:sys.path.insert(0,str(WORK))
os.environ['HF_HUB_OFFLINE']='1'
'''.replace('ARCHIVE_SHA',digest)
    add('code',setup)
    add('code','''import torch
from ai.workflow_models import load_encoder
from ai.train_absa import checkpoint_dir
from ai.skincare_teacher_draft import ASPECTS,CLASSES,merge_draft
assert torch.cuda.is_available(),'Bật GPU trước khi suy luận 15.000 review.'
SOURCE_RUN=BASE/'runs/skincare5000_coverage_v4/skincare5000_coverage_v4_seed42'
CHECKPOINT=checkpoint_dir(SOURCE_RUN)
history=json.loads((SOURCE_RUN/'run.json').read_text())
assert history['snapshot_manifest_sha256']==contract['base_snapshot_manifest_sha256']
model,tokenizer,config=load_encoder(CHECKPOINT)
assert config['model']=='Qualcomm-AI-Research/BamiBERT' and config['classes']==CLASSES
assert all(a in config['aspects'] for a in ASPECTS) and config['word_segmenter']=='none'
assert config['training_complete'] is True,'Dùng run 07 đã train xong.'
model.eval()
device=next(model.parameters()).device
head_indices=[config['aspects'].index(a) for a in ASPECTS]
drafts=[json.loads(x) for x in (WORK/'data/weak_drafts_15000.jsonl').read_text(encoding='utf-8').splitlines() if x.strip()]
assert len(drafts)==len({r['text_hash'] for r in drafts})==15000
PASS_ID='teacher_coverage_v4_pass1'
OUTPUT=BASE/'annotation/skincare20000_20261025'/PASS_ID
assert not OUTPUT.exists(),f'Giữ kết quả cũ ở {OUTPUT}; đổi PASS_ID nếu muốn thử riêng.'
OUTPUT.mkdir(parents=True)
provenance={'teacher_checkpoint':str(CHECKPOINT),'teacher_classifier_sha256':file_sha(CHECKPOINT/'classifier.pt'),
    'teacher_config_sha256':file_sha(CHECKPOINT/'config.json'),'input_archive_sha256':file_sha(ARCHIVE),
    'teacher_encoder_files_sha256':{p.relative_to(CHECKPOINT).as_posix():file_sha(p) for p in (CHECKPOINT/'encoder').rglob('*') if p.is_file()},
    'rows':15000,'training_started':False,'new_rows_training_ready':False,'human_confirmed':False}
(OUTPUT/'provenance.json').write_text(json.dumps(provenance,ensure_ascii=False,indent=2))
print('Teacher:',CHECKPOINT,'GPU:',torch.cuda.get_device_name(0))
print('Lưu đề xuất, không train:',OUTPUT)
''')
    add('code','''BATCH_SIZE=32  # Giảm xuống 16 nếu GPU thiếu bộ nhớ; không thay nhãn.
REVIEW_SCORE_THRESHOLD=.90  # Ngưỡng ưu tiên rà, không phải độ chính xác được chứng minh.
pending=OUTPUT/'teacher_drafts_15000.jsonl.building'
results=[]
with pending.open('w',encoding='utf-8') as stream,torch.inference_mode():
    for start in range(0,len(drafts),BATCH_SIZE):
        batch=drafts[start:start+BATCH_SIZE]
        lengths=[len(ids) for ids in tokenizer([r['content'] for r in batch],truncation=False,padding=False)['input_ids']]
        encoded=tokenizer([r['content'] for r in batch],padding=True,truncation=True,
            max_length=config['max_length'],return_tensors='pt')
        encoded={k:v.to(device) for k,v in encoded.items()}
        probabilities=model(**encoded).float().softmax(-1)[:,head_indices,:].cpu().tolist()
        for row,probs,length in zip(batch,probabilities,lengths):
            result=merge_draft(row,dict(zip(ASPECTS,probs)),threshold=REVIEW_SCORE_THRESHOLD)
            result['teacher_checkpoint']=str(CHECKPOINT)
            result['teacher_input_token_length']=length
            result['teacher_input_truncated']=length>config['max_length']
            if result['teacher_input_truncated']:
                result['labels']={a:'uncertain' for a in ASPECTS}
                result['review_reasons'].append('teacher_only_saw_truncated_prefix')
            results.append(result);stream.write(json.dumps(result,ensure_ascii=False)+'\\n')
        done=min(start+BATCH_SIZE,len(drafts))
        if done%1024==0 or done==len(drafts):print('Đã đề xuất nhãn:',done,'/',len(drafts))
pending.rename(OUTPUT/'teacher_drafts_15000.jsonl')
assert len(results)==15000 and not any(r['eligible_for_training'] or r['gold'] or r['reviewed'] for r in results)
''')
    add('code','''from collections import Counter
import random
for n,start in enumerate(range(0,len(results),500),1):
    payload={'schema_version':1,'dataset_id':f'skincare20k-teacher-{n:02d}-20261025','taxonomy':'skincare-v1',
        'records':results[start:start+500]}
    (OUTPUT/f'draft_batch_{n:02d}.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2))
random_ids=set(random.Random(42).sample(range(len(results)),300))
priority=sorted(range(len(results)),key=lambda i:(-len(results[i]['review_reasons']),i))[:300]
sample=[results[i] for i in sorted(random_ids|set(priority))]
(OUTPUT/'review_sample.json').write_text(json.dumps({'random_sample_rows':300,'records':sample},ensure_ascii=False,indent=2))
summary={'rows':len(results),'rows_with_unresolved_cells':sum('uncertain' in r['labels'].values() for r in results),
    'review_score_threshold':REVIEW_SCORE_THRESHOLD,'teacher_batch_size':BATCH_SIZE,'teacher_max_length':config['max_length'],
    'truncated_rows':sum(r['teacher_input_truncated'] for r in results),
    'all_rows_require_review':True,'training_started':False,'new_rows_training_ready':False,
    'proposed_distribution':{a:dict(Counter(r['labels'][a] for r in results)) for a in ASPECTS},
    'limitations':'Teacher scores and rule agreement are not calibrated accuracy or human confirmation.'}
(OUTPUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
print(json.dumps(summary,ensure_ascii=False,indent=2))
print('Gửi summary.json và review_sample.json để kiểm tra trước khi chốt nhãn.')
''')
    add('markdown','''## Tiếp theo
Rà mẫu ngẫu nhiên và các bất đồng, ưu tiên lớp hiếm và bốn khía cạnh mới. Không đổi `uncertain` thành “không đề cập”. Không tự đổi `eligible_for_training`/`reviewed` chỉ vì muốn train nhanh.
Sau khi rà và xử lý lô nhãn mới, mới chốt snapshot 20.000 và chuẩn bị notebook train riêng. Nếu phiên bị ngắt, giữ thư mục .building để kiểm tra và đổi PASS_ID cho lượt mới; notebook này chưa resume suy luận tự động.
''')
    nb={'nbformat':4,'nbformat_minor':5,'metadata':{'kernelspec':{'display_name':'Python 3','language':'python','name':'python3'},
        'colab':{'name':NOTEBOOK.name},'accelerator':'GPU'},'cells':cells}
    write_json(NOTEBOOK,nb);write_json(OUT/NOTEBOOK.name,nb)
    write_json(OUT/'package_manifest.json',{'archive':ARCHIVE,'bytes':(OUT/ARCHIVE).stat().st_size,
        'archive_sha256':digest,'notebook_sha256':sha(NOTEBOOK),'rows':15000,
        'purpose':'preannotation_only','training_started':False,'new_rows_training_ready':False})
    print(json.dumps({'archive':str(OUT/ARCHIVE),'bytes':(OUT/ARCHIVE).stat().st_size,'notebook':str(NOTEBOOK)}))


if __name__=='__main__':main()
