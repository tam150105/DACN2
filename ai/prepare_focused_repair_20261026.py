"""Second direct-read audit and snapshot/package preparation; no model fitting."""
import ast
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
AUDIT=ROOT/'artifacts/focused_train_audit_20261026'
PARENT=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
DEST=ROOT/'data/processed/bamibert_focused_repair_20261026'
OUT=ROOT/'artifacts/focused_repair_colab_20261026'
GUIDE=ROOT/'docs/ABSA_FOCUSED_BOUNDARIES_20261026.md'
D='''0|2|Thông báo đã nhận hàng không có nhận xét tốc độ, thuộc neutral theo quy tắc giao nhận.
1|1|Giao lâu hơn hai tuần là lời chê rõ.
2|2|Đúng đủ và nêu ngày không có phàn nàn rõ, giữ neutral.
3|3|Giao hàng nhanh explicit.
4|2|Hài lòng màu son sau nhận không tự tạo shipping positive, nhưng có thông báo giao nhận.
5|1|Giao lâu được kể, nguyên nhân dịch/quốc tế không tự xóa lời chê.
6|3|Giao hàng nhanh explicit.
7|2|Nhận được, đúng hình là mô tả kết quả, không có khen tốc độ riêng.
8|2|Giao đúng hàng explicit, không phải absence.
9|1|Giao hơi chậm, phần sản phẩm tuyệt vời thuộc đầu khác.
10|2|Đúng màu/mẫu; quà và lời khen son không tự biến thành shipping positive.
11|3|Nhanh hơn nghĩ explicit.
12|2|Shop giao đúng màu, có đề cập giao nhận trung lập.
13|1|Thời gian hơi lâu là đánh giá bất lợi, giao đúng không xóa.
14|2|Đúng hàng là trung lập, khen đóng gói không lan cảm xúc.
15|3|Có giao nhanh explicit, không chỉ giao đủ.
16|0|Lâu nói thời gian để son trên môi, không phải giao hàng.
17|1|Giao hơi lâu thôi vẫn là lời chê nhẹ, không có chấp nhận tốc độ rõ.
18|2|Hơi lâu nhưng ko sao, về kịp dịp mong muốn, chấp nhận rõ.
19|2|Chậm một chút nhưng không sao là chấp nhận rõ, không đủ positive.
20|0|Lâu nay nói sự nổi tiếng màu son, không có shipping.
21|2|Giao lâu nhưng không sao là thái độ chấp nhận rõ.
22|2|Giao hơi lâu nhưng không sao, giữ neutral.
23|3|Thời gian giao nhanh explicit.
24|-100|Chậm nhưng shipper vui tính là hai cực cùng đầu, mask mixed.
25|-100|Giao lâu và shipper thân thiện, không ép neutral cho mixed.
26|3|Giao khá nhanh rõ.
27|1|Giao hơi lâu, lời khen son không thay sắc thái shipping.
28|-100|Hơi lâu nhưng khen anh shipper nhiệt tình, hai sắc thái cùng đầu.
29|3|Giao cũng nhanh rõ.
30|1|Không nhanh lắm là chê nhẹ; giao đủ và quà không xóa nhận xét.
31|2|Giao bình thường không quá nhanh/chậm là neutral explicit.
32|0|Nhanh trôi nói độ bền son, không phải giao hàng; regex tuyển nhầm.
33|3|Giao nhanh explicit, kén da không ảnh hưởng đầu shipping.
34|3|Shop giao nhanh explicit bị old0 bỏ sót.
35|3|Giao nhanh explicit.
36|3|Dịch nhưng vẫn giao nhanh là khen rõ bị old0 bỏ sót.
37|3|Giao nhanh rõ.
38|3|Giao nhanh rất ưng ý rõ nhưng old0.
39|3|Giao nhanh rõ.
40|1|Giao thiếu một món trong đơn và chuẩn bị lâu, quà bù không xóa vấn đề.
41|1|Giao thiếu rồi hoàn tiền, giữ phản ánh sự cố.
42|2|Sợ giao thiếu nhưng thực tế đầy đủ chỉ xác nhận kết quả; không đủ khen tốc độ.
43|1|Giao thiếu và khó liên lạc, negative giao nhận rõ.
44|1|Giao nhầm màu là sự cố; trả lời chậm thuộc dịch vụ riêng.
45|1|Giao thiếu son explicit, old0 bỏ sót.
46|1|Giao thiếu và hơi quạo là tiêu cực rõ.
47|2|Khách đưa nhầm địa chỉ nên không nhận, mô tả sự việc; không quy lỗi shop hay tự gán absence.
48|3|Lần đầu dùng trộm vía ko bị sao hay dị ứng là phủ định trong trải nghiệm; lên bọt chưa đủ phản ứng.
49|0|Đỡ kích ứng là hiệu quả làm dịu tình trạng da, không phải phản ứng sản phẩm.
50|1|Mở đầu phủ định nhưng sau kể sáng dậy lên mụn trắng; toàn ngữ cảnh có trải nghiệm bất lợi.
51|1|Lúc đầu bị kích ứng rồi ngưng dùng lại ổn; ghi nhận sự kiện từng xảy ra.
52|3|Dùng không lên mụn/kích ứng explicit, không suy đánh giá an toàn cho nhóm người khác.
53|-100|Tẩy trang được tặng kèm và không kích ứng có thể nói về sample, chưa rõ đối tượng serum; tiếp tục mask.
54|0|Không dị ứng cồn là đặc điểm nền người dùng, không phải quan sát phản ứng với sản phẩm này.
55|1|Kích ứng rát da và lên mụn dữ dội rõ dù khen điểm khác.
56|1|Kể bôi quanh mắt có thể hơi cay nhẹ trong trải nghiệm, không xóa bởi đoạn không cay khi mồ hôi; lưu phạm vi quanh mắt.
57|0|Chỉ nâng tông/che đốm đỏ nền, không có adverse sensation, regex tuyển nhầm đoạn chống nắng.
58|1|Cay mắt phải tẩy trang là phản ứng bất lợi rõ.
59|3|K rrất hay châm chích gì cả là typo trong phủ định; ngữ cảnh không có phản ứng.
60|1|Hơi cay mắt explicit, bản cũ dùng ổn không xóa phản ứng bản mới.
61|0|Chưa dùng chỉ hi vọng phù hợp, không nhắc phản ứng, không tự thêm neutral reaction.
62|1|Nóng ngứa, mụn viêm thêm được kể rõ.
63|-100|Không bị rát lắm là phủ định mức độ mơ hồ, tự nghi dị ứng; chưa chắc mức phản ứng, mask thay positive.
64|0|Dị ứng thời tiết là nền da, chưa quy phản ứng do sản phẩm; công dụng chưa biết không làm reaction neutral.
65|0|Retinol khác gây kích ứng, sản phẩm này giảm ngứa; đó là hiệu quả làm dịu không phải reaction negative.
66|2|Chưa dùng không biết có dị ứng, chưa quan sát.
67|3|Xài không dị ứng explicit dù không biết hiệu quả.
68|0|Mong giảm kích ứng khi phối retinol là mục tiêu hiệu quả, chưa nói phản ứng sau dùng sản phẩm này.
69|3|Không có dị ứng gì được kể, chưa biết tác dụng thuộc effectiveness.
70|3|Thoa lần đầu không kích ứng explicit.
71|2|Chưa sử dụng chưa biết kích ứng, neutral chứ không có phản ứng.
72|2|An toàn là nhận xét chung, không kể sự kiện phản ứng cụ thể, claim_only.
73|1|Dùng bí và lên mụn li ti rõ, câu lành tính không xóa trải nghiệm.
74|2|Lần2 dùng và nói lành tính vẫn là tuyên bố chung, không rõ phản ứng cụ thể.
75|0|Bết chỗ kính là lớp kem, không có phản ứng; hoàn toàn chỉ là regex false positive.
76|3|Dính vào mắt không bị cay là trải nghiệm dung nạp rõ, old1 sai phủ định.
77|3|So sánh dị ứng với sản phẩm khác nhưng kem này hoàn toàn ko bị, giữ positive đúng đối tượng.
78|0|Khác nhau hoàn toàn về mùi/kết cấu, không phải an toàn, regex tuyển nhầm.
79|1|Kích ứng, mẩn đỏ ngứa tái diễn rõ; lời review lành tính trước đó không quyết định.
80|-100|Ban ngày/ban đêm cùng review không rõ SKU đang đánh giá; có mụn sau dùng nhưng giữ mask vì đối tượng chưa xác định.
81|0|Chỉ đặc bết rít khó chịu, không kể phản ứng sau dùng cụ thể.
82|1|Khô ngứa rát nổi mẩn sau2tuần được kể; không xác nhận nguyên nhân y khoa dù reviewer tự giải thích.
83|2|Không lo kích ứng là suy đoán yên tâm, không phải kể không bị, giữ neutral claim_only.
84|3|Bôi không bị kích ứng explicit.
85|1|Cay mắt nhẹ dù không quan trọng vẫn có phản ứng; bết dính không phải bằng chứng duy nhất.
86|0|Không bí và thẩm thấu nói texture, không có phản ứng riêng.
87|-100|Cảnh báo nắp hồng dễ bí lên mụn nhưng không rõ SKU và thực sự đã dùng mẫu nào; mask để rà đối tượng.
88|0|Dị ứng có sẵn và phục hồi da là effectiveness, không tự suy dung nạp.
89|0|Chưa dùng chưa biết phục hồi nhưng không nhắc phản ứng, giữ absence.
90|1|Đang dùng mụn hơn là trải nghiệm bất lợi được kể, không chỉ không đỡ mụn.
91|-100|Dùng phối nhiều serum/kem có châm chích/kích ứng đỏ nhưng không rõ phản ứng gắn SKU nào, giữ mask thay positive.
92|0|Mô tả da dễ kích ứng và công dụng phục hồi là metadata, không kể phản ứng sau dùng.
93|0|Giảm mụn là công dụng, không có reaction riêng.
94|1|Duo được thử rồi nổi mụn viêm, đối tượng rõ so với Effaclar trước đó, giữnegative.
95|3|Không bị kích ứng explicit sau thoa, giữpositive.'''


