"""Generate a standalone Colab notebook from the shared preparation pipeline."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
pipeline = (root / "ai/prepare_fashion.py").read_text(encoding="utf-8")
pipeline = pipeline.split('\nif __name__ == "__main__":')[0]

def cell(kind, text):
    result = {"cell_type": kind, "metadata": {}, "source": text.splitlines(keepends=True)}
    if kind == "code":
        result.update(execution_count=None, outputs=[])
    return result

cells = [
    cell("markdown", """# DACN2 — Chuẩn bị Vietnamese FashionReviews trên Colab
Chạy lần lượt các ô bằng **Runtime → Run all**. Notebook độc lập, không cần repo trên máy.
Bước này tải và chuẩn hóa dữ liệu ABSA; **chưa huấn luyện PhoBERT** và không tạo tập test từ dữ liệu tăng cường chưa xác minh.
CPU đủ cho bước này. Khi huấn luyện PhoBERT ở notebook tiếp theo mới cần chọn GPU.
Dữ liệu nguồn: https://huggingface.co/datasets/vinhplaykennen/FashionReviews
"""),
    cell("code", pipeline),
    cell("markdown", """## 1. Chọn nơi lưu
Mặc định lưu vào `/content/DACN2`, mất khi phiên Colab bị xóa. Bật `USE_DRIVE` để lưu lâu dài trong Google Drive; Colab sẽ yêu cầu bạn đăng nhập cấp quyền Drive.
"""),
    cell("code", """USE_DRIVE = False
if USE_DRIVE:
    from google.colab import drive
    drive.mount('/content/drive')
    BASE = Path('/content/drive/MyDrive/DACN2')
else:
    BASE = Path('/content/DACN2')
RAW = BASE / 'data/raw/fashionreviews'
OUTPUT = BASE / 'data/processed/fashionreviews'
print('Thư mục làm việc:', BASE)
"""),
    cell("markdown", """## 2. Tải dữ liệu
Lưu revision và checksum để truy vết phiên bản. Không cần token cho nguồn công khai này.
"""),
    cell("code", """manifest = download(RAW)
print(json.dumps(manifest, ensure_ascii=False, indent=2))
"""),
    cell("markdown", """## 3. Chuẩn hóa và loại trùng
Giữ nhãn gốc, không gộp `not_mentioned` với `neutral`. Nhãn dịch vụ và kiểu dáng giữ ở mức gộp của nguồn.
Nếu đã có tập validation/test gán tay JSONL có trường `text`, thêm đường dẫn vào `EXCLUDE` để loại review trùng khỏi train.
Đây mới là kiểm tra trùng sau chuẩn hóa chữ/ khoảng trắng; chưa phát hiện gần trùng hay liên hệ giữa mẫu gốc và bản tăng cường.
"""),
    cell("code", """EXCLUDE = []  # Ví dụ: [BASE / 'data/gold/test.jsonl']
report = prepare(RAW, OUTPUT, EXCLUDE)
print(json.dumps(report, ensure_ascii=False, indent=2))
assert report['train_rows'] > 0, 'Không có mẫu train hợp lệ'
assert report['validation_test_created'] is False
"""),
    cell("markdown", "## 4. Xem mẫu và kiểm tra nhãn"),
    cell("code", """from itertools import islice
for example in islice(read_jsonl(OUTPUT / 'train.jsonl'), 3):
    assert example['gold'] is False
    assert example['spam_label'] is None
    assert set(example['aspects'].values()).issubset(set(LABELS.values()))
    print(json.dumps(example, ensure_ascii=False, indent=2))
"""),
    cell("markdown", """## 5. Xuất kết quả
Tệp ZIP gồm dữ liệu chuẩn hóa, báo cáo, các mẫu lỗi/xung đột và manifest nguồn.
Không đăng công khai tệp dữ liệu trước khi kiểm tra quyền sử dụng và nguồn gốc.
"""),
    cell("code", """import zipfile
archive = BASE / 'fashionreviews_prepared.zip'
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as bundle:
    for path in sorted(OUTPUT.glob('*')):
        if path.is_file():
            bundle.write(path, arcname='processed/' + path.name)
    bundle.write(RAW / 'manifest.json', arcname='manifest.json')
print('Đã lưu:', archive)
"""),
    cell("code", """# Tải ZIP về máy. Bỏ qua ô này nếu đã lưu vào Drive và chưa cần tải.
from google.colab import files
files.download(str(archive))
"""),
    cell("markdown", """## Bước tiếp theo
Chuẩn hóa Vi-CloABSA và ABSA son môi; chốt bộ nhãn tương thích và tập validation/test gán tay độc lập.
Sau đó chạy baseline và fine-tune PhoBERT, so sánh có/không bổ sung FashionReviews trên cùng tập test.
Không dùng nguồn bổ sung chưa xác minh làm chuẩn đánh giá; không dùng các nhãn ABSA làm nhãn spam.
"""),
]
notebook = {"nbformat": 4, "nbformat_minor": 5, "metadata": {
    "colab": {"name": "01_FashionReviews_Data_Preparation.ipynb"},
    "kernelspec": {"name": "python3", "display_name": "Python 3"},
    "language_info": {"name": "python"}}, "cells": cells}
for index, item in enumerate(cells):
    item['id'] = f'cell-{index:02d}'
target = root / 'notebooks/01_FashionReviews_Data_Preparation.ipynb'
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(json.dumps(notebook, ensure_ascii=False, indent=2), encoding='utf-8')
for item in cells:
    if item['cell_type'] == 'code':
        compile(''.join(item['source']), str(target), 'exec')
print('Notebook generated; all code cells pass syntax validation.')
