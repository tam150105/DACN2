"""Build a CPU-only Colab package that reuses the existing teacher pass."""
import ast
import json
from pathlib import Path
import zipfile
from ai.skincare35k_context_revision import digest, VERSION

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'artifacts/skincare35000_context_revision_20261027'


def main():
    if OUT.exists():
        raise FileExistsError('Preserve published package')
    OUT.mkdir()
    files = {f'ai/{n}': ROOT/'ai'/n for n in (
        '__init__.py', 'skincare_teacher_draft.py', 'skincare35k_context_revision.py')}
    files['data/weak_drafts_15216.jsonl'] = ROOT/'data/processed/skincare35000_candidates_20261027/weak_drafts_15216.jsonl'
    contract = {n: digest(p) for n, p in files.items()}
    archive = OUT/'skincare35k_context_revision.zip'
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, p in files.items():
            z.write(p, n)
        z.writestr('contract.json', json.dumps(contract, indent=2))
    cells = []

    def cell(kind, text):
        if kind == 'code':
            ast.parse(text)
        c = {'cell_type': kind, 'id': f'context-{len(cells):02d}', 'metadata': {},
             'source': text.splitlines(keepends=True)}
        if kind == 'code':
            c.update(execution_count=None, outputs=[])
        cells.append(c)

    cell('markdown', '''# 14 — Sửa nhãn nháp skincare 35k bằng ngữ cảnh
Upload ZIP đi kèm vào thư mục DACN2_ABSA_TRAIN. Mở một session Colab mới, CPU là đủ.
Đọc lại chunk của r15_pass1, kiểm checksum và thứ tự 15.216 ứng viên rồi tái hợp nhất với quy tắc mới.
Không chạy lại model, không train, không đọc validation/test. Ngưỡng vẫn 0,90.
Tất cả nhãn vẫn là đề xuất cần rà, không tự chuyển thành human gold hay eligible_for_training.
Output là thư mục riêng; nếu đã tồn tại, chọn PASS_ID mới, không xóa kết quả cũ.
''')
    cell('code', f'''from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import hashlib,json,zipfile,sys,os
BASE=Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN')
ARCHIVE=BASE/'{archive.name}'
def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
assert sha(ARCHIVE)=='{digest(archive)}','ZIP chưa đúng phiên bản hoặc chưa upload xong'
WORK=Path('/content/DACN2_SKIN35K_CONTEXT'); WORK.mkdir(exist_ok=True)
with zipfile.ZipFile(ARCHIVE) as z:
    assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
    z.extractall(WORK)
for name,h in json.loads((WORK/'contract.json').read_text()).items():
    assert sha(WORK/name)==h,name
assert 'ai' not in sys.modules,'Dùng session Colab mới để tránh module cũ'
sys.path.insert(0,str(WORK));os.chdir(WORK)
''')
    cell('code', '''from ai.skincare35k_context_revision import revise_saved_pass
SOURCE=BASE/'annotation/skincare35000_20261027/r15_pass1'
PASS_ID='context_v3_pass1'
OUTPUT=SOURCE.parent/PASS_ID
summary=revise_saved_pass(SOURCE,WORK/'data/weak_drafts_15216.jsonl',OUTPUT)
print(json.dumps(summary,ensure_ascii=False,indent=2))
print('Kết quả:',OUTPUT)
print('Đọc changed_rows.jsonl và quarantine_candidates.jsonl. Chưa train.')
''')
    nb = {'cells': cells, 'metadata': {'kernelspec': {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'}},
          'nbformat': 4, 'nbformat_minor': 5}
    notebook = OUT/'14_Revise_Skincare35000_Context.ipynb'
    notebook.write_text(json.dumps(nb, ensure_ascii=False, indent=2), encoding='utf-8')
    (ROOT/'notebooks/train_only'/notebook.name).write_bytes(notebook.read_bytes())
    (OUT/'package_manifest.json').write_text(json.dumps({'revision': VERSION,
        'archive_sha256': digest(archive), 'notebook_sha256': digest(notebook), 'files': contract}, indent=2), encoding='utf-8')
    (OUT/'README.md').write_text('''# Bản sửa đề xuất nhãn skincare 35k

Upload `skincare35k_context_revision.zip` và `14_Revise_Skincare35000_Context.ipynb` lên DACN2_ABSA_TRAIN. Mở notebook trên Colab session mới và chạy từ đầu; không cần GPU hoặc cài thư viện.

Notebook dùng dự đoán đã lưu tại annotation/skincare35000_20261027/r15_pass1, ghi kết quả sang context_v3_pass1. Chunk thiếu, thay đổi checksum hoặc sai dữ liệu sẽ dừng. Không sửa dự đoán gốc, checkpoint, validation/test hoặc snapshot train.

Lượt chạy local chỉ sửa weak-rule drafts của toàn bộ 15.216 ứng viên: 48 câu thay đổi đề xuất, 13 câu có cờ nội dung cần rà (4 cờ mới: 2 SMS, 1 đề thi, 1 review đèn; 9 cờ có sẵn). Cờ có thể báo nhầm, ví dụ SKIN-35K-04239 thực sự nói về giao hàng và quà tặng skincare. Chưa tự loại hoặc tuyển thay thế. Số liệu này chưa phải kết quả hợp nhất teacher trên toàn bộ Drive.

Bản v1/v2 là thử nghiệm local, không sử dụng. Bản phát hành này là context-v3.

Đã kiểm tra phủ định, cập nhật sau hai tuần, phân biệt “kem” với “kém”, tác dụng phụ, ngữ cảnh chờ thêm, đối chiếu sản phẩm, dữ liệu bị cắt và không tự chấp nhận nhãn. Quy tắc vẫn có thể sai; không coi số thay đổi là độ chính xác.
''', encoding='utf-8')
    print(notebook)
    print(archive)


if __name__ == '__main__':
    main()
