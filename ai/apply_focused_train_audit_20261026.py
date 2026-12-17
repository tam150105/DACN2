"""Publish an auditable train-only correction overlay; preserve the frozen snapshot."""
import hashlib
import json
from collections import Counter
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/focused_train_audit_20261026'
DATA=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
GUIDE=ROOT/'docs/ABSA_FOCUSED_BOUNDARIES_20261026.md'
DECISIONS='''0|-100|quality_hold|Thông báo nhận hàng kèm chuỗi ký tự rác dài; tách rà chất lượng thay vì tự thêm neutral vào train.
1|1|delay_complaint|Giao hơi lâu là lời chê, phần sản phẩm hợp giá không phủ định shipping.
2|2|complete_neutral|Giao đúng và hài lòng chung chưa có khen tốc độ riêng, giữ neutral.
3|3|speed_positive|Nhanh hơn dự kiến, hai bữa đã có là khen giao nhận.
4|2|complete_neutral|Hàng không sai hay thiếu sót là kết quả giao nhận được kể, không phải absence.
5|1|delay_complaint|Hơn một tháng mới nhận là than thời gian chờ trong ngữ cảnh này.
6|2|duration_neutral|Chỉ kể nhận sau hai tuần, chưa có thái độ với tốc độ rõ.
7|3|speed_positive|Giao siêu nhanh là lời khen rõ.
8|2|complete_neutral|Giao đúng hàng mô tả kết quả, không tự nhận cảm xúc khen son.
9|1|delay_complaint|Đúng mẫu nhưng thời gian hơi lâu, giữ ý chê tốc độ.
10|2|complete_neutral|Giao đúng màu có đề cập trung lập; chê màu son thuộc đầu khác.
11|3|speed_positive|Tương đối nhanh là đánh giá tích cực về giao hàng.
12|2|complete_neutral|Giao đúng màu là thông tin giao nhận, không phải vắng mặt.
13|1|delay_complaint|Khá lâu là lời chê, năm sao chung không xóa lời chê riêng.
14|2|complete_neutral|Giao đủ và đúng hàng được nêu trung lập.
15|2|complete_neutral|Chỉ giao đủ, khen son và chê màu không là lời khen shipping.
16|0|no_shipping|Lau màu son, gói hàng, mục đích trang trí; regex tuyển nhầm, không có shipping.
17|1|delay_complaint|Giao lâu là lời chê, mua hộ thôi không phải chấp nhận độ trễ.
18|2|accepted_delay|Nêu lâu vì nước ngoài và cũng không sao, thể hiện chấp nhận rõ.
19|3|speed_positive|Tưởng lâu nhưng thực tế nhanh hơn tưởng là lời khen tốc độ.
20|0|no_shipping|Lâu nói độ bám màu, không phải giao hàng; giữ0.
21|1|delay_complaint|Max lâu là phàn nàn mạnh; quà bù thuộc dịch vụ, không xóa lời chê.
22|2|accepted_delay|Tạm chấp nhận nêu rõ sắc thái chấp nhận tốc độ trong bối cảnh.
23|2|accepted_delay|Hơi chậm xíu nhưng không sao: phàn nàn nhẹ được chấp nhận, không đủ positive.
24|0|no_shipping|Lâu trôi và dễ thương nói về son, không phải shipper; giữ0.
25|1|delay_complaint|Hơi chậm là chê, khen đóng gói và shop rep thuộc các đầu khác.
26|-100|mixed_shipping|Lâu nhưng shipper thân thiện là hai sắc thái đối với cùng đầu, mask để không ép neutral.
27|3|speed_positive|Giao nhanh rõ, không bị lời khen giá ảnh hưởng.
28|3|speed_positive|Hàng giao rất nhanh explicit, source0 thiếu nhãn shipping.
29|1|delay_complaint|Giao hơi lâu là chê, đáng chờ vì chất son không biến shipping thành positive.
30|-100|mixed_shipping|Chê thời gian và khen người giao; giữ mixed riêng.
31|3|speed_positive|Son giao nhanh, chê chất son không thay cảm xúc shipping.
32|3|speed_positive|Hàng về nhanh explicit nhưng old0.
33|-100|mixed_shipping|Nhanh nhưng shipper ném hàng làm người mua khó chịu, hai cực cùng phạm vi shipping.
34|3|speed_positive|Nhanh và shipper thân thiện đều tích cực.
35|3|speed_positive|Giao hàng nhanh explicit nhưng old0.
36|3|speed_positive|Thời gian giao hàng nhanh là lời khen rõ.
37|3|speed_positive|Hàng về nhanh lém, old0 bỏ sót nhận xét.
38|3|speed_positive|Giao nhanh nằm ở trường công dụng nhập lệch nhưng vẫn là nội dung review.
39|-100|quality_hold|Review quần/vải trong nguồn son và giao nhanh nhưng thiếu hàng; tách rà chất lượng, không ép nhãn.
40|1|shortage|Giao thiếu hai son là sự cố đang được giao bù, không phải absence.
41|1|shortage|Đã giao thiếu là sự cố; hoàn tiền không phủ định việc giao thiếu.
42|1|shortage|Thiếu son, mã giảm giá để mua lại không làm sự cố trở thành neutral.
43|3|other_product_scope|Chuyện giao nhầm là shop khác; shop hiện tại giao nhanh, giữ positive.
44|1|shortage|Nhiều lần giao thiếu, phàn nàn mạnh rõ ràng nhưng old0.
45|1|shortage|Đặt3 nhận2 và thất vọng là tiêu cực explicit.
46|-100|mixed_shipping|Giao thiếu nhưng khen shipper nhiệt tình, giữ mixed thay neutral.
47|-100|uncertain_scope|Cá nhân giao đủ nhưng cảnh báo shop giao thiếu chung, hàm ý trái chiều khó quy một nhãn.
48|3|explicit_tolerance|Đã mua lần2, ko gây kích ứng da là trải nghiệm dung nạp rõ.
49|-100|other_product_scope|Đã thử lotion không kích ứng nhưng lần này mua cream; chưa đủ gán phản ứng lotion cho cream.
50|1|explicit_adverse|Dị ứng da là phản ứng bất lợi rõ, nhờn rít không che mất sự kiện.
51|-100|hedged_reaction|Ko thấy dị ứng gì nhiều không đồng nghĩa hoàn toàn không dị ứng, có lo sợ sần; câu mơ hồ nên mask.
52|3|explicit_tolerance|Dùng chưa thấy kích ứng hay làm sao cả là tường thuật dung nạp.
53|3|explicit_tolerance|Dùng tối trước và ko bị kích ứng nổi mụn, phần dính/xỉn màu thuộc texture/finish.
54|-100|other_product_scope|Kích ứng do kem Hàn trước đây, sản phẩm hiện tại chưa đánh giá được; không chuyển trải nghiệm sang hàng mới.
55|1|explicit_adverse|Vẫn bị kích ứng, ngứa, lên mụn liên tục là explicit.
56|1|past_adverse|Mới bôi có châm chích rồi sau không còn; ghi nhận phản ứng đã xảy ra, không dùng cải thiện mụn để xóa.
57|2|claim_only|Lời khuyên tránh bôi sát mắt để tránh cay, không kể đã bị cay mắt; có đề cập nhưng chưa quan sát.
58|1|explicit_adverse|Hơi rát châm chích sau bôi được kể rõ dù không nổi mụn.
59|1|past_adverse|Mới dùng ngứa châm chích rồi vài hôm quen, phản ứng ban đầu vẫn được ghi nhận.
60|3|explicit_tolerance|Áp lên da không cay mắt là trải nghiệm rõ với phủ định.
61|1|past_adverse|Ban đầu hơi châm chích là phản ứng explicit; hiệu quả tốt không xóa phản ứng.
62|0|baseline_effect|Đỡ rát da khi đi nắng là hiệu quả làm dịu, không nói phản ứng do sản phẩm.
63|1|explicit_adverse|Châm chích lúc mới bôi là bất lợi rõ.
64|2|not_observed|Hy vọng hàng dùng không dị ứng là mong đợi, chưa có trải nghiệm với hàng này.
65|2|not_observed|Sợ nồng độ phối hợp gây kích ứng là quan ngại, phần dùng thực tế chỉ nói dưỡng ẩm/texture.
66|-100|other_product_scope|Kích ứng do loại tặng kèm còn món chính chưa dùng; chưa biết review thuộc chính xác món nào.
67|2|not_observed|Chưa biết có bị kích ứng không, không gán có hoặc không có phản ứng.
68|2|not_observed|Hi vọng hộp này hợp và không kích ứng; trải nghiệm hộp kem ngày không tự chuyển sang hộp mới.
69|3|explicit_tolerance|Chưa biết công dụng không phủ định câu không gây kích ứng; ráo mặt cho thấy đã bôi.
70|3|explicit_tolerance|Đã hết1 chai không có bị kích ứng; trường Thành phần nhập lệch không đổi nội dung phủ định.
71|2|not_observed|Hy vọng không kích ứng và sẽ chia sẻ sau, chưa kể phản ứng thực tế.
72|3|explicit_tolerance|Thẩm thấu và ko gây kích ứng được kể, chưa biết trắng da thuộc hiệu quả riêng.
73|0|no_reaction|Không hoàn toàn tự nhiên không phải an toàn hay kích ứng; regex tuyển trúng nhầm đoạn hoan toan.
74|1|explicit_adverse|Lên mụn sau dùng; lành tính bổ nghĩa da nền chứ không phải sản phẩm.
75|3|explicit_tolerance|Phản ứng với sản phẩm khác trước đây nhưng cỏ mềm dùng da êm không bị gì; phân biệt đối tượng rõ.
76|0|texture_only|Bết và thành sợi da chết trong lớp bôi chưa đủ suy tổn thương, không kể rát/ngứa.
77|2|claim_only|Quá lành tính với da là đánh giá chung, kích ứng là tình trạng nền được phục hồi; không đủ chứng minh có phản ứng bất lợi.
78|3|explicit_tolerance|Thoa lên serum không bị kích ứng explicit.
79|0|no_reaction|Chỉ tem nhãn, nghi hàng fake và đóng gói; không tự tạo reaction.
80|1|explicit_adverse|Mặt rát ngứa khó chịu sau dùng, có triệu chứng rõ nên không chỉ là texture.
81|0|no_reaction|Khó chịu vì không được quà, không phải cảm giác da.
82|1|explicit_adverse|Có nổi thêm mụn từ lúc dùng, không chỉ bí da; ghi trải nghiệm không khẳng định nguyên nhân y khoa.
83|2|claim_only|Không lo bị kích ứng là lời đảm bảo chung; thiếu tường thuật không bị ở chính người dùng, giữ neutral.
84|3|explicit_tolerance|Không gây kích ứng thêm cho da mặt explicit, không chỉ lời khen nhờn rít.
85|1|explicit_adverse|Cay mắt rất rõ với loại đang dùng; văn mẫu thêm phía sau không xóa bằng chứng thật ở đầu.
86|0|texture_only|Cảm giác nặng mặt thuộc texture, chưa nêu triệu chứng phản ứng.
87|0|baseline_effect|Không cải thiện mụn và dầu hơn là hiệu quả không đạt/texture, chưa đủ gán kích ứng hay nổi mụn mới.
88|0|baseline_effect|Da không còn lên mụn và da dầu mụn là hiệu quả + nền da, không tự suy reaction positive.
89|0|texture_only|Không bí, hợp da mụn là suitability/texture, chưa có bằng chứng reaction riêng.
90|1|explicit_adverse|Mụn nổi nát bét được kể sau sử dụng, vượt khỏi chê bết đơn thuần.
91|2|claim_only|Không mùi nên ko sợ kích ứng là kỳ vọng/suy luận, chưa quan sát không kích ứng.
92|3|explicit_tolerance|Da yếu dùng không bị kích ứng không bị gì rõ, không chỉ lời khen hiệu quả.
93|3|explicit_tolerance|Không bị kích ứng explicit trong trải nghiệm; giảm mụn thuộc đầu hiệu quả riêng.
94|0|baseline_effect|Công dụng giảm mụn là mô tả chức năng, không kể phản ứng sau dùng.
95|1|explicit_adverse|Gây mụn đỏ li ti, so với avene không bị, là trải nghiệm adverse rõ.'''


