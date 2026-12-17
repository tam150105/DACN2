import json
import re
from pathlib import Path
from collections import Counter

selected = json.loads(Path("scratch/audit_110_selected.json").read_text(encoding="utf-8"))

# We will build an expert rule & contextual annotator for Vietnamese Skincare reviews
# to evaluate ground truth and correct systematic errors.

def clean_template_noise(text):
    # Separate Shopee template headers from user text
    # e.g., "Công dụng:chống nắng Mùi hương:thơm Dành cho da:dầu mụn ..."
    pattern = r'(Công dụng|Mùi hương|Hương thơm|Dành cho da|Phù hợp với loại da|Kinh nghiệm sử dụng|Làm đẹp|Lợi ích|Bao bì|Thành phần|Khả năng thẩm thấu|Mẹo)\s*:\s*([^:\n]+?)(?=(Công dụng|Mùi hương|Hương thơm|Dành cho da|Phù hợp với loại da|Kinh nghiệm sử dụng|Làm đẹp|Lợi ích|Bao bì|Thành phần|Khả năng thẩm thấu|Mẹo)\s*:|$)'
    matches = dict(re.findall(r'(Công dụng|Mùi hương|Hương thơm|Dành cho da|Phù hợp với loại da|Kinh nghiệm sử dụng|Làm đẹp|Lợi ích|Bao bì|Thành phần|Khả năng thẩm thấu|Mẹo)\s*:\s*([^:\n]+)', text, flags=re.IGNORECASE))
    return matches

print("Auditing 110 samples...")
