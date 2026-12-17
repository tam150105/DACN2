"""Build a self-contained Colab notebook for a small, unlabelled Shopee pilot."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def cell(kind, source):
    result = {'cell_type': kind, 'metadata': {}, 'source': source.splitlines(keepends=True)}
    if kind == 'code':
        result.update(execution_count=None, outputs=[])
    return result


module = (ROOT / 'ai/collect_reviews.py').read_text(encoding='utf-8')
cells = [
    cell('markdown', '''# Thu thập mẫu Shopee cho fine-tune lần 2

Đây là notebook **thu thập review chưa gán nhãn**, không train và không sửa model.
Mục tiêu ban đầu: tối đa 50 review quần áo + 50 review son môi. Chạy CPU trên Colab.

Endpoint website không có bảo đảm hoạt động; nếu bị chặn, yêu cầu đăng nhập hoặc
robots.txt không cho phép, notebook dừng và lưu báo cáo. Không dùng cookie, proxy,
giải CAPTCHA hoặc retry để vượt chặn. Kiểm tra điều khoản sử dụng nguồn trước khi chạy.
TikTok chưa được triển khai crawler. Chưa có link sản phẩm nên chưa chạy thu thập thật.

Mẫu theo thứ tự website, không ngẫu nhiên và có thể thiên về một sản phẩm. Muốn đa dạng,
đặt giới hạn nhỏ hơn và chạy các nhóm sản phẩm riêng. Chưa kiểm tra gần trùng.
'''),
    cell('code', 'from google.colab import drive\ndrive.mount("/content/drive")\n'),
    cell('code', 'from pathlib import Path\nimport sys\nWORK = Path("/content/DACN2_collection")\n(WORK/"ai").mkdir(parents=True, exist_ok=True)\n(WORK/"ai/__init__.py").touch()\n(WORK/"ai/collect_reviews.py").write_text(' + repr(module) + ', encoding="utf-8")\nsys.path.insert(0, str(WORK))\nfrom ai.collect_reviews import collect\n'),
    cell('markdown', '''## Nhập link sản phẩm

Điền tên sản phẩm và link đầy đủ dạng `https://shopee.vn/ten-san-pham-i.SHOPID.ITEMID`
hoặc `https://shopee.vn/product/SHOPID/ITEMID`. Mở link rút gọn trong trình duyệt để
lấy link đầy đủ; notebook không tự giải link rút gọn. `beauty` ở đây chỉ son môi.
'''),
    cell('code', '''PRODUCTS = [
    {"industry": "fashion", "product_name": "Bộ đồ thể thao nam TOPMEN T-01", "url": "https://shopee.vn/product/998892038/27707238846"},
    # {"industry": "beauty", "product_name": "[Tên son]", "url": "[Link đầy đủ]"},
]
BASE = Path("/content/drive/MyDrive/DACN2_ABSA_TRAIN")
PUBLIC = BASE/"snapshots/public_v1"
assert PRODUCTS, "Điền link sản phẩm trước khi chạy; không dùng ID mẫu."
assert PUBLIC.is_dir(), "Chưa tìm thấy snapshot lần 1 trên Drive."
'''),
    cell('code', '''from datetime import datetime, timezone
import uuid
OUTPUT = BASE/"stage2_collection"/(datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")+"_"+uuid.uuid4().hex[:6])
print("Thư mục kết quả:", OUTPUT)
report = collect(PRODUCTS, OUTPUT, limit_per_industry=50, max_pages=5, snapshot=PUBLIC)
print(report)
'''),
    cell('markdown', '''## Đọc kết quả trước khi gán nhãn

- `collection_report.json`: trạng thái, số lượng thực tế, số review trùng/vắng nội dung.
  `finished` chỉ nghĩa đã kết thúc duyệt, không bảo đảm đủ 100 review; xem `targets_met`.
- `reviews_unlabeled.jsonl`: văn bản gốc và nguồn; chưa có nhãn, chưa là gold.
- `annotation_draft.csv`: bản nháp để đọc và gán thử 13 khía cạnh. Ô nhãn để trống,
  không tự điền 0. `0=không đề cập`, `1=tiêu cực`, `2=trung lập`, `3=tích cực`.

Không lưu tên/tài khoản tác giả. Văn bản vẫn có thể chứa số điện thoại hoặc thông tin
cá nhân: rà soát và tạo bản đã ẩn danh trước khi gán nhãn/chia sẻ. Không công khai file gốc.
CSV là bản nháp, chưa phải định dạng nhập stage-2 đã xét duyệt của workflow hiện có.
Sau khi chốt hướng dẫn, hai người gán độc lập, đối chiếu bất đồng; giữ riêng nhãn A/B/final.
Kiểm tra gần trùng và nhóm sản phẩm trước khi chia train/validation/test. Không dùng 100
review thử này để khẳng định đã có tập test chuẩn 300–500 review mỗi ngành.

Nếu bị chặn: đọc báo cáo, dùng dữ liệu được shop cung cấp/xuất hoặc nguồn công khai đã
xác minh; không coi một thư mục rỗng là thu thập thành công.
'''),
]
target = ROOT / 'notebooks/stage2/00_Collect_Shopee_Pilot.ipynb'
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(json.dumps({'cells': cells, 'metadata': {'kernelspec': {
    'display_name': 'Python 3', 'language': 'python', 'name': 'python3'},
    'language_info': {'name': 'python'}}, 'nbformat': 4, 'nbformat_minor': 5},
    ensure_ascii=False, indent=2), encoding='utf-8')
print(target)
