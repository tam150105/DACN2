"""Build the fixed, single-run Colab notebook from verified local artifacts."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / 'artifacts/skincare50k_train_20261112/package_manifest.json'
TARGET = ROOT / 'notebooks/train_only/17_Train_Skincare50k_Final.ipynb'


def markdown(source):
    return {'cell_type': 'markdown', 'metadata': {}, 'source': source.splitlines(keepends=True)}


def code(source):
    return {'cell_type': 'code', 'execution_count': None, 'metadata': {}, 'outputs': [],
            'source': source.splitlines(keepends=True)}


def main():
    package = json.loads(PACKAGE.read_text(encoding='utf-8'))
    data = package['data_archive']
    code_archive = package['code_archive']
    cells = [
        markdown('''# 17 — Train BamiBERT với 50.000 review skincare

Đây là **một run cố định**, khởi tạo từ checkpoint `low_lr3e6_e3_retry2_v4` epoch 2 đã qua cổng giữ chất lượng ba nguồn cũ. Không chạy nhiều cấu hình. Mỗi epoch dùng đủ 138.675 review train duy nhất; sampler phát 71.051 lượt mỗi nguồn để cân bằng bốn nguồn (284.204 lượt/epoch). Validation chỉ chọn checkpoint sau epoch; **không dùng test** để train hoặc chọn model.

15.000 review thêm gần nhất là nhãn silver, trọng số 0,5. Các ô `-100` không tính loss. Snapshot này còn nhãn silver từ đợt trước; đọc `cell_weights` theo từng ô thay vì biến chúng thành gold. Điểm validation skincare hiện là đánh giá trên tập đã rà bằng AI, chưa phải bộ kiểm tra độc lập do người gán. Mục tiêu của notebook là huấn luyện có thể lặp lại và giữ chất lượng, không cam kết F1 tăng.

**Chuẩn bị:** Bật GPU trong Colab. Tải hai ZIP trong `artifacts/skincare50k_train_20261112/` lên thư mục `DACN2_ABSA_TRAIN` trên Google Drive mà Colab mount được. Giữ checkpoint nguồn ở đường dẫn run cũ. Có thể dùng shortcut Drive đã chia sẻ; notebook tự tìm trong MyDrive và shortcut có ID đã biết.
'''),
        code('''%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1"
'''),
        code(f'''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import hashlib, json, os, sys, zipfile

ROOTS = [
    Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN'),
    Path('/content/drive/.shortcut-targets-by-id/1STNP3MKTpGGej6xfSzOLt-vqIWOjVWrL/DACN2_ABSA_TRAIN'),
]
DATA_NAME = {data['name']!r}
CODE_NAME = {code_archive['name']!r}
DATA_SHA = {data['sha256']!r}
CODE_SHA = {code_archive['sha256']!r}
MANIFEST_SHA = {package['snapshot_manifest_sha256']!r}

def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def find_file(name):
    hits = [root / name for root in ROOTS if (root / name).is_file()]
    if not hits:
        raise FileNotFoundError(f'Không thấy {{name}}. Upload hai ZIP vào DACN2_ABSA_TRAIN rồi chạy lại.')
    return hits[0]

data_zip, code_zip = find_file(DATA_NAME), find_file(CODE_NAME)
assert sha(data_zip) == DATA_SHA, f'Sai phiên bản hoặc upload chưa đủ: {{data_zip}}'
assert sha(code_zip) == CODE_SHA, f'Sai phiên bản hoặc upload chưa đủ: {{code_zip}}'
WORK = Path('/content/DACN2_SKINCARE50K_FINAL')
WORK.mkdir(parents=True, exist_ok=True)
for archive in (data_zip, code_zip):
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None, f'ZIP lỗi: {{archive}}'
        assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
        z.extractall(WORK)
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve() == (WORK/'ai/__init__.py').resolve(), 'Restart runtime trước khi chạy lại.'
sys.path.insert(0, str(WORK)); os.chdir(WORK)
from ai.workflow_data import verify_snapshot
from ai.train_absa import train_model, checkpoint_dir
SNAPSHOT = WORK/'bamibert_skincare_50k_v2_audit_20261112'
assert sha(SNAPSHOT/'manifest.json') == MANIFEST_SHA, 'Manifest snapshot không đúng.'
manifest = verify_snapshot(SNAPSHOT)
assert manifest['files']['train']['rows'] == 138675
assert manifest['files']['train']['sources']['skincare'] == 50000
assert manifest['files']['validation']['rows'] == 12236
assert len(manifest['aspects']) == 17
print('Đã xác minh snapshot:', manifest['files']['train']['sources'])
'''),
        code('''import torch
assert torch.cuda.is_available(), 'Hãy bật GPU trong Runtime > Change runtime type.'
print('GPU:', torch.cuda.get_device_name(0))

SOURCE_REL = 'runs/skincare_manual5000_fullcoverage_v3_20261106/low_lr3e6_e3_retry2_v4_seed42/checkpoints/epoch_002'
source_matches = [root / SOURCE_REL for root in ROOTS if (root / SOURCE_REL / 'classifier.pt').is_file()]
if not source_matches:
    raise FileNotFoundError('Không thấy checkpoint epoch_002 của low_lr3e6_e3_retry2_v4 trong Drive/shortcut.')
INIT = source_matches[0]
init_config = json.loads((INIT/'config.json').read_text(encoding='utf-8'))
assert init_config.get('training_complete') is True
assert init_config['model'] == 'Qualcomm-AI-Research/BamiBERT'
assert init_config['aspects'] == manifest['aspects'] and init_config['classes'] == manifest['classes']
assert (INIT/'validation_metrics.json').is_file()
assert (INIT/'encoder').is_dir() and (INIT/'tokenizer').is_dir()

# Một cấu hình lấy từ run đã qua cổng chất lượng. Không có vòng thử hyperparameter.
OPTIONS = dict(
    aspects=list(manifest['aspects']), model_name='Qualcomm-AI-Research/BamiBERT',
    epochs=2, batch_size=4, gradient_accumulation_steps=4,
    learning_rate=3e-6, max_length=256, epoch_samples=284204,
    seed=42, smoke=False, patience=2, gradient_checkpointing=True,
    class_balance='source_sqrt_capped', weight_decay=0.01,
    warmup_ratio=0.1, max_grad_norm=1.0,
    sampling='source_coverage', coverage_source='fashionreviews',
    classifier_lr_multiplier=1.0, save_every_updates=500,
)
assert OPTIONS['epoch_samples'] == 4 * manifest['files']['train']['sources']['fashionreviews']
print('Checkpoint nguồn:', INIT)
print('Cấu hình cố định:', OPTIONS)
'''),
        code('''# Kiểm tra nhãn bạc và mask trên toàn bộ train trước khi dùng GPU.
from collections import Counter
counts, weighted_rows = Counter(), 0
with (SNAPSHOT/'train.jsonl').open(encoding='utf-8') as stream:
    for line in stream:
        row = json.loads(line)
        counts[row['source']] += 1
        labels = row['labels']
        assert len(labels) == len(manifest['aspects'])
        assert all(type(y) is int and y in (-100, 0, 1, 2, 3) for y in labels)
        assert any(y != -100 for y in labels)
        if 'cell_weights' in row:
            weighted_rows += 1
            weights = row['cell_weights']
            assert len(weights) == len(labels)
            assert all(isinstance(w, (int, float)) and 0 <= w <= 1 for w in weights)
            assert all(w == 0 for y, w in zip(labels, weights) if y == -100)
assert counts == manifest['files']['train']['sources']
assert weighted_rows >= 15000, 'Thiếu trọng số silver trong snapshot.'
assert manifest['protocol']['silver_weight'] == 0.5
print('Preflight OK:', dict(counts), 'review có cell_weights:', weighted_rows)
'''),
        code('''# Chạy một run. Nếu Colab ngắt, chạy lại notebook này với cùng dữ liệu và thư viện.
# training_state.pt chứa optimizer/scheduler/RNG để tiếp tục đúng batch.
import gc
RUN_ID = 'skincare50k_v2_single_lr3e6_e2_seed42_20261112'
OUTPUT_ROOT = next((root for root in ROOTS if root.is_dir() and os.access(root, os.W_OK)), None)
assert OUTPUT_ROOT is not None, 'Drive chưa mount với quyền ghi.'
OUTPUT = OUTPUT_ROOT/'runs/skincare50k_v2_20261112'/RUN_ID
marker = OUTPUT/'config.json'
if marker.is_file() and json.loads(marker.read_text(encoding='utf-8')).get('training_complete'):
    print('Run đã hoàn tất, giữ nguyên:', checkpoint_dir(OUTPUT))
else:
    if OUTPUT.exists() and any(OUTPUT.iterdir()):
        existing = {p.name for p in OUTPUT.iterdir()}
        assert existing == {'protocol.json'} or (OUTPUT/'training_state.pt').is_file(), (
            f'Run dở nhưng thiếu state đầy đủ: {OUTPUT}. Giữ thư mục để điều tra; không ghi đè.')
    OUTPUT.mkdir(parents=True, exist_ok=True)
    protocol = {
        'snapshot_manifest_sha256': MANIFEST_SHA,
        'init_checkpoint': str(INIT),
        'options': {**OPTIONS, 'resume_training': (OUTPUT/'training_state.pt').is_file()},
        'test_evaluated': False, 'silver_labels_not_gold': True,
    }
    protocol_file = OUTPUT/'protocol.json'
    if protocol_file.exists():
        previous = json.loads(protocol_file.read_text(encoding='utf-8'))
        assert previous['snapshot_manifest_sha256'] == MANIFEST_SHA
        assert previous['options'] | {'resume_training': False} == protocol['options'] | {'resume_training': False}
    else:
        protocol_file.write_text(json.dumps(protocol, ensure_ascii=False, indent=2), encoding='utf-8')
    model, tokenizer, config, metrics = train_model(
        SNAPSHOT, OUTPUT, init_checkpoint=str(INIT), evaluate_test=False,
        resume_training=(OUTPUT/'training_state.pt').is_file(), **OPTIONS)
    del model, tokenizer, config, metrics
    gc.collect(); torch.cuda.empty_cache()
    print('Run hoàn tất:', checkpoint_dir(OUTPUT))
'''),
        code('''# So với chính checkpoint khởi tạo trên validation cố định; không mở test.
def source_f1(metrics, source):
    values = [item['f1_macro'] for item in metrics['by_source'][source].values()
              if item.get('support', 0) > 0]
    assert values, source
    return sum(values) / len(values)

reference = json.loads((INIT/'validation_metrics.json').read_text(encoding='utf-8'))
selected = checkpoint_dir(OUTPUT)
current = json.loads((selected/'validation_metrics.json').read_text(encoding='utf-8'))
sources = ('fashionreviews', 'lipstick', 'vicloabsa', 'skincare')
before = {s: source_f1(reference, s) for s in sources}
after = {s: source_f1(current, s) for s in sources}
delta = {s: after[s] - before[s] for s in sources}
old_ok = all(delta[s] >= -0.01 for s in sources[:3])
balanced_ok = sum(after.values()) / 4 > sum(before.values()) / 4
skincare_ok = delta['skincare'] > 0
aspect_flags = []
for source in sources[:3]:
    for aspect, detail in current['by_source'][source].items():
        old = reference['by_source'][source].get(aspect)
        if detail.get('support', 0) >= 20 and old and old.get('support', 0) >= 20:
            if detail['f1_macro'] - old['f1_macro'] < -0.02:
                aspect_flags.append(f'{source}:{aspect}')
report = {
    'init_checkpoint': str(INIT), 'selected_run_checkpoint': str(selected),
    'before': before, 'after': after, 'delta': delta,
    'balanced_source_f1_before': sum(before.values()) / 4,
    'balanced_source_f1_after': sum(after.values()) / 4,
    'passes_source_gate': old_ok, 'skincare_improved': skincare_ok,
    'balanced_improved': balanced_ok, 'old_aspects_drop_gt_0_02': aspect_flags,
    'candidate_for_review': old_ok and skincare_ok and balanced_ok and not aspect_flags,
    'test_evaluated': False, 'web_model_changed': False,
    'evaluation_limitation': manifest['protocol']['skincare_evaluation'],
}
(OUTPUT/'validation_comparison.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report, ensure_ascii=False, indent=2))
print('Xem thêm confusion matrix và F1 theo lớp trong:', selected/'validation_metrics.json')
'''),
        markdown('''## Sau khi chạy

Giữ cả checkpoint nguồn và run mới. Đọc `validation_comparison.json`, đặc biệt `skin_suitability`, `skin_reaction`, các lớp hiếm và các cờ suy giảm. Nếu cổng nguồn cũ không đạt, giữ checkpoint hiện hành. Chỉ khi chốt model bằng validation mới chấm **test một lần** bằng notebook đánh giá riêng; không dùng test để điều chỉnh run này. Notebook này không cập nhật model web.

Thiết kế đã dùng những phần hoạt động tốt từ các run trước: warm start từ epoch 2, LR `3e-6` đồng nhất encoder/head, AdamW với bias và LayerNorm không bị weight decay, warmup 10%, linear decay, batch hiệu dụng 16, cân bằng theo nguồn và lớp, masked loss với trọng số silver, gradient clipping, chọn checkpoint theo F1 validation, và lưu trạng thái optimizer để tiếp tục sau ngắt. Đây là các cấu hình đã dùng trong dự án; chúng giúp train có kiểm soát, **không bảo đảm một chỉ số F1 cụ thể**.
'''),
    ]
    notebook = {'cells': cells, 'metadata': {'colab': {'name': TARGET.name},
        'kernelspec': {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'},
        'language_info': {'name': 'python'}}, 'nbformat': 4, 'nbformat_minor': 5}
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps(notebook, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(TARGET)


if __name__ == '__main__':
    main()