def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    selected=[json.loads(x) for x in (OUT/'selected_train_cases.jsonl').read_text(encoding='utf-8').splitlines()]
    decisions={}
    for line in DECISIONS.splitlines():
        i,y,kind,note=line.split('|',3)
        assert int(i) not in decisions
        decisions[int(i)]=(int(y),kind,note)
    assert set(decisions)==set(range(96)) and len(selected)==96
    assert sha(DATA/'manifest.json')=='6c5e43651b499be17cc2013c438971b5a9185d0f130f66ddc72e592340864be5'
    aspects=json.loads((DATA/'manifest.json').read_text(encoding='utf-8'))['aspects']
    train={r['id']:r for r in map(json.loads,(DATA/'train.jsonl').read_text(encoding='utf-8').splitlines())}
    validation={r['text_hash'] for r in map(json.loads,(DATA/'validation.jsonl').read_text(encoding='utf-8').splitlines())}
    audit=[];delta=[];preview=[]
    for r in selected:
        y,kind,note=decisions[r['index']]
        original=train[r['id']]; index=aspects.index(r['aspect'])
        assert r['text_hash']==original['text_hash'] and r['text']==original['text']
        assert r['text_hash'] not in validation and original['split']=='train'
        assert original['labels'][index]==r['current_label'] and y in (-100,0,1,2,3)
        a={**r,'new_label':y,'category':kind,'reason':note,'assistant_reviewed':True,'human_confirmed':False,
            'gold':False,'guideline_sha256':sha(GUIDE),'applied_to_parent':False}
        audit.append(a)
        if y!=r['current_label']:
            delta.append(a)
            labels=list(original['labels']); labels[index]=y
            assert all(x==z for j,(x,z) in enumerate(zip(labels,original['labels'])) if j!=index)
            preview.append({**original,'labels':labels,'parent_labels':original['labels'],
                'focused_audit':a,'gold':False,'usage':'reviewed_delta_preview_not_standalone_training_dataset'})
    for name,records in [('audit_96.jsonl',audit),('correction_delta.jsonl',delta),('changed_train_rows_preview.jsonl',preview)]:
        (OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in records),encoding='utf-8')
    summary={'selected_and_assistant_reviewed':96,'changed_target_cells':len(delta),
        'unchanged_target_cells':96-len(delta),'newly_resolved_unknown':sum(r['current_label']==-100 and r['new_label']!=-100 for r in delta),
        'masked_after_review':sum(r['new_label']==-100 for r in delta),'by_source':dict(Counter(r['source'] for r in delta)),
        'categories':dict(Counter(r['category'] for r in audit)),'parent_manifest_sha256':sha(DATA/'manifest.json'),
        'guideline_sha256':sha(GUIDE),'parent_modified':False,'test_read':False,'training_started':False,
        'review_scope':'96 targeted train examples, not all 6584 queue rows; assistant review is not independent gold',
        'training_ready':False,'next_gate':'Audit remainder of relevant patterns, verify no validation-near-duplicates and assemble immutable snapshot before fitting.'}
    (OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    lines=['# Rà train tập trung — 26/10/2026','',
        'Đã đọc từng câu trong lô96:48 son và48 skincare, tuyển theo12 kiểu lỗi. Regex chỉ tuyển ứng viên; quyết định dưới đây xét toàn văn. Các ca regex tuyển nhầm cũng được giữ trong nhật ký để chứng minh không gán theo từ khóa.', '',
        f"Có {len(delta)} ô nhãn thay đổi trong bản delta, còn {96-len(delta)} giữ nguyên. Đây chưa phải toàn bộ hàng đợi6584 câu đã được rà.", '',
        'Snapshot gốc/validation/test không sửa. Không đưa96 câu này thành96 review mới: chỉ thay đúng ô của ID hiện có khi lắp snapshot sau. Mọi đầu khác giữ nguyên, unknown không tự đổi thành absence. Các preview không phải một tập train hoàn chỉnh.', '',
        'Quy tắc: [ABSA_FOCUSED_BOUNDARIES_20261026.md](../../docs/ABSA_FOCUSED_BOUNDARIES_20261026.md). Dùng audit_96.jsonl để đối chiếu toàn bộ và correction_delta.jsonl để lắp bản thử riêng. Chưa train và chưa upload delta lên Drive.', '',
        '## Nhật ký từng câu','']
    for r in audit:
        lines += [f"### {r['index']+1}. {r['id']} — {r['aspect']}",'',r['text'].replace('\n',' / ').replace('\r',''),'',
            f"Nhãn cũ {r['current_label']} → bản rà {r['new_label']}; {r['category']}.",r['reason'],'']
    (OUT/'README.md').write_text('\n'.join(lines),encoding='utf-8')
    print(json.dumps(summary,ensure_ascii=False,indent=2))


if __name__=='__main__':main()
