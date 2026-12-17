"""Verify prepared artifacts against user-accepted annotations and write readable statistics."""
import json
from collections import Counter
from ai.prepare_skincare_v2_stage import OUT, QC, PILOT, CONFIG, ROOT, ASPECTS, CLASSES, NEW_HEADS, vector, sha


def main():
    manifest=json.loads((OUT/'manifest.json').read_text(encoding='utf-8'))
    for filename,digest in manifest['inputs_sha256'].items():
        assert sha(ROOT/filename)==digest
    qc=json.loads(QC.read_text(encoding='utf-8'))
    accepted={r['pilot_id']:r for r in qc['records'] if r['content_qc']['decision']=='retain'}
    pilot={r['pilot_id']:r for r in json.loads(PILOT.read_text(encoding='utf-8'))}
    taxonomy=json.loads((OUT/'taxonomy_v2.json').read_text(encoding='utf-8'))
    baseline=json.loads(CONFIG.read_text(encoding='utf-8'))
    assert taxonomy['aspects'][:13]==baseline['aspects']
    assert taxonomy['aspects'][13:]==NEW_HEADS
    examples=[json.loads(line) for line in (OUT/'pilot_development_288.jsonl').read_text(encoding='utf-8').splitlines()]
    assert len(examples)==288 and set(r['id'] for r in examples)==set(accepted)
    for r in examples:
        original=accepted[r['id']]
        assert r['semantic_labels']==original['labels']
        assert r['text']==original['content']
        assert r['labels']==vector(original['labels'],taxonomy['aspects'])
        assert r['original_reviewed']==original['reviewed'] and not r['gold']
        assert not r['protected_holdout_exact_conflict']
        assert not {'sampling_rating','sampling_band','rating','rating_star'} & r.keys()
    batch=json.loads((OUT/'batch2_annotation_500.json').read_text(encoding='utf-8'))
    selected=[json.loads(line) for line in (OUT/'batch2_selection_provenance.jsonl').read_text(encoding='utf-8').splitlines()]
    assert len(batch['records'])==500 and len(selected)==500
    byid={r['annotation_id']:r for r in selected}
    assert len(byid)==500
    for r in batch['records']:
        original=byid[r['pilot_id']]
        assert r['labels']=={} and r['reviewed'] is False
        assert r['content']==original['content'] and r['text_hash']==original['text_hash']
        assert not {'sampling_rating','sampling_band','rating','rating_star','selection_hints','selection_target'} & r.keys()
    assert not {r['text_hash'] for r in selected} & {r['text_hash'] for r in pilot.values()}
    assert sha(OUT/'batch2_annotation_500.json')==sha(ROOT/'frontend/public/annotation/batch2-500.json')
    report=json.loads((OUT/'preparation_report.json').read_text(encoding='utf-8'))
    observed=Counter(v for r in examples for v in r['labels'])
    assert dict(observed)=={int(k):v for k,v in report['vector_label_counts'].items()}
    assert sum(observed.values())==288*17 and observed[-100]==288*9+1
    names={'skincare_texture':'Kết cấu/thẩm thấu','skincare_effectiveness':'Hiệu quả',
           'skin_suitability':'Phù hợp với da','skin_reaction':'Phản ứng trên da',
           'smell':'Mùi','price':'Giá','packing':'Đóng gói','shipping':'Giao hàng'}
    lines=[]
    for a in ASPECTS:
        c=report['pilot_label_distribution'][a]
        lines.append('| '+names[a]+' | '+' | '.join(str(c[v]) for v in CLASSES+['uncertain'])+' |')
    (OUT/'README.md').write_text('''# Chuẩn hóa pilot và chuẩn bị đợt 2 — 22/10/2026

## Đã làm

- Giữ đúng nhãn người dùng chốt trong final1.json, không dùng bản đề xuất sửa nhãn của trợ lý.
- Loại 12 câu theo content QC v2; xuất 288 review dạng vector 17 đầu, giữ nguyên thứ tự 13 đầu baseline, append bốn đầu skincare.
- Chỉ bốn đầu chung và bốn đầu skincare có nhãn trên mỗi review skincare. Chín đầu cũ không liên quan để -100. Một ô uncertain (P0170/effectiveness) cũng để -100. Tổng 2.303 ô có giám sát; chưa tính loss, chưa train.
- Trạng thái duyệt gốc được giữ trong original_reviewed; quyết định chấp nhận nhãn toàn bộ từ người dùng được ghi ở manifest. Không tự coi các câu chưa bấm Enter là đã được hai người gán độc lập; gold=false.

## Phân bố nhãn trong 288 câu

| Khía cạnh | Không đề cập | Tiêu cực | Trung lập | Tích cực | Phân xử/mask |
|---|---|---|---|---|---|
'''+ '\n'.join(lines)+'''

Phù hợp da và phản ứng có ít câu được đề cập hơn kết cấu/hiệu quả, nên đợt tuyển kế tiếp ưu tiên dấu hiệu hai đầu này. Các con số là support theo nhãn đã chốt, không phải chứng nhận nhãn chính xác.

## Đợt 2: 500 review chưa gán nhãn

- Kem dưỡng 167, serum 166, chống nắng 167; 154 item, tối đa 6 câu/item.
- Mục tiêu tuyển: phản ứng 120, hợp da 105, hiệu quả 90, kết cấu 60, mùi 45, giá 36, không ràng buộc dấu hiệu 44. Một câu có thể nhắc nhiều đầu; đây là mục tiêu lấy mẫu, không phải nhãn model.
- Dùng từ khóa và phân tầng điểm nguồn chỉ để tuyển mẫu; annotator không thấy sao/điểm nguồn hoặc gợi ý nhãn. Nhãn cả 500 câu để trống, không tự điền not_mentioned.
- Loại nguyên văn trùng toàn bộ 300 pilot (kể cả 12 câu rác); đối chiếu lại sáu file holdout gồm ABSA nguồn, combined và public_v2_grouped validation/test. Không có xung đột exact trong batch hoặc 288 pilot. Có thêm một văn bản pool xung đột với holdout mới, đã bị bỏ khi tuyển.
- So gần trùng Jaccard token >=0,9 trong pilot+batch được tuyển. Chưa so gần trùng toàn bộ holdout/toàn pool; chưa kết luận chống rò rỉ đầy đủ.
- Lọc nội dung bằng dấu hiệu chỉ là triage, chưa bảo đảm cả 500 câu sạch. Vẫn cần người đọc và đánh dấu rác nếu gặp.

## Giới hạn chia tập cần giải quyết

Pool có 155 item, pilot đã chạm cả 155. Không còn item mới trong pool để giả định batch 2 là test độc lập theo sản phẩm. Vì pilot đã được dùng sửa guideline và batch 2 tuyển có chủ đích, cả hai được đánh dấu development, chưa chia train/validation/test và không gọi là test cuối.

Muốn đánh giá xác nhận theo sản phẩm chưa thấy cần nguồn/item mới chưa dùng phát triển. Nếu chọn đánh giá trên sản phẩm đã thấy, phải chốt giao thức riêng và báo rõ giới hạn, không gọi đó là product-independent test. Không tự đổi nhãn/split public test hiện có để làm đẹp metric.

## Các file và cách tiếp tục

- taxonomy_v2.json: thứ tự 17 đầu và mã lớp. Đây là cấu hình dữ liệu; code model train/inference hiện vẫn 13 đầu, chưa được nâng cấp trong tác vụ này.
- pilot_development_288.jsonl: bản dữ liệu vector phát triển, không tự được nạp train mặc định.
- batch2_annotation_500.json: dữ liệu trình gán nhãn; ID SKIN-B2-0001…0500, dataset ID riêng.
- batch2_selection_provenance.jsonl: truy vết nguồn, metadata tuyển; không dùng làm đầu vào model hay hiển thị sao cho người gán.
- preparation_report.json, manifest.json: số liệu, seed và hash đầu vào.

Mở http://127.0.0.1:5173/annotate.html?batch=2 để gán đợt 2. Web lưu riêng theo dataset ID, không ghi đè pilot. Phím và cách xuất JSON như cũ. Đợt này chưa có AI gán nháp.

Sau khi gán/QC đợt này, có tối đa 788 review phát triển trước khi trừ thêm mẫu bị loại; còn khoảng 4.212 để tiến tới mục tiêu 5.000. 5.000 vẫn là mục tiêu quy mô, không đảm bảo mỗi khía cạnh/lớp có đủ support. Cần chốt nguồn eval mới trước khi quảng bá bộ 5.000 là train/validation/test chuẩn.

## Kiểm tra

5 unit test cho mapping đầu, giữ unknown và mask uncertain, từ chối mã số nguồn, so gần trùng. Verify artifact kiểm tra nhãn bằng bản gốc người dùng chốt, exclusions, hash/text, thứ tự đầu, metadata không lộ sao trong annotator, bản public bằng file chuẩn và tách dataset. Không dùng kiểm tra kỹ thuật này làm metric AI.
''',encoding='utf-8')
    print('Verified: 288 accepted labels preserved, 17-head vectors, 12 excluded, 500 blank separate records, immutable source hashes.')


if __name__=='__main__':
    main()
