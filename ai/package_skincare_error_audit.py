"""Build a self-contained diagnostic notebook reusing the existing Drive ZIP."""
import ast
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artifacts/skincare_error_audit_20261026'


def main():
    from ai.skincare_error_audit import run
    summary = run(ROOT / 'data/processed/bamibert_skincare_partial_r15_20261025', OUT)
    script = (ROOT / 'ai/skincare_error_audit.py').read_text(encoding='utf-8')
    setup = '''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import hashlib, json, os, sys, zipfile
BASE = Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
ARCHIVE = BASE/'skincare_partial_r15_drive_delta.zip'
assert hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() == '5dd816228c395eb101044460b0a9755adc387905e396a2917d6e9d81e9a929ec'
WORK = Path('/content/DACN2_ERROR_AUDIT')
WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
contract = json.loads((WORK/'package_contract.json').read_text())
for name, expected in contract['files'].items():
    assert hashlib.sha256((WORK/name).read_bytes()).hexdigest() == expected, name
if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve() == WORK/'ai/__init__.py', 'Restart session rồi chạy lại notebook này.'
sys.path.insert(0, str(WORK))
os.chdir(WORK)
os.environ['HF_HUB_OFFLINE'] = '1'
SNAPSHOT = BASE/'snapshots/bamibert_skincare_partial_r15_20261025'
assert hashlib.sha256((SNAPSHOT/'manifest.json').read_bytes()).hexdigest() == '6c5e43651b499be17cc2013c438971b5a9185d0f130f66ddc72e592340864be5'
from ai.workflow_data import verify_snapshot
verify_snapshot(SNAPSHOT)
'''
    embed = f"(WORK/'ai/skincare_error_audit.py').write_text({script!r}, encoding='utf-8')\n"
    diagnostic = '''import torch
assert torch.cuda.is_available(), 'Bật GPU trong Runtime → Change runtime type.'
from ai.skincare_error_audit import run
BEFORE = BASE/'runs/skincare5000_coverage_v4/skincare5000_coverage_v4_seed42'
AFTER = BASE/'runs/skincare_partial_r15/skincare_partial_r15_seed42'
OUTPUT = BASE/'diagnostics/skincare_error_audit_20261026'
# Đổi tên OUTPUT nếu đã chạy; không ghi đè kết quả cũ.
summary = run(SNAPSHOT, OUTPUT, BEFORE, AFTER)
print(json.dumps(summary, ensure_ascii=False, indent=2))
print('Kết quả:', OUTPUT)
print('Gửi summary.json và validation_error_cases.jsonl để rà lỗi. Chưa train thêm.')
'''
    cells = []
    def add(kind, source):
        if kind == 'code' and not source.startswith('%'):
            ast.parse(source)
        cell = {'cell_type': kind, 'metadata': {}, 'id': f'error-audit-{len(cells):02d}', 'source': source.splitlines(keepends=True)}
        if kind == 'code':
            cell.update(execution_count=None, outputs=[])
        cells.append(cell)
    add('markdown', '''# 10 — Rà lỗi sau lượt train skincare R15
Bật GPU rồi chạy từ trên xuống. Dùng ZIP, dữ liệu và hai checkpoint đang có trên Drive.
Notebook chỉ suy luận validation và tuyển hàng đợi rà train. Không fit, không chấm test, không đổi nhãn hay model web.
So sánh best checkpoint run coverage với best checkpoint R15; tái tạo confusion matrix để kiểm tra đúng phiên bản.
Validation là bộ đã dùng chọn model, không phải gold độc lập. Dùng lỗi validation để định hướng kiểm tra train; không tự sửa nhãn validation để tăng điểm.
''')
    add('code', '%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1" joblib\n')
    add('code', setup)
    add('code', embed)
    add('code', diagnostic)
    nb = {'nbformat': 4, 'nbformat_minor': 5, 'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'}, 'accelerator': 'GPU'}, 'cells': cells}
    name = '10_Diagnose_Skincare_R15.ipynb'
    for path in (OUT/name, ROOT/'notebooks/train_only'/name):
        path.write_text(json.dumps(nb, ensure_ascii=False, indent=2), encoding='utf-8')
    (OUT/'README.md').write_text('''# Rà lỗi skincare R15 — 26/10/2026

Mở `10_Diagnose_Skincare_R15.ipynb` bằng Colab, bật GPU và chạy lần lượt. Chỉ cần notebook mới; ZIP cũ vẫn dùng lại từ thư mục DACN2_ABSA_TRAIN trên Drive.

## Đã chuẩn bị tại máy
`train_review_queue.csv` (UTF-8 BOM, mở Excel được) và JSONL: tất cả câu đã nhắc đến hoặc chưa rõ ở hai khía cạnh mục tiêu; thêm tối đa 100 câu không đề cập mỗi nguồn làm đối chứng. Đây là hàng đợi kiểm tra, chưa phải dữ liệu bổ sung và không được nhân đôi vào train.

Điền proposed_label (0 không đề cập, 1 tiêu cực, 2 trung lập, 3 tích cực; -100 chưa rõ), evidence và reviewer sau khi đọc câu; không đổi nhãn chỉ vì model dự đoán khác. Chưa rà thì reviewed=false.

Giao hàng: “chưa nhận hàng” không mặc định phàn nàn; phân biệt tốc độ giao với đóng gói và dịch vụ. Phản ứng: chỉ gán từ trải nghiệm được khách kể; phân biệt da vốn có mụn, lo sợ kích ứng với phản ứng sau dùng. “Chưa dùng nên chưa biết” không đủ để gán phản ứng trung lập. “Không kích ứng” là trải nghiệm không có phản ứng bất lợi, không chứng minh sản phẩm an toàn cho mọi người.

## Colab sẽ xuất
- validation_predictions.jsonl: ID và dự đoán hai model theo cùng thứ tự validation.
- validation_error_cases.jsonl: các ca regression/improvement/both_wrong của hai nhóm mục tiêu, có nguyên văn.
- before_metrics.json, after_metrics.json và summary.json; bắt buộc khớp confusion matrix đã lưu.

Chưa chạy suy luận Colab, chưa sửa nhãn, chưa fine-tune. Chỉ chuẩn bị train sửa lỗi sau khi đọc hàng đợi và kết quả dự đoán thật. Test giữ nguyên.
''', encoding='utf-8')
    print(summary)


if __name__ == '__main__':
    main()
