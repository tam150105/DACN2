"""Package leak-screened candidates and a resumable inference-only notebook."""
import ast
import hashlib
import json
import random
import zipfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/skincare35k_delta_20261108'
PUBLIC=ROOT/'frontend/public/annotation/skincare35delta-20261108'

def sha(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def main():
    report=json.loads((OUT/'selection_report.json').read_text(encoding='utf-8'))
    drafts=[json.loads(x) for x in (OUT/'weak_drafts_10650.jsonl').read_text(encoding='utf-8').splitlines()]
    assert len(drafts)==10650 and report['new_training_rows_accepted']==0
    PUBLIC.mkdir(parents=True,exist_ok=True)
    for n,start in enumerate(range(0,len(drafts),500),1):
        rows=drafts[start:start+500];ident=f'skincare35delta-{n:02d}-20261108'
        base={'schema_version':1,'dataset_id':ident,'taxonomy':'skincare-v1'}
        data=[{k:r[k] for k in ('pilot_id','content','text_hash','product_name','group')} for r in rows]
        proposed=[{**r,'rule_evidence':r['evidence'],
                   'evidence':json.dumps(r['evidence'],ensure_ascii=False)[:19000],
                   'label_origin':'ai_draft','reviewed':False,'reviewer':'',
                   'notes':('Đã rà riêng hai khía cạnh da; các mục khác vẫn là nháp.'
                            if r.get('assistant_reviewed_aspects') else 'Nháp quy tắc, chưa được rà/duyệt.')} for r in rows]
        for name,rs in [('data',data),('draft',proposed)]:
            (PUBLIC/f'{name}_{n:02d}.json').write_text(json.dumps({**base,'records':rs},ensure_ascii=False),encoding='utf-8')
    sample=random.Random(42).sample(drafts,100)
    (OUT/'check_100_rule_drafts.json').write_text(json.dumps({'records':sample},ensure_ascii=False,indent=2),encoding='utf-8')
    files={f'ai/{p.name}':p for p in (ROOT/'ai').glob('*.py')}
    files['data/weak_drafts_10650.jsonl']=OUT/'weak_drafts_10650.jsonl'
    files['data/selection_report.json']=OUT/'selection_report.json'
    # Carry the corrected parent too: future Colab merging must not silently
    # fall back to the older train file before the neutral-cell corrections.
    parent=ROOT/'data/processed/bamibert_skincare_neutral_review_20261108'
    for name in ('manifest.json','train.jsonl','validation.jsonl','test.jsonl'):
        files[f'data/processed/{parent.name}/{name}']=parent/name
    for name in ('selection_report.json','selection_provenance.jsonl',
                 'assistant_target_audit_100.json','replacement_report.json'):
        if (OUT/name).is_file():files[f'artifacts/{OUT.name}/{name}']=OUT/name
    contract={'files':{n:sha(p) for n,p in files.items()},'candidate_rows':10650,
              'parent_manifest_sha256':report['parent_manifest_sha256']}
    archive=OUT/'skincare35k_delta_10650_20261108.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for name,p in files.items():z.write(p,name)
        z.writestr('contract.json',json.dumps(contract))
    cells=[]
    def add(kind,s):
        if kind=='code' and not s.startswith('%'):ast.parse(s)
        c={'cell_type':kind,'id':f'delta35k-{len(cells)}','metadata':{},'source':s.splitlines(keepends=True)}
        if kind=='code':c.update(execution_count=None,outputs=[])
        cells.append(c)
    add('markdown','''# Bổ sung 10.650 ứng viên để đạt 35.000 skincare train
Giữ 24.350 skincare hiện tại đã sửa nhãn. Đây là notebook **đề xuất nhãn**, chưa train.
Upload ZIP đi kèm vào thư mục DACN2_ABSA_TRAIN. Dùng checkpoint low_lr epoch002 đã chọn,
không dùng checkpoint ban đầu hay một model ngẫu nhiên. Lưu từng chunk để tiếp tục khi ngắt.
Mọi nhãn đầu ra vẫn là silver nháp; không tự đánh dấu human_confirmed hoặc eligible_for_training.
ZIP kèm snapshot gốc đã sửa nhãn trung lập, để bước gộp sau không dùng nhầm dữ liệu cũ.
''')
    add('code','%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib\n')
    add('code',f'''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import sys, os, json, hashlib, zipfile
def sha(p):
    with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
folder_id='1STNP3MKTpGGej6xfSzOLt-vqIWOjVWrL'
choices=[Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN'),
    Path('/content/drive/.shortcut-targets-by-id')/folder_id/'DACN2_ABSA_TRAIN']
BASE=next((p for p in choices if (p/'{archive.name}').is_file()),None)
assert BASE is not None,'Chưa thấy ZIP: thêm shortcut thư mục được chia sẻ vào MyDrive hoặc sửa BASE.'
ARCHIVE=BASE/'{archive.name}'
assert sha(ARCHIVE)=='{sha(archive)}','Sai phiên bản ZIP hoặc upload chưa hoàn tất.'
WORK=Path('/content/DACN2_SKINCARE35_DELTA_20261108');WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
contract=json.loads((WORK/'contract.json').read_text())
for n,h in contract['files'].items():assert sha(WORK/n)==h,n
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve()==WORK/'ai/__init__.py','Restart runtime trước khi đổi bộ code.'
sys.path.insert(0,str(WORK));os.chdir(WORK)
''')
    add('code','''import torch
from ai.workflow_models import load_encoder
from ai.skincare_preannotation_resume import run_chunks, atomic_json
from ai.skincare_teacher_draft import ASPECTS, CLASSES, merge_draft
assert torch.cuda.is_available(),'Bật GPU trước khi chạy.'
CHECKPOINT=BASE/'runs/skincare_manual5000_fullcoverage_v3_20261106/low_lr3e6_e3_retry2_v4_seed42/checkpoints/epoch_002'
assert (CHECKPOINT/'classifier.pt').is_file(),f'Thiếu checkpoint: {CHECKPOINT}'
model,tokenizer,config=load_encoder(CHECKPOINT)
assert config['classes']==CLASSES and all(a in config['aspects'] for a in ASPECTS)
model.eval()
drafts=[json.loads(x) for x in (WORK/'data/weak_drafts_10650.jsonl').read_text(encoding='utf-8').splitlines()]
assert len(drafts)==10650==len({r['text_hash'] for r in drafts})
BATCH_SIZE=32
THRESHOLD=.90  # Dùng xếp ưu tiên rà, không phải độ chính xác đã hiệu chỉnh.
OUTPUT=BASE/'annotation/skincare35delta_20261108/selected_epoch2_pass1'
inference_contract={'input_sha256':sha(WORK/'data/weak_drafts_10650.jsonl'),
    'classifier_sha256':sha(CHECKPOINT/'classifier.pt'),
    'config_sha256':sha(CHECKPOINT/'config.json'),
    'checkpoint':str(CHECKPOINT),'batch_size':BATCH_SIZE,'threshold':THRESHOLD,
    'max_length':config['max_length'],'classes':config['classes'],'aspects':config['aspects']}
indices=[config['aspects'].index(a) for a in ASPECTS]
device=next(model.parameters()).device
def predict(rows):
    result=[]
    with torch.inference_mode():
        for start in range(0,len(rows),BATCH_SIZE):
            part=rows[start:start+BATCH_SIZE];texts=[r['content'] for r in part]
            lengths=[len(x) for x in tokenizer(texts,truncation=False,padding=False)['input_ids']]
            enc=tokenizer(texts,truncation=True,padding=True,max_length=config['max_length'],return_tensors='pt')
            probs=model(**{k:v.to(device) for k,v in enc.items()}).float().softmax(-1)[:,indices,:].cpu().tolist()
            for r,p,length in zip(part,probs,lengths):
                out=merge_draft(r,dict(zip(ASPECTS,p)),threshold=THRESHOLD)
                out['teacher_input_truncated']=length>config['max_length']
                if out['teacher_input_truncated']:
                    out['labels']={a:'uncertain' for a in ASPECTS}
                    out['review_reasons'].append('truncated_prefix')
                for aspect in r.get('assistant_reviewed_aspects',[]):
                    out['labels'][aspect]=r['labels'][aspect]
                out['assistant_reviewed_aspects']=r.get('assistant_reviewed_aspects',[])
                result.append(out)
    return result
results=run_chunks(drafts,OUTPUT,inference_contract,predict,chunk_size=512)
''')
    add('code','''from collections import Counter
import random
for n,start in enumerate(range(0,len(results),500),1):
    web_rows=[{**r,'label_origin':'ai_draft','reviewed':False,'reviewer':'',
        'rule_evidence':r['evidence'],
        'evidence':json.dumps(r['evidence'],ensure_ascii=False)[:19000],
        'notes':'Nháp model/quy tắc; giữ các quyết định hai khía cạnh đã được rà mẫu.'}
        for r in results[start:start+500]]
    atomic_json(OUTPUT/f'draft_batch_{n:02d}.json',{'schema_version':1,
        'dataset_id':f'skincare35delta-{n:02d}-20261108','taxonomy':'skincare-v1',
        'records':web_rows})
sample=random.Random(42).sample(results,100)
atomic_json(OUTPUT/'review_sample_100.json',{'records':sample})
summary={'candidate_rows':len(results),'existing_skincare_train':24350,'target_after_acceptance':35000,
    'accepted_new_train_rows':0,'training_started':False,'new_rows_training_ready':False,
    'rows_with_uncertain_cells':sum('uncertain' in r['labels'].values() for r in results),
    'truncated_rows':sum(r['teacher_input_truncated'] for r in results),
    'proposed_distribution':{a:dict(Counter(r['labels'][a] for r in results)) for a in ASPECTS},
    'note':'Teacher/rule proposals, not human gold. Review before merging.'}
atomic_json(OUTPUT/'summary.json',summary)
print(json.dumps(summary,ensure_ascii=False,indent=2))
print('Kết quả:',OUTPUT)
''')
    notebook={'nbformat':4,'nbformat_minor':5,'metadata':{'accelerator':'GPU',
              'kernelspec':{'name':'python3','display_name':'Python 3'}},'cells':cells}
    name='18_Preannotate_Skincare35k_Delta10650.ipynb'
    for p in (OUT/name,ROOT/'notebooks/train_only'/name):
        p.write_text(json.dumps(notebook,ensure_ascii=False,indent=2),encoding='utf-8')
    (OUT/'package_manifest.json').write_text(json.dumps({'archive':archive.name,'sha256':sha(archive),
        'notebook':name,'candidate_rows':10650},indent=2),encoding='utf-8')
    print('Packaged 10650 candidates, 22 web batches, resumable inference notebook.')

if __name__=='__main__':main()
