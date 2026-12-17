"""Build a self-contained Colab notebook for the three-source ABSA experiment."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent

def cell(kind, content):
    item = {'cell_type': kind, 'metadata': {}, 'source': content.splitlines(keepends=True)}
    if kind == 'code':
        item.update(execution_count=None, outputs=[])
    return item

files = {name: (root / name).read_text(encoding='utf-8') for name in
         ('ai/__init__.py', 'ai/prepare_fashion.py', 'ai/combined_data.py', 'ai/train_absa.py')}
bootstrap = 'from pathlib import Path\nimport json, os\nPROJECT = Path("/content/DACN2")\nPROJECT.mkdir(parents=True, exist_ok=True)\nos.chdir(PROJECT)\n'
bootstrap += 'SOURCES = ' + repr(files) + '\n'
bootstrap += '''for name, source in SOURCES.items():
    path = PROJECT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(source, encoding='utf-8')
print('Đã tạo module trong', PROJECT)
'''
cells = [
    cell('markdown', '''# DACN2 — Train chung ba dataset ABSA với PhoBERT
**Chọn Runtime → Change runtime type → GPU**, sau đó chạy từng ô.
Một encoder chung, 13 đầu phân loại khía cạnh; nhãn không được nguồn cung cấp dùng mask.
FashionReviews chỉ dùng train; giữ split gốc ViCloABSA và son môi rồi loại trùng giữa các split.
`fashion_style` và `fashion_design` tạm giữ riêng vì hướng dẫn nhãn chưa đồng nhất hoàn toàn.
ViCloABSA chỉ dùng nghiên cứu. Notebook phục vụ đồ án thử nghiệm.
Kết quả public test không thay thế 300–500 review thật mỗi ngành gán tay của nhóm.
Public validation/test không có nhãn size_fit hoặc fashion_style của FashionReviews:
hai đầu này được huấn luyện nhưng chưa được đánh giá độc lập cho đến khi có tập gán tay phù hợp.
'''),
    cell('code', '''import subprocess, sys
subprocess.check_call([sys.executable, '-m', 'pip', 'install', '-q',
                       'transformers>=4.40,<5', 'underthesea>=6,<9', 'scikit-learn>=1.3,<2'])
import torch
print('PyTorch:', torch.__version__, 'GPU:', torch.cuda.is_available())
if torch.cuda.is_available():
    print(torch.cuda.get_device_name(0))
'''),
    cell('code', bootstrap),
    cell('markdown', '''## Nơi lưu dữ liệu và checkpoint
Mặc định lưu lâu dài vào Google Drive. Mount Drive cần bạn tự cấp quyền.
Đổi `USE_DRIVE=False` nếu chỉ kiểm tra thử; dữ liệu /content mất khi runtime bị xóa.
'''),
    cell('code', '''USE_DRIVE = True
if USE_DRIVE:
    from google.colab import drive
    drive.mount('/content/drive')
    BASE = Path('/content/drive/MyDrive/DACN2_ABSA')
else:
    BASE = PROJECT
RAW = BASE / 'data/raw'
COMBINED = BASE / 'data/processed/combined'
print('Lưu dữ liệu ở:', BASE)
'''),
    cell('markdown', '''## Tải và chuẩn hóa ba nguồn
Giữ metadata và nhãn gốc; không biến nhãn OTHERS thành cảm xúc.
Category có nhiều polarity trong cùng review ViCloABSA được mask, không tự chọn một nhãn.
Test được ưu tiên giữ; mẫu trùng với test bị loại khỏi val/train. Đây là kiểm tra trùng văn bản chuẩn hóa,
chưa kiểm tra gần trùng hoặc nguồn từng mẫu tăng cường. Cần audit thêm trước khi công bố kết quả chính thức.
'''),
    cell('code', '''from ai.combined_data import fetch_originals, build_combined
fetch_originals(RAW)
report = build_combined(RAW, COMBINED)
print(json.dumps(report, ensure_ascii=False, indent=2))
'''),
    cell('markdown', '''## Chạy thử luồng huấn luyện trước
SMOKE=True chạy ít mẫu từ cả ba nguồn trong một epoch để kiểm tra kỹ thuật.
Điểm của smoke test không có ý nghĩa đánh giá chất lượng mô hình.
Sau khi chạy thành công, đặt SMOKE=False và chạy lại ô huấn luyện.
Không có GPU sẽ chỉ cho phép smoke, nhưng chạy bằng CPU vẫn có thể chậm.
'''),
    cell('code', '''SMOKE = True
EPOCHS = 3
BATCH_SIZE = 8
MAX_LENGTH = 192
LEARNING_RATE = 2e-5
EPOCH_SAMPLES = 30000  # Số lượt lấy mẫu có hoàn lại, không phải lượt duyệt toàn bộ train
OUTPUT = BASE / ('models/phobert_smoke' if SMOKE else 'models/phobert_absa')
from ai.train_absa import train_model, infer_review
model, tokenizer, config, metrics = train_model(
    COMBINED, OUTPUT, epochs=EPOCHS, batch_size=BATCH_SIZE,
    learning_rate=LEARNING_RATE, max_length=MAX_LENGTH,
    epoch_samples=EPOCH_SAMPLES, smoke=SMOKE)
print('Test fashion:', metrics['fashion']['mean_aspect_joint_f1'])
print('Test beauty:', metrics['beauty']['mean_aspect_joint_f1'])
'''),
    cell('markdown', '''## Thử phân tích review
Chỉ thử mô hình full-training khi đánh giá ứng dụng. Xác suất đầu ra chưa được hiệu chuẩn,
không nên diễn giải thành độ tin cậy thực tế. fashion_style và fashion_design cần đối chiếu trước
khi dashboard hiển thị như một khía cạnh chung; không cộng đếm cả hai như hai vấn đề độc lập.
'''),
    cell('code', '''examples = [('Áo vải mềm, giá hợp lý nhưng size hơi chật.', 'fashion'),
            ('Son màu đẹp nhưng nhanh trôi, giao hàng chậm.', 'beauty')]
for text, industry in examples:
    print(text)
    print(json.dumps(infer_review(text, industry, model, tokenizer, MAX_LENGTH), ensure_ascii=False, indent=2))
'''),
    cell('markdown', '''## Xuất mô hình
Thư mục gồm encoder, tokenizer, classifier.pt, config.json, validation_metrics.json, test_metrics.json.
Checkpoint tốt nhất chọn bằng validation cân đối hai ngành; test chỉ đánh giá sau lựa chọn.
Đổi BATCH_SIZE=4 nếu GPU thiếu bộ nhớ. Kết quả benchmark đã loại trùng có thể khác benchmark gốc.
Trước báo cáo cần baseline TF-IDF, audit gần trùng, test gán tay độc lập và thí nghiệm có/không FashionReviews.
Fine-tune lần 2 phải giữ ngoài train tập validation/test tự thu thập.
'''),
    cell('code', '''import shutil
archive = shutil.make_archive(str(OUTPUT), 'zip', root_dir=OUTPUT)
print('Checkpoint ZIP:', archive)
# Chạy hai dòng sau nếu muốn tải ZIP về máy:
# from google.colab import files
# files.download(archive)
'''),
]
for index, item in enumerate(cells):
    item['id'] = f'combined-{index:02d}'
    if item['cell_type'] == 'code':
        compile(''.join(item['source']), 'notebook-cell', 'exec')
notebook = {'nbformat': 4, 'nbformat_minor': 5, 'metadata': {
    'colab': {'name': '02_Train_Combined_ABSA_PhoBERT.ipynb'},
    'kernelspec': {'name': 'python3', 'display_name': 'Python 3'},
    'language_info': {'name': 'python'}, 'accelerator': 'GPU'}, 'cells': cells}
target = root / 'notebooks/02_Train_Combined_ABSA_PhoBERT.ipynb'
target.parent.mkdir(exist_ok=True)
target.write_text(json.dumps(notebook, ensure_ascii=False, indent=2), encoding='utf-8')
print('Generated notebook; syntax validated:', target)
