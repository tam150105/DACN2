"""Record an assistant's qualitative audit; never edit benchmark or training labels."""
import json
import hashlib
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path('C:/Users/adm/Downloads/validation_error_cases.jsonl')
OUT = ROOT / 'artifacts/skincare_validation_case_review_20261026'
# index | finding | proposed reading (-100 = unresolved) | rationale
# Proposals are audit opinions, not accepted labels; original labels remain untouched.
DECISIONS = '''0|boundary|2|Mới nhận hàng là thông tin giao nhận không có đánh giá; nhãn nguồn 0 khác cách hiểu neutral theo guideline chung.
1|boundary|2|Đã nhận được hàng không diễn đạt hài lòng về vận chuyển; cần thống nhất 0/2 giữa nguồn.
2|boundary|-100|Sơ xài có thể bổ nghĩa đóng gói, không đủ tách chắc ý chê giao hàng.
3|reference_question|2|Giao đúng màu là kết quả giao nhận; cùng kiểu câu khác trong file được gán 2.
4|model_error|2|Giao đầy đủ là thông tin trung lập; khen quà và đóng gói không tự lan thành shipping positive.
5|reference_question|-100|Giao chậm nhưng tạm chấp nhận không hỗ trợ nhãn positive 3; cần phân xử negative/neutral.
6|model_error|2|Giao đủ và đúng màu có đề cập kết quả giao nhận, không phải vắng mặt.
7|reference_question|3|Ưng ý nhất từ gói hàng đến vận chuyển là lời khen; reference negative đáng nghi.
8|boundary|-100|Không uổng công chờ đợi khen kết quả mua, chưa chắc khen vận chuyển; chê gói hàng thuộc packing.
9|data_quality|-100|Đoạn cảm ơn nhiều bên có tính văn mẫu; không dùng riêng để chứng minh shipping positive, cần rà chất lượng review.
10|boundary|-100|Hộp móp được người viết suy do vận chuyển nhưng hàng trong nguyên; có ý trái chiều, không tự quy lỗi đơn vị giao.
11|model_error|2|Giao hàng như hình mô tả kết quả; khen son không phải khen giao hàng.
12|reference_question|-100|Giao thiếu rồi hoàn ngay: có đề cập và xử lý sự cố, reference 0 đáng nghi; cần tách giao thiếu và dịch vụ hoàn.
13|boundary|-100|Không quá lâu có thể là đánh giá chấp nhận được hoặc mô tả; chuẩn hóa neutral/positive thay vì theo lời khen son.
14|boundary|2|Đã nhận hàng là thông tin giao nhận; reference 0 khác quy ước neutral theo guideline chung.
15|model_error|1|Chờ mãi là phàn nàn chậm giao rõ, không chỉ thông báo đã nhận.
16|reference_question|3|Có giao hàng nhanh rõ ràng nhưng reference 0; cả hai model nhận ra lời khen.
17|reference_question|2|Thời gian giao hàng tạm được phù hợp neutral hơn positive; khen giá không đổi sắc thái shipping.
18|boundary|2|Màu ship về như hình có thể là đúng sản phẩm hoặc khớp quảng cáo; cần định nghĩa phạm vi shipping nhất quán.
19|model_error|2|Giao đúng hàng không tự thành lời khen vận chuyển chỉ vì phần khác rất ưng.
20|boundary|-100|Tương đối lâu do dịch nhưng nhận hàng ưng ý: phân biệt chê tốc độ với hài lòng sản phẩm; không lấy positive bù negative.
21|boundary|-100|Chê giao chậm và khen người giao trong cùng đầu shipping; mixed nên phân xử/mask, không tự ép neutral.
22|reference_question|2|15 ngày do quốc tế chỉ nêu thời gian, chưa có thái độ chê rõ; negative nguồn cần rà.
23|model_error|1|Giao nhầm son là kết quả giao nhận bất lợi được kể dù màu vẫn ổn; không phải absence.
24|boundary|-100|Giao lại ba lần và không cho hủy liên quan quy trình giao lẫn dịch vụ; cần phân xử, reference 0 không chắc.
25|boundary|-100|Cho bõ công chờ ship có hàm ý chờ nhưng chưa đủ rõ mức phàn nàn; không ép theo từ chờ.
26|model_error|0|Phản hồi lâu là dịch vụ trả lời, không phải giao chậm; bản mới đã tránh nhầm này.
27|boundary|-100|Không nói đến vấn đề vận chuyển có thể ngụ ý bất mãn; không suy shipping positive từ khen son.
28|boundary|2|Thông báo đã nhận hàng; reference 0 mâu thuẫn quy ước chung có đề cập nhưng không thái độ.
29|model_error|0|Chỉ nói swatch và kết cấu, không có bằng chứng shipping; bản mới cải thiện đúng.
30|model_error|3|Giao trước thời gian dự tính thể hiện thuận lợi về thời gian, bị model hạ thành mô tả.
31|boundary|-100|Một tuần mới nhận do dịch có thể phàn nàn hoặc chấp nhận; khen son không làm trung hòa tốc độ.
32|boundary|-100|Hơi lâu mà không sao là nhượng bộ; cần quy tắc negative/neutral thống nhất trên cả tập.
33|model_error|2|SHIP ĐỦ VÀ ĐÚNG HÀNG có đề cập giao nhận, cả hai model bỏ sót.
34|model_error|2|Giao đủ hàng mô tả trung lập; khen đóng gói không lan sang shipping.
35|reference_question|2|Giao đúng mẫu không có đánh giá thời gian; tương tự câu khác gán 2 chứ không 3.
36|boundary|2|Đã nhận được hàng chỉ là trạng thái giao nhận; cần thống nhất với cách nguồn gán 0.
37|model_error|1|Kể son gãy trong quá trình vận chuyển và phải hoàn là trải nghiệm bất lợi rõ.
38|model_error|0|Không có nội dung giao hàng; khen sale và son không đủ để gán shipping positive.
39|boundary|-100|Giao hơi lâu nhưng không sao thuộc ranh giới chấp nhận/negative, không thể giải bằng keyword lâu.
40|model_error|1|Giao cũng không nhanh là nhận xét bất lợi; bản mới nhận ra, không để giá rẻ lấn át.
41|reference_question|2|Giao đúng màu và đủ hàng là đề cập giao nhận; reference 0 khác các câu cùng nghĩa.
42|boundary|-100|Hơi lâu nhưng không sao, lý do dịch; cùng nhóm ranh giới cần quy định trước khi gán.
43|boundary|-100|Cùng mẫu hơi lâu nhưng không sao ở câu khác lại reference 2; không thể ép theo hai chuẩn đối lập.
44|boundary|-100|Giao hơi lâu vì dịch vẫn có từ chê nhưng mức chấp nhận không rõ; reference neutral cần rà quy tắc.
45|boundary|-100|Chịu khó chờ hàng quốc tế hàm ý bất tiện nhưng không phải lời chê trực tiếp; cần phân xử.
46|model_error|2|Giao đúng màu không tự thành tích cực từ lời khen son và đóng gói.
47|boundary|-100|Chỉ kể giao khoảng 2-3 ngày, lời khen chủ yếu ở gói hàng; positive shipping chưa chắc.
48|boundary|-100|Khen giao nhanh và chê hộp méo nghi do vận chuyển trong cùng review; mixed, không nên ép một cực tự động.
49|reference_question|1|Giao không nhanh lắm diễn đạt bất lợi, giao đủ không xóa lời chê tốc độ; neutral nguồn cần rà.
50|boundary|2|Đã nhận hàng không có khen/chê quá trình; ranh giới source 0 và neutral chung.
51|model_error|2|Giao đúng sản phẩm mô tả kết quả, không có lời khen shipping riêng.
52|reference_question|2|Giao đúng màu có đề cập; reference 0 không nhất quán với nhiều câu giao đúng gán 2.
53|boundary|-100|Giao hơi lâu vì dịch; phần nên mua là khuyến nghị sản phẩm, không quyết định sentiment shipping.
54|boundary|-100|Nêu đặt ngày 1/1 nay mới nhận nhưng thiếu ngày hiện tại; không kết luận độ trễ chỉ từ mốc ngày.
55|boundary|-100|Chuẩn bị hàng nhanh thuộc xử lý đơn; cần thống nhất có nằm trong shipping hay service, không tự đổi source0.
56|model_error|2|Giao đủ hàng trung lập; lời khen sản phẩm không lan sang shipping.
57|reference_question|2|Màu shop giao đúng là kết quả giao nhận; reference0 khác các câu cùng nội dung.
58|reference_question|1|Giao thiếu 1/8 cây là vấn đề giao nhận explicit; reference0 đáng nghi rõ.
59|model_error|2|Giao đủ hàng không được nâng positive chỉ vì rẻ và nên mua.
60|model_error|0|Ngay khi nhận rất ưng nói hài lòng sản phẩm, không đánh giá quá trình giao.
61|reference_question|-100|Giao thiếu và hứa bù đơn sau có đề cập sự cố cùng giải quyết; reference0 đáng nghi, cần phân xử.
62|boundary|-100|Đợi hơi lâu vì quốc tế có phàn nàn nhẹ; sắc thái nhượng bộ không đủ quyết định neutral tự động.
63|data_quality|-100|Review nói váy trong nguồn son; nghi lạc ngành/sao chép, đồng thời có lời chê hàng về lâu bị gán0.
64|boundary|-100|Không lâu lắm và đánh giá chung100đ: cần tách shipping với khen tổng thể, neutral/positive chưa chắc.
65|model_error|1|Thời gian giao hàng lâu là chê shipping; khen phục vụ và sản phẩm không thay được cảm xúc này.
66|reference_question|3|Giao hàng nhanh explicit nhưng reference0; model positive có cơ sở.
67|reference_question|3|Hàng về nhanh hơn nghĩ explicit nhưng reference0; không thể tính là lỗi ngữ nghĩa rõ của model.
68|model_error|3|Ưng vì hàng đến đúng sinh nhật là hài lòng giao nhận trong ngữ cảnh; bản mới cải thiện.
69|boundary|-100|Hơi lâu do dịch nhưng nên mua; cùng nhóm cần thống nhất phản hồi chậm/nhượng bộ.
70|data_quality|-100|Cảm ơn hàng loạt bên giống văn mẫu ở câu1218; rà template, không tự coi là trải nghiệm vận chuyển đáng tin.
71|model_error|1|Bên giao hàng hơi lôi thôi là phàn nàn riêng, điểm5 sao sản phẩm không biến thành neutral.
72|boundary|-100|Chậm nhưng khen shipper: hai cực trong phạm vi shipping; phân xử/mask thay vì ép negative/neutral.
73|boundary|-100|Giao không lâu lắm là ranh giới trung lập/tích cực, bản mới khớp reference nhưng chưa chứng minh đúng tuyệt đối.
74|data_quality|-100|Mô tả tên sản phẩm và thời gian giao dự kiến giống sao chép listing, không phải trải nghiệm khách.
75|reference_question|1|Giao thiếu cây và cho3 sao vì thiếu là phản hồi bất lợi explicit nhưng reference0.
76|boundary|2|Đã nhận hàng kèm cảm thán chung, không có lời khen shipping riêng; cần thống nhất0/2.
77|model_error|3|Giáo nhanh trong ngữ cảnh nhiều khả năng lỗi gõ giao nhanh; bản mới bỏ sót biến thể, vẫn cần nhận diện typo có ngữ cảnh.
78|model_error|0|Mụn sưng xẹp là hiệu quả được kể, không phải tác dụng bất lợi do dùng; bản mới tách đúng.
79|model_error|3|Dùng thử không thấy dị ứng có phủ định rõ, cả hai model đọc thành negative.
80|model_error|0|Không cải thiện, không hợp và không thích mùi không đủ suy có phản ứng da; bản mới sửa đúng.
81|model_error|0|Phục hồi da vốn bị kích ứng thuộc hiệu quả, không chứng minh sản phẩm gây hoặc không gây kích ứng.
82|model_error|1|Dùng đôi khi bị xót là trải nghiệm bất lợi explicit; bản mới bỏ sót.
83|model_error|0|Hơi nặng mặt mô tả cảm giác/kết cấu, chưa kể rát/ngứa/nổi mẩn; cả hai model suy quá.
84|model_error|0|Không cải thiện là effectiveness negative, không phải skin_reaction negative; bản mới tách đúng.
85|boundary|-100|Không châm chích nhưng nghi hàng giả và so với lần trước: có đề cập phản ứng, sắc thái trung lập hay dung nạp tích cực cần quy tắc.
86|boundary|-100|Lành tính là nhận xét chung, chưa kể phản ứng cụ thể; rà chính sách0/2/3, không quyết từ nhãn model.
87|boundary|-100|An toàn lành tính chung trên nhiều sản phẩm; ranh giới review dung nạp với đánh giá thương hiệu chưa chốt đủ.
88|model_error|0|Da kích ứng sẵn và phục hồi/làm dịu là ngữ cảnh hiệu quả; không tự tạo reaction positive.
89|model_error|0|Da dầu mụn là tình trạng nền; dùng ổn không nêu rõ phản ứng, bản mới tránh suy negative.
90|boundary|-100|Dùng an toàn hiệu quả là nhận xét chung; cần nhất quán với các câu lành tính đang reference2.
91|model_error|1|Thoa hơi nóng mặt rồi dịu lại vẫn là phản ứng được kể; chưa biết hiệu quả không xóa phản ứng.
92|model_error|1|Có trải nghiệm nóng lên và cảnh báo xót khi da nẻ; phần khen hiệu quả không xóa phản ứng da.
93|model_error|0|Không phù hợp da thâm mụn và không trắng là suitability/effectiveness, chưa có bằng chứng adverse reaction.
94|model_error|0|Mụn xuất hiện sau ngưng dùng không đồng nghĩa sản phẩm gây nổi mụn khi đang dùng; cả hai model nhầm quan hệ thời gian.
95|model_error|3|Đang dùng chưa có phản ứng phụ là tường thuật dung nạp explicit, không phải vắng mặt; cả hai bỏ sót.
96|boundary|-100|Trường Thành phần:lành tính là mô tả chung, chưa phải phản ứng sau dùng; rà định nghĩa neutral so với absence.
97|model_error|3|Mình dùng và không bị đẩy mụn là phủ định phản ứng trong trải nghiệm; bản mới bỏ sót.
98|model_error|0|Dính và nặng mặt giải thích khó chịu do kết cấu, không kể kích ứng; bản mới cải thiện.
99|model_error|2|Chưa xài nên không biết có kích ứng: đề cập phản ứng nhưng chưa quan sát, neutral phù hợp; không gán có kích ứng.
100|model_error|0|Rít khô khó chịu trong mô tả lớp kem thuộc texture; chưa đủ để gán phản ứng da bất lợi, bản mới cải thiện.
101|model_error|0|Tối da/lớp nâng tông là finish, không đủ bằng chứng phản ứng kích ứng; bản mới cải thiện.
102|model_error|1|Cay mắt explicit sau bôi; cả hai model bị lời khen lớp finish lấn át.
103|model_error|0|Không che được mụn/lỗ chân lông là hiệu quả che phủ, không phải gây mụn; cả hai nhầm.
104|model_error|0|Chất sữa vàng bám da và khẩu trang là lớp màu sản phẩm, không tự suy tổn thương hay phản ứng da; bản mới cải thiện.
105|boundary|-100|Ổn, lành tính là nhận xét chung; cùng nhóm cần thống nhất phạm vi reaction với câu an toàn.
106|model_error|3|Không thấy hiện tượng kích ứng hay gì cả trong trải nghiệm explicit; bản mới bỏ sót câu không dấu.
107|model_error|0|Da dầu mụn nền, không bí và chất bôi là suitability/texture, chưa kể phản ứng; bản mới cải thiện.
108|model_error|0|Vón và trắng lớp finish thuộc texture/cosmetic finish; không phải reaction negative, bản mới cải thiện.
109|model_error|0|Kem bít và cảm giác bẩn là mô tả lớp bôi, không tự suy nổi mụn/kích ứng; bản mới cải thiện.'''