def main():
    if OUT.exists() or DEST.exists():raise FileExistsError('Preserve published artifacts')
    verify_snapshot(PARENT)
    selected=[json.loads(x) for x in (AUDIT/'selected_additional_cases.jsonl').read_text(encoding='utf-8').splitlines()]
    decisions={}
    for line in D.splitlines():
        i,y,note=line.split('|',2);assert int(i) not in decisions;decisions[int(i)]=(int(y),note)
    assert set(decisions)==set(range(96)) and len(selected)==96
    old=[json.loads(x) for x in (AUDIT/'audit_96.jsonl').read_text(encoding='utf-8').splitlines()]
    extra=[{**r,'new_label':decisions[r['index']][0],'reason':decisions[r['index']][1],
        'assistant_reviewed':True,'human_confirmed':False,'gold':False,'audit_batch':2} for r in selected]
    audit=[{**r,'audit_batch':1} for r in old]+extra
    assert len({r['id'] for r in audit})==192
    patches=[r for r in audit if r['new_label']!=r['current_label']]
    OUT.mkdir(); delta=OUT/'delta';delta.mkdir()
    def write(name,obj):
        (delta/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')
    for name,rows in [('audit_192.jsonl',audit),('correction_delta.jsonl',patches)]:
        (delta/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows),encoding='utf-8')
    shutil.copyfile(GUIDE,delta/GUIDE.name)
    manifest=json.loads((PARENT/'manifest.json').read_text(encoding='utf-8'))
    aspects=manifest['aspects']; by_id={r['id']:r for r in patches}; found=set()
    temporary=OUT/'patched_train.jsonl'
    with (PARENT/'train.jsonl').open('rb') as source,temporary.open('wb') as target:
        for raw in source:
            row=json.loads(raw)
            if row['id'] in by_id:
                row=patch_row(row,by_id[row['id']],aspects);found.add(row['id'])
                raw=(json.dumps(row,ensure_ascii=False)+'\n').encode('utf-8')
            target.write(raw)
    assert found==set(by_id)
    manifest=copy.deepcopy(manifest)
    manifest['files']['train']['sha256']=sha(temporary)
    manifest['protocol'].update(experiment='focused_train_repair_192_exploratory',
        init_checkpoint='Drive runs/skincare_partial_r15/skincare_partial_r15_seed42/checkpoints/epoch_001',
        parent_snapshot_manifest_sha256=sha(PARENT/'manifest.json'),
        changed_train_cells=len(patches),assistant_reviewed_train_rows=192,
        independent_human_gold=False,holdout_unchanged=True,
        limitations='Only 192 targeted reviews directly inspected; not a review of all 6584 queue rows; historical validation conventions are inconsistent. No claim that all weak labels are corrected.')
    write('manifest.json',manifest)
    request=json.loads((PARENT/'train_request.json').read_text(encoding='utf-8'))
    request['options'].update(epochs=1,learning_rate=2e-6)
    request.update(init_run_relative='runs/skincare_partial_r15/skincare_partial_r15_seed42',
        init_epoch=1,evaluate_test=False,status='prepared_not_started')
    write('train_request.json',request)
    contract={'parent_manifest_sha256':sha(PARENT/'manifest.json'),
        'target_manifest_sha256':sha(delta/'manifest.json'),
        'files':{p.name:sha(p) for p in delta.iterdir() if p.is_file()}}
    write('contract.json',contract)
    assemble(PARENT,delta,DEST)
    assert sha(DEST/'train.jsonl')==sha(temporary)
    for split in ('validation','test'):assert sha(DEST/f'{split}.jsonl')==sha(PARENT/f'{split}.jsonl')
    summary={'directly_reviewed_train_rows':192,'additional_reviewed_rows':96,'changed_target_cells':len(patches),
        'changed_by_source':dict(Counter(r['source'] for r in patches)),
        'reviewed_unknown_resolved':sum(r['current_label']==-100 and r['new_label']!=-100 for r in patches),
        'newly_masked_cells':sum(r['new_label']==-100 for r in patches),
        'train_rows':manifest['files']['train']['rows'],'new_reviews_added':0,
        'holdout_byte_identical':True,'training_started':False,'independent_human_gold':False,
        'review_scope':'192 targeted examples only; manual assistant decisions, no automatic extrapolation to the remaining queue.'}
    (OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    files=[(ROOT/'ai'/n,'ai/'+n) for n in CODE_FILES+['focused_repair_snapshot.py']]
    files += [(p,'delta/'+p.name) for p in delta.iterdir() if p.is_file()]
    package={'files':{name:sha(p) for p,name in files}}
    (OUT/'package_contract.json').write_text(json.dumps(package,indent=2),encoding='utf-8')
    archive=OUT/'focused_repair_192_delta.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for p,name in files:z.write(p,name)
        z.write(OUT/'package_contract.json','package_contract.json')
    make_notebook(archive,contract)
    print(json.dumps(summary,ensure_ascii=False,indent=2))


def make_notebook(archive,contract,replacements=None,notebook_name=None):
    cells=[]
    def add(kind,text):
        if kind=='code' and not text.startswith('%'):ast.parse(text)
        cell={'cell_type':kind,'metadata':{},'id':f'focused-repair-{len(cells):02d}','source':text.splitlines(keepends=True)}
        if kind=='code':cell.update(execution_count=None,outputs=[])
        cells.append(cell)
    add('markdown','''# 11 — Lượt thử sửa lỗi có kiểm soát sau R15
Chỉ upload notebook và `focused_repair_192_delta.zip` vào DACN2_ABSA_TRAIN. Bật GPU, chạy từ trên xuống.
192 câu train đã được trợ lý đọc, chỉ áp các ô sửa đã ghi lý do. Không phải đã rà toàn bộ6584 và không phải gold độc lập.
Không thêm review, không chia lại validation/test. Học tiếp R15 epoch1, reset optimizer, LR2e-6, một epoch với replay đủ4nguồn.
Đây là thử nghiệm sửa lỗi nhỏ, không bảo đảm khắc phục metric nguồn có nhãn mâu thuẫn. So sánh cả run2 và R15 trên validation nguyên bản; chưa chấm test hoặc đổi web.
''')
    add('code','%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib\n')
    add('code',f'''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import os,sys,json,hashlib,zipfile
BASE=Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
ARCHIVE=BASE/'{archive.name}'
def sha(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
assert sha(ARCHIVE)=='{sha(archive)}','ZIP khác phiên bản hoặc chưa upload xong'
WORK=Path('/content/DACN2_FOCUSED_REPAIR_192');WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
package=json.loads((WORK/'package_contract.json').read_text())
for name,digest in package['files'].items():assert sha(WORK/name)==digest,name
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve()==WORK/'ai/__init__.py','Restart session rồi chạy lại notebook này.'
sys.path.insert(0,str(WORK));os.chdir(WORK);os.environ['HF_HUB_OFFLINE']='1'
from ai.focused_repair_snapshot import assemble
from ai.train_absa import checkpoint_dir
from ai.workflow_models import train_encoder,select_encoder_run
from ai.workflow_data import verify_snapshot,write_json
PARENT=BASE/'snapshots/bamibert_skincare_partial_r15_20261025'
SNAPSHOT=BASE/'snapshots/bamibert_focused_repair_20261026'
assemble(PARENT,WORK/'delta',SNAPSHOT)
manifest=verify_snapshot(SNAPSHOT)
assert sha(SNAPSHOT/'manifest.json')=='{contract['target_manifest_sha256']}'
R15=BASE/'runs/skincare_partial_r15/skincare_partial_r15_seed42'
INIT=R15/'checkpoints/epoch_001'
assert sha(INIT/'classifier.pt')=='f85aff9a5c97e6c859077da7f26cdbc700dc53229dda893e32c7a1f9419f1264'
config=json.loads((INIT/'config.json').read_text())
assert config['training_complete'] is True and config['aspects']==manifest['aspects'] and config['classes']==manifest['classes']
for split in ('validation','test'):assert sha(SNAPSHOT/f'{{split}}.jsonl')==sha(PARENT/f'{{split}}.jsonl')
print('Snapshot:',SNAPSHOT,'; warm start:',INIT)
print('Giữ nguyên',manifest['files']['train']['rows'],'review train; không thêm review.')
''')
    add('code','''import torch,gc
assert torch.cuda.is_available(),'Bật GPU trong Runtime → Change runtime type'
CONFIG=json.loads((SNAPSHOT/'train_request.json').read_text())['options']
RUNS=BASE/'runs/focused_repair_192'
RUN_ID='focused_repair_192_seed42'
OUTPUT=RUNS/RUN_ID
RUNS.mkdir(parents=True,exist_ok=True)
print(CONFIG)
if OUTPUT.exists():
    print('Run đã tồn tại; không train đè. Ô tiếp chỉ chọn checkpoint nếu run đã hoàn tất.')
else:
    write_json(RUNS/(RUN_ID+'_initialization.json'),{
        'checkpoint':str(INIT),'classifier_sha256':sha(INIT/'classifier.pt'),
        'snapshot_manifest_sha256':sha(SNAPSHOT/'manifest.json'),'optimizer_reset':True,
        'assistant_reviewed_train_rows':192,'independent_human_gold':False,'test_evaluated':False})
    model,tokenizer,trained_config,validation_metrics=train_encoder(SNAPSHOT,OUTPUT,init_checkpoint=str(INIT),**CONFIG)
    del model,tokenizer;gc.collect();torch.cuda.empty_cache()
''')
    add('code','''selection=select_encoder_run(RUNS,SNAPSHOT,model_name='Qualcomm-AI-Research/BamiBERT',allow_partial=False)
BEST=checkpoint_dir(selection['checkpoint'])
metrics=json.loads((BEST/'validation_metrics.json').read_text())
coverage=checkpoint_dir(BASE/'runs/skincare5000_coverage_v4/skincare5000_coverage_v4_seed42')
references={'coverage_run2':coverage,'r15_epoch1':INIT}
def score(m,s):
    ds=[d['f1_macro'] for d in m['by_source'][s].values() if d.get('support',0)>0]
    return sum(ds)/len(ds)
reports={}
for name,path in references.items():
    old=json.loads((path/'validation_metrics.json').read_text())
    flags=[];sources={};heads={}
    for source in ('fashionreviews','lipstick','vicloabsa','skincare'):
        sources[source]={'before':score(old,source),'after':score(metrics,source),'delta':score(metrics,source)-score(old,source)}
        if source!='skincare' and sources[source]['delta'] < -0.01:flags.append(source)
        for aspect,d in metrics['by_source'][source].items():
            previous=old['by_source'][source][aspect]
            assert d.get('class_support')==previous.get('class_support'),(source,aspect,'holdout changed')
            if d.get('support',0)>0:
                delta=d['f1_macro']-previous['f1_macro']
                if source!='skincare' and d['support']>=30 and delta < -0.02:flags.append(source+':'+aspect)
                if (source,aspect) in [('lipstick','shipping'),('skincare','skin_reaction')]:
                    heads[source+':'+aspect]={'before':previous,'after':d,'delta':delta}
    reports[name]={'sources':sources,'focus_heads':heads,'legacy_regression_flags':flags}
    print(name,sources,'flags:',flags)
write_json(RUNS/(RUN_ID+'_comparison.json'),{
    'selection':selection,'references':reports,'test_evaluated':False,'web_model_changed':False,
    'independent_human_gold':False,'validation_label_limitations':'Historical conventions inconsistent; no relabeling to increase score.'})
print('Kết quả:',RUNS/(RUN_ID+'_comparison.json'))
print('Chưa thay web. Đọc comparison và validation_metrics trước khi quyết định checkpoint.')
''')
    if replacements:
        for cell in cells:
            text=''.join(cell['source'])
            for old,new in replacements.items():text=text.replace(old,new)
            if cell['cell_type']=='code' and not text.startswith('%'):ast.parse(text)
            cell['source']=text.splitlines(keepends=True)
    notebook={'nbformat':4,'nbformat_minor':5,'metadata':{'kernelspec':{'name':'python3','display_name':'Python 3','language':'python'},'accelerator':'GPU'},'cells':cells}
    name=notebook_name or '11_Train_Focused_Repair_192.ipynb'
    for path in (OUT/name,ROOT/'notebooks/train_only'/name):path.write_text(json.dumps(notebook,ensure_ascii=False,indent=2),encoding='utf-8')


if __name__=='__main__':main()
