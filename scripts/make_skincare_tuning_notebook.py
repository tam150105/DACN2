"""Create a controlled validation-only tuning notebook from the frozen train notebook."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source = ROOT / 'notebooks/train_only/14_Train_Skincare_Manual5000_Merged_R15.ipynb'
target = ROOT / 'notebooks/train_only/15_Tune_Skincare_Manual5000_R15.ipynb'
notebook = json.loads(source.read_text(encoding='utf-8'))

def cell(kind, body):
    return {'cell_type': kind, 'metadata': {}, 'source': body.splitlines(keepends=True),
            **({'execution_count': None, 'outputs': []} if kind == 'code' else {})}

notebook['cells'] = notebook['cells'][:4] + [
    cell('markdown', '''# Tuning có kiểm soát trên validation

Chạy từng cấu hình từ **cùng checkpoint R15** và cùng snapshot. Chỉ đổi learning rate và số epoch. Giữ batch, sampler, class weights và seed để so sánh được. Mỗi run có thư mục riêng; không ghi đè kết quả. Không dùng test để chọn cấu hình.

Chạy baseline trước, rồi mới chạy các ứng viên. Colab GPU có thể mất nhiều giờ cho cả ba run; có thể dừng sau hai run nếu thời gian hạn chế. Giá trị F1 cao hơn trên validation không bảo đảm cao hơn trên dữ liệu mới.
'''),
    cell('code', '''import gc, copy, torch, json, math
RUNS=BASE/'runs/skincare_manual5000_tuning_v1'
RUNS.mkdir(parents=True,exist_ok=True)
TRIALS=[
    {'id':'baseline_lr5e6_e2','learning_rate':5e-6,'epochs':2},
    {'id':'low_lr3e6_e3','learning_rate':3e-6,'epochs':3},
    {'id':'high_lr8e6_e2','learning_rate':8e-6,'epochs':2},
]
# Đổi thành 1, 2 hoặc 3 để kiểm soát thời gian GPU. Không đổi sau khi đã chọn model.
NUMBER_OF_TRIALS=3
assert 1 <= NUMBER_OF_TRIALS <= len(TRIALS)
assert CONFIG['max_length']==256 and CONFIG['sampling']=='source_coverage'
print('Sẽ chạy:', TRIALS[:NUMBER_OF_TRIALS])
'''),
    cell('code', '''from ai.workflow_data import write_json
from ai.train_absa import checkpoint_dir
for trial in TRIALS[:NUMBER_OF_TRIALS]:
    run_id=trial['id']+'_seed42'
    output=RUNS/run_id
    if output.exists():
        marker=output/'config.json'
        assert marker.is_file() and json.loads(marker.read_text(encoding='utf-8')).get('training_complete'), f'Run dở dang: {output}'
        print('Giữ run đã hoàn tất:', output)
        continue
    options=copy.deepcopy(CONFIG)
    options.update(learning_rate=trial['learning_rate'],epochs=trial['epochs'],patience=1)
    write_json(RUNS/(run_id+'_protocol.json'),{
        'init_checkpoint':str(INIT),'snapshot_manifest_sha256':digest(SNAPSHOT/'manifest.json'),
        'options':options,'test_evaluated':False,'silver_labels_not_gold':True})
    model,tokenizer,trained_config,validation_metrics=train_model(
        SNAPSHOT,output,init_checkpoint=str(INIT),evaluate_test=False,**options)
    del model,tokenizer,trained_config,validation_metrics
    gc.collect();torch.cuda.empty_cache()
    print('Hoàn tất:',run_id,checkpoint_dir(output))
'''),
    cell('code', '''# Chọn theo trung bình F1 của bốn nguồn, với cổng giữ chất lượng nguồn cũ.
SOURCES=('fashionreviews','lipstick','vicloabsa','skincare')
OLD_SOURCES=SOURCES[:3]
MAX_OLD_SOURCE_DROP=0.01

def mean_source_f1(metrics,source):
    values=[item['f1_macro'] for item in metrics['by_source'][source].values() if item.get('support',0)>0]
    assert values,source
    return sum(values)/len(values)

reference=json.loads((INIT/'validation_metrics.json').read_text(encoding='utf-8'))
reference_scores={s:mean_source_f1(reference,s) for s in SOURCES}
report=[]
for trial in TRIALS[:NUMBER_OF_TRIALS]:
    output=RUNS/(trial['id']+'_seed42')
    if not (output/'config.json').exists() or not json.loads((output/'config.json').read_text(encoding='utf-8')).get('training_complete'):
        continue
    best=checkpoint_dir(output)
    metrics=json.loads((best/'validation_metrics.json').read_text(encoding='utf-8'))
    scores={s:mean_source_f1(metrics,s) for s in SOURCES}
    deltas={s:scores[s]-reference_scores[s] for s in SOURCES}
    passes=all(deltas[s]>=-MAX_OLD_SOURCE_DROP for s in OLD_SOURCES)
    report.append({'trial':trial['id'],'checkpoint':str(best),'scores':scores,'deltas_vs_r15':deltas,
                   'balanced_score':sum(scores.values())/len(scores),'passes_old_source_gate':passes,
                   'best_epoch':json.loads((best/'config.json').read_text(encoding='utf-8'))['best_epoch']})

eligible=[r for r in report if r['passes_old_source_gate']]
selected=max(eligible,key=lambda r:r['balanced_score']) if eligible else None
write_json(RUNS/'validation_tuning_report.json',{
    'reference_checkpoint':str(INIT),'reference_scores':reference_scores,'trials':report,
    'selected_checkpoint':selected['checkpoint'] if selected else None,
    'selection_rule':'max balanced validation F1 subject to each old source delta >= -0.01',
    'test_evaluated':False,'web_model_changed':False,'silver_labels_not_gold':True})
print(json.dumps({'trials':report,'selected':selected},ensure_ascii=False,indent=2))
'''),
    cell('markdown', '''Đọc thêm F1 theo từng khía cạnh và confusion matrix trong `validation_metrics.json`, đặc biệt `skin_suitability`, `skin_reaction`, lớp hiếm và `lipstick:shipping`. Nếu không ứng viên nào qua cổng, giữ R15. Chỉ chấm test một lần sau khi chốt cấu hình; không chỉnh tiếp theo test.
''')
]
notebook['metadata']['colab'] = notebook['metadata'].get('colab', {})
notebook['metadata']['colab']['name'] = target.name
target.write_text(json.dumps(notebook, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(target)