def main():
    rows = [json.loads(line) for line in SOURCE.read_text(encoding='utf-8').splitlines() if line.strip()]
    decisions = {}
    for line in DECISIONS.splitlines():
        index, kind, proposal, note = line.split('|', 3)
        index = int(index)
        assert index not in decisions
        decisions[index] = (kind, int(proposal), note)
    assert len(rows) == 110 and set(decisions) == set(range(len(rows)))
    assert len({r['id'] for r in rows}) == 110
    OUT.mkdir(exist_ok=True, parents=True)
    (OUT / 'validation_error_cases.jsonl').write_bytes(SOURCE.read_bytes())
    audit = []
    for index, row in enumerate(rows):
        kind, proposal, note = decisions[index]
        audit.append({**row, 'audit_index': index, 'finding': kind, 'proposed_reading': proposal,
            'reason': note, 'reviewer_type': 'assistant_qualitative_audit', 'human_confirmed': False,
            'label_change_applied': False, 'eligible_for_training': False})
    (OUT / 'case_audit.jsonl').write_text(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in audit), encoding='utf-8')
    counts = {source: dict(Counter(r['finding'] for r in audit if r['source'] == source)) for source in ('lipstick', 'skincare')}
    summary = {'rows': len(rows), 'source_sha256': hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
        'findings': counts, 'status_counts': dict(Counter(r['source'] + ':' + r['status'] for r in rows)),
        'validation_modified': False, 'test_read': False, 'training_started': False,
        'limitations': 'Selected error cases only, not an estimate of noise in the full split. Proposals require protocol adjudication; no independent human gold.'}
    (OUT / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    lines = ['# Rà 110 trường hợp validation — 26/10/2026', '',
        'Đọc toàn bộ file do người dùng cung cấp. Nhãn nguồn và snapshot giữ nguyên. Đây là nhận xét của trợ lý, chưa được người gán độc lập xác nhận.', '',
        '## Phân loại định tính', '', '| Nguồn | Diễn giải rõ: một hoặc cả hai model từng sai | Nhãn đối chiếu đáng nghi | Ranh giới cần chốt | Chất lượng dữ liệu |', '|---|---:|---:|---:|---:|']
    for source, c in counts.items():
        lines.append(f"| {source} | {c.get('model_error',0)} | {c.get('reference_question',0)} | {c.get('boundary',0)} | {c.get('data_quality',0)} |")
    lines += ['', 'Nhóm model_error gồm cả trường hợp bản mới đã sửa đúng (improvement), không phải tất cả đều còn sai ở bản mới. Không diễn giải số nhãn đáng nghi trong tập lỗi thành tỷ lệ nhiễu của toàn bộ validation. Cờ regression/improvement chỉ nói khớp nhãn cũ; chưa bảo đảm tiến bộ/suy giảm về nghĩa.', '',
        '## Kết luận và việc làm tiếp', '',
        '1. Son/shipping: khác chuẩn 0/2 ở thông báo đã nhận hàng; cùng kiểu giao đủ/đúng bị gán0,2,3. Có câu khen nhanh rõ bị gán0. Không tối ưu model chỉ để bắt chước các nhãn nguồn mâu thuẫn.',
        '2. Chậm nhưng không sao, giao chậm nhưng shipper dễ thương, nhanh nhưng hộp móp: cần xử lý nhượng bộ và nhiều cực; không tự gán neutral cho mọi mixed. Phạm vi chuẩn bị đơn, giao đúng và packing cần nhất quán.',
        '3. Reaction: ưu tiên phủ định không dấu/typo; xót, nóng mặt, cay mắt dù hiệu quả tốt; tách da mụn có sẵn, hiệu quả trị mụn, kết cấu và lớp finish khỏi phản ứng.',
        '4. Lành tính/an toàn chung là điểm định nghĩa cần chốt. Không đánh đồng câu đã dùng không dị ứng với mô tả thành phần lành tính. Chưa dùng/chưa biết phản ứng là chưa quan sát, tuyệt đối không biến thành có phản ứng.',
        '5. Tuyển câu TRAIN cùng kiểu để rà; không đưa câu validation hoặc bản diễn đạt lại của chúng vào train. Chưa mở rộng50k và chưa train lại ngay.',
        '6. Giữ metric trên validation gốc cho so sánh lịch sử. Nếu thay guideline/nhãn đánh giá, tạo phiên bản riêng và chấm lại cả hai model, công bố thay đổi; không sửa tại chỗ để làm đẹp điểm. Test chưa xem.', '',
        '## Nhận xét từng câu', '', 'Đề xuất 0/1/2/3 theo taxonomy; -100 nghĩa chưa phân xử. Chỉ là đề xuất, không được tự nhập vào nhãn benchmark.', '']
    for r in audit:
        lines += [f"### {r['audit_index'] + 1}. {r['id']}", '', r['text'].replace('\r', '').replace('\n', ' / '), '',
            f"- Reference {r['reference_label']}; before {r['before']}; after {r['after']}; {r['status']}.",
            f"- Nhận định: {r['finding']}; cách đọc đề xuất: {r['proposed_reading']}.", f"- {r['reason']}", '']
    (OUT / 'README.md').write_text('\n'.join(lines), encoding='utf-8')
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
