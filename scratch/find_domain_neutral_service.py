import csv, json, re
from pathlib import Path
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_pilot import tokens
from ai.prepare_skincare_evaluation import PrefixNearIndex

snap = Path('data/processed/bamibert_skincare_50k_v2_audit_20261112')
all_hashes = set()
used_products = set()
holdout_and_train_records = []

for s in ('train', 'validation', 'test'):
    with (snap / f'{s}.jsonl').open(encoding='utf-8') as f:
        for line in f:
            if line.strip():
                r = json.loads(line)
                all_hashes.add(r['text_hash'])
                all_hashes.add(fingerprint(r['text']))
                if r.get('product_name'):
                    used_products.add(r['product_name'])

# Words that betray skincare/cosmetics domain
SKINCARE_WORDS = re.compile(
    r'\b(da|kem|serum|mụn|thoa|bôi|dưỡng|sữa rửa mặt|srm|tẩy trang|chống nắng|kcn|toner|'
    r'mặt nạ|mask|bông|tẩy da chết|mùi|hương|thấm|nhờn|rít|bết|dị ứng|kích ứng|nâng tông|'
    r'nâng tone|cấp ẩm|kiềm dầu|lỗ chân lông|trắng|sáng da|mờ thâm|retinol|b5|ha|niacinamide|'
    r'son|môi|màu son|lì|bóng|chai|lọ|tuýp|hũ|ml|spf)\b',
    re.IGNORECASE
)

csv_p = Path('data/raw/vietnamese-skincare-reviews/raw_source/reviews_final_cleaned.csv')
recovery_candidates = []
mixed_candidates = []
complaint_candidates = []
praise_candidates = []

seen_h = set()
with csv_p.open(encoding='utf-8', newline='') as f:
    reader = csv.DictReader(f)
    for idx, r in enumerate(reader, 2):
        if r['product_name'] in used_products:
            continue
        txt = r['comment'].strip()
        if len(txt) < 25 or len(txt) > 350:
            continue
        if SKINCARE_WORDS.search(txt):
            continue
        # Also skip Shopee boilerplate headers like "Bao bì:" or "Công dụng:" or "Mùi hương:"
        if re.search(r'(công dụng|mùi hương|dành cho da|hương thơm|lợi ích|làm đẹp|kinh nghiệm sử dụng)\s*:', txt, re.I):
            continue
        h = fingerprint(txt)
        if h in all_hashes or h in seen_h:
            continue
        seen_h.add(h)
        tl = txt.lower()
        # Check strata
        if any(w in tl for w in ['giao thiếu', 'thiếu hàng', 'giao nhầm', 'giao sai', 'bị lỗi', 'bị vỡ', 'bị bể']) and any(w in tl for w in ['hoàn tiền', 'gửi bù', 'giao bù', 'giải quyết', 'xử lý', 'nhiệt tình', 'xin lỗi', 'đổi trả', 'hỗ trợ']):
            recovery_candidates.append((idx, txt))
        elif any(w in tl for w in ['thông cảm', 'nhưng không sao', 'nhưng ko sao', 'tạm chấp nhận', 'do dịch', 'do mưa', 'do bão', 'hơi lâu nhưng', 'giao chậm nhưng', 'đóng gói kỹ nhưng giao', 'giao nhanh nhưng đóng gói']):
            mixed_candidates.append((idx, txt))
        elif any(w in tl for w in ['thái độ', 'cộc lốc', 'ném hàng', 'không trả lời', 'ko rep', 'không rep', 'làm ăn chán', 'vô trách nhiệm', 'giao thiếu', 'đóng gói sơ sài', 'đóng gói cẩu thả', 'móp méo']):
            complaint_candidates.append((idx, txt))
        elif any(w in tl for w in ['tư vấn nhiệt tình', 'phục vụ chu đáo', 'giao hàng đúng theo yêu cầu', 'hỗ trợ nhiệt tình', 'shipper thân thiện', 'shipper nhiệt tình']):
            praise_candidates.append((idx, txt))

print('Found domain-neutral unseen-product candidates:')
print('  recovery_candidates:', len(recovery_candidates))
for _, t in recovery_candidates[:10]:
    print('   [REC]', t)
print('  mixed_candidates:', len(mixed_candidates))
for _, t in mixed_candidates[:10]:
    print('   [MIX]', t)
print('  complaint_candidates:', len(complaint_candidates))
for _, t in complaint_candidates[:8]:
    print('   [NEG]', t)
print('  praise_candidates:', len(praise_candidates))
for _, t in praise_candidates[:8]:
    print('   [POS]', t)
