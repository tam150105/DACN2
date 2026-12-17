"""Build the second Colab experiment: corrected train labels + full skincare coverage."""
import ast
import json
from pathlib import Path
import ai.package_skincare_drive_delta as package
from ai.workflow_data import write_json
from ai.skincare_drive_delta import sha


def main():
    root=Path(__file__).resolve().parents[1]
    package.DEST=root/'data/processed/bamibert_skincare_coverage_v4_20261024'
    package.OUT=root/'artifacts/skincare_coverage_colab_20261024'
    package.NOTEBOOK=root/'notebooks/train_only/07_Train_Skincare5000_Coverage.ipynb'
    package.ARCHIVE='skincare5000_coverage_v4.zip'
    package.main()
    nb=json.loads(package.NOTEBOOK.read_text(encoding='utf-8'))
    for cell in nb['cells']:
        source=''.join(cell['source'])
        source=source.replace('bamibert_skincare_mixed_5000_v2_20261024','bamibert_skincare_coverage_v4_20261024')
        source=source.replace("RUN_ID='skincare5000_v2_seed42'","RUN_ID='skincare5000_coverage_v4_seed42'")
        source=source.replace("RUNS=BASE/'runs/skincare5000_v2'","RUNS=BASE/'runs/skincare5000_coverage_v4'")
        source=source.replace('Kỳ vọng 25% lượt lấy mẫu mỗi nguồn; có hoàn lại, không bảo đảm mọi review xuất hiện mỗi epoch.',
            'Mỗi epoch: đủ 5.000 skincare, mỗi review một lần; 5.000 lượt mỗi nguồn cũ. Tổng 20.000 lượt.')
        source=source.replace('12.000 lượt lấy mẫu/epoch theo cấu hình đã chuẩn bị.',
            '20.000 lượt/epoch: 5.000 skincare không lặp và 5.000 lượt mỗi nguồn cũ. ViCloABSA có 4.952 review nên lặp 48 lượt sau khi đã duyệt hết nguồn đó.')
        cell['source']=source.splitlines(keepends=True)
    nb['cells'][0]['source']='''# 07 — Thử nghiệm V2: đủ 5.000 skincare mỗi epoch
Upload `skincare5000_coverage_v4.zip` vào DACN2_ABSA_TRAIN. Dùng checkpoint cũ epoch 4 làm điểm khởi đầu chung, không nối từ run skincare vừa chạy.
Train có sửa nhãn ở các ca đã đọc và thay một bài mẫu quảng cáo; vẫn là nhãn assistant, không phải gold độc lập. Validation/test giữ nguyên. Thay nhãn và sampler cùng lúc nên đây không phải ablation riêng sampler.
Mỗi epoch 20.000 lượt: 5.000 skincare (mỗi review một lần), 5.000 FashionReviews, 5.000 son, 5.000 ViCloABSA. Nguồn ViCloABSA lặp 48 lượt vì chỉ có 4.952 review. Không bảo đảm duyệt hết 71.051 review FashionReviews mỗi epoch.
Mount đúng tài khoản sở hữu Drive, hoặc chỉnh BASE tới shortcut của thư mục dùng chung. Bật GPU, chạy từ trên xuống.
'''.splitlines(keepends=True)
    nb['cells'][-1]['source']='''## Đọc kết quả
Run mới lưu riêng trong `runs/skincare5000_coverage_v4/`. Ô so sánh phía sau chỉ đọc metric validation đã lưu của baseline, lượt skincare cũ và lượt mới; không đánh giá test và không thay model web.
Nếu kết quả cũ bị thiếu, cần trỏ đường dẫn tới đúng run. Nhãn và sampler đều thay đổi; chưa thể quy cải thiện chỉ cho việc học đủ 5.000.
'''.splitlines(keepends=True)
    compare='''# So sánh trên validation, không gọi test.
old_run=BASE/'runs/skincare5000_v2/skincare5000_v2_seed42'
paths={'baseline_13_heads':BASELINE,'skincare_run_1':checkpoint_dir(old_run),'coverage_run_2':BEST}
reports={}
for name,path in paths.items():
    metrics_file=path/'validation_metrics.json'
    if not metrics_file.is_file():
        print('Thiếu metric:',metrics_file);continue
    reports[name]=json.loads(metrics_file.read_text())
for source in ('fashionreviews','lipstick','vicloabsa','skincare'):
    print('\\nNguồn:',source)
    for name,metrics in reports.items():
        details=metrics.get('by_source',{}).get(source,{})
        values=[v['f1_macro'] for v in details.values() if v.get('support',0)>0]
        print(name,round(sum(values)/len(values),4) if values else 'không có metric')
print('\\nKhía cạnh skincare của run mới:')
for aspect,v in validation.get('by_source',{}).get('skincare',{}).items():
    if v.get('support',0)>0:
        print(aspect,'F1:',round(v['f1_macro'],4),'support:',v['class_support'])
print('So sánh baseline và hai run trên các nguồn cũ; không so điểm skincare với baseline chưa có đầu mới.')
'''
    nb['cells'].append({'cell_type':'code','id':'coverage-validation-comparison','metadata':{},
        'execution_count':None,'outputs':[],'source':compare.splitlines(keepends=True)})
    for cell in nb['cells']:
        text=''.join(cell['source'])
        if cell['cell_type']=='code' and not text.startswith('%'):ast.parse(text)
    nb['metadata']['colab']['name']=package.NOTEBOOK.name
    write_json(package.NOTEBOOK,nb);write_json(package.OUT/package.NOTEBOOK.name,nb)
    report=json.loads((root/'artifacts/skincare_coverage_audit_v4_20261024/report.json').read_text(encoding='utf-8'))
    manifest=json.loads((package.OUT/'package_manifest.json').read_text())
    manifest.update(notebook_sha256=sha(package.NOTEBOOK),corrected_cells=len(report['corrected_cells']),
        replaced_templates=1,skincare_train_rows=5000,epoch_draws=20000,
        validation_test_unchanged=True,init_checkpoint='baseline epoch 4',training_started=False)
    write_json(package.OUT/'package_manifest.json',manifest)
    print(json.dumps(manifest,ensure_ascii=False))


if __name__=='__main__':main()
