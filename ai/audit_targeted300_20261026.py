"""Direct-read decisions on exactly 300 selected train IDs; preserve legacy source semantics."""
import json
from collections import Counter
from pathlib import Path
from ai.focused_repair_snapshot import sha

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'artifacts/targeted300_train_audit_20261026'
DATA=ROOT/'data/processed/bamibert_skincare_partial_r15_20261025'
# These decisions were written after reading each complete selected text.
SKIN='''0|3|Không bị kích ứng được kể cùng cảm giác thoa, không nhờn rít.
1|2|Lời cảnh báo tẩy trang không kỹ sẽ lên mụn, chưa kể bản thân đã nổi mụn.
2|2|Điều kiện thoa dày sẽ bí lên mụn là cảnh báo, tác giả nói dùng đúng có kết quả ưng, chưa kể sự kiện mình đã bị.
3|1|Sau sử dụng có nổi hột, chưa biết do dị ứng không làm mất sự kiện được kể; không khẳng định nguyên nhân.
4|3|Dùng không rát hay kích ứng explicit.
5|-100|Ko kích ứng nằm trong trường Dành cho da có thể là mô tả nền, chưa đủ rõ trải nghiệm.
6|1|Dùng cả tháng, sau tuần đầu lên mụn nhiều hơn là trải nghiệm bất lợi.
7|3|Không thấy kích ứng explicit, oldnegative đọc sai phủ định.
8|2|Chưa xài chưa biết kích ứng, có đề cập nhưng chưa quan sát.
9|3|Xài không bị lên mụn explicit.
10|2|Phải tẩy trang kỹ nếu không dễ lên mụn là điều kiện cảnh báo, chưa phải sự kiện.
11|3|Dùng sản phẩm không gây kích ứng explicit bị old0 bỏ sót.
12|-100|K dùng cho người lên mụn và k gây bít da có thể là cảnh báo hoặc thiếu chữ; không chắc có phản ứng sau dùng.
13|2|Mong ko bị lên mụn là kỳ vọng chưa quan sát, giữneutral.
14|3|Dùng đến hủ4 không kích ứng, trải nghiệm rõ.
15|3|Dùng hợp vì không thấy lên mụn như loại khác, đối tượng hiện tại rõ.
16|3|Dùng không bị kích ứng không dấu, old0 bỏ sót.
17|1|Không hợp da và bị kích ứng rõ.
18|2|Không biết có kích ứng không, chưa có quan sát phản ứng.
19|3|Dùng2ngày không kích ứng, trải nghiệm dù thời gian ngắn.
20|-100|K gây kích ứng trong trường phù hợp loại da, chưa đủ phân biệt claim chung và quan sát thực tế.
21|3|Sau dùng da mềm và không kích ứng rõ.
22|1|Dùng không hợp bị lên mụn explicit.
23|2|Khuyên thoải mái không lo dị ứng là đảm bảo chung, không kể phản ứng cá nhân.
24|3|Dùng2lọ không kích ứng, lý do bác sĩ kê không được hiểu thành chứng nhận an toàn.
25|0|Dành cho làn da không kích ứng là mô tả nhóm da, không phải phản ứng sau bôi.
26|3|Sử dụng không lên mụn explicit, old0 thiếu nhãn.
27|1|Dùng không hợp bí và lên mụn ẩn nhiều, có sự kiện.
28|2|Dùng thử chưa biết lên mụn không và mong không sao, chưa quan sát.
29|2|Mô tả kcn cho bé cấp2 và không kích ứng mang dạng claim chung, thiếu trải nghiệm được kể; không xác nhận an toàn trẻ em.
30|1|Dùng thử cay mắt nhẹ explicit, chưa rõ nguyên nhân nhưng là trải nghiệm adverse.
31|0|Dầu và dưỡng ẩm không có bằng chứng phản ứng, regex tuyển nhầm ngừa lão hóa.
32|1|Sần mặt, nổi mụn mẩn đỏ sau dùng rõ.
33|0|Kích ứng có sẵn dùng thấy dịu và giảm mụn là hiệu quả, không suy reaction.
34|-100|Nội dung câu lạc nghĩa giống filler, giữ để rà chất lượng, không biến thành absence có chất lượng.
35|1|Dùng3ngày đều ngứa và nổi mẩn, rõ phản ứng.
36|-100|Dị ứng xảy ra với loại khác sau dùng loại này; chưa đủ biết dung nạp sản phẩm hiện tại.
37|0|Ngừa lão hóa bị regex tuyển nhầm ngứa, không có phản ứng.
38|3|Kh gây ngứa rát sau sử dụng explicit, old1 sai phủ định.
39|0|Da kích ứng mẩn đỏ là nền da, công dụng làm dịu không chứng minh reaction.
40|1|Sau bôi4tiếng ngứa khó chịu, sự kiện rõ.
41|2|Đỡ lo kích ứng là yên tâm do không mùi, không phải đã quan sát không bị.
42|1|Mới dùng đỏ nóng xót rồi dịu vẫn ghi nhận sự kiện phản ứng ban đầu.
43|2|Sợ kích ứng rồi thấy ok không kể rõ quan sát có/không triệu chứng, giữneutral vì đề cập nỗi lo.
44|2|Khó kích ứng là claim chung chưa có quan sát rõ.
45|1|Dùng hơi ngứa, không biết tại sao không phủ định sự kiện.
46|3|Dùng nhiều lần không gây kích ứng rõ.
47|-100|Kể Retinol24 gây kích ứng, có thể là món khác so với sản phẩm đang khen, thiếu danh tính SKU để quy nhãn.
48|0|Ngừa mụn là công dụng và da nền, chưa kể phản ứng.
49|3|Sử dụng tạm không kích ứng explicit, lỗi gõ cuối không đổi ý.
50|2|Không kích ứng nằm trong chuỗi mô tả dịu nhẹ và chống nắng, chưa có tường thuật dùng, giữclaim_only.
51|0|Giảm/ngừa mụn và đã2chai là hiệu quả, chưa kể dung nạp.
52|1|Dùng đỏ rát ngứa toàn mặt explicit.
53|1|Thử loại mới đỏ khắp mặt không hết, không phải trung lập.
54|3|Dùng mềm da không thấy kích ứng rõ.
55|3|Dùng4chai không kích ứng/gây mụn, trải nghiệm hiện tại rõ.
56|0|Cấp ẩm ngừa mụn là công dụng, trộm vía oke không đủ reaction riêng.
57|1|Cay mắt và không mua lại, rõadverse.
58|2|Không lo dị ứng hương liệu là suy luận yên tâm, không phải quan sát.
59|3|Dùng nhiều lần không bị kích ứng explicit.
60|0|Chưa dùng không nhắc kích ứng hay phản ứng, chỉ chất lượng chưa biết.
61|1|Không hợp nổi mẩn khắp mặt, chưa biết mùi không đổi phản ứng.
62|3|Đã dùng một thời gian không gây kích ứng, hiệu quả chưa biết là riêng.
63|0|Hy vọng hợp da là suitability, không tự gán reaction neutral.
64|1|Sau1-2hôm thấy da yếu/hư tổn được kể, chưa rõ nguyên nhân; không diễn giải thành chẩn đoán.
65|3|Dùng thử nhiều lần không kích ứng explicit.
66|0|Chưa dùng chưa biết hiệu quả, không nhắc phản ứng.
67|1|Bôi bị lên mụn ẩn explicit dù chống nắng chưa biết.
68|2|Chưa biết dị ứng dù thấy lớp bôi mịn, trung lập reaction.
69|2|Hy vọng xài không dị ứng là kỳ vọng chứ chưa có quan sát; old3 quá chắc.
70|0|Chưa dùng không biết chất lượng, không nhắc phản ứng.
71|1|Dùng2hôm lên mụn dù lớp mỏng explicit.
72|2|Chưa biết trên mặt kích ứng hay không dù đã thử tay, chưa quan sát mặt.
73|3|Dùnggầntuần không ngứa hay kích ứng, hiệu quả chưa biết riêng.
74|0|Mong hợp thuộc suitability, không có đề cập reaction.
75|1|Thoa2lần nổi mụn nhiều phải ngưng, rõ.
76|2|Hi vọng không lên mụn là kỳ vọng.
77|3|Mẹ dùng2ngày không dị ứng là trải nghiệm được thuật lại, không suy hiệu quả trắng.
78|0|Chưa biết hợp không, không nhắc phản ứng.
79|1|Dùng kích ứng rõ, nghi do hàng hay cơ địa không phủ định trải nghiệm.
80|3|Mới dùng cấpẩm và không kích ứng explicit.
81|0|Hy vọng hợp da không đủ reaction.
82|1|Dùng mấybữa lênmụnẩn, hy vọng sau không lên không xóa sự kiện.
83|3|Không ngứa/châmchích rõ dù chưa biết trắngda.
84|0|Chưa biết hợp mặt thuộc suitability, không nói phản ứng.
85|1|Dùng hơi nổi mụn explicit, chưa biết lýdo không xóa sự kiện.
86|3|Dùnglâu không kíchứng explicit, không trắng là hiệuquả riêng.
87|0|Chưa xài mong hợp, không reaction riêng.
88|1|Dùng lênmụn được kể, chưa rõ nguyên nhân không xóa sự kiện.
89|3|Dùng không bị lênmụn explicit, chốngnắng chưa biết riêng.
90|2|Thành phần lành tính là claimchung, không ghi nhận dungnạp cá nhân.
91|1|Bôi kíchứng đỏmặt dù tư vấn antoàn, trải nghiệm ưu tiên hơn quảng cáo.
92|3|Mùi và cảm giác ẩm được kể cùng không kíchứng, có ngữcảnh thoa thực tế.
93|2|Chưa dùng, mô tả nói lành tính, claim-only chứ không positive.
94|1|Bôi ngứa rõ dù thànhphần lành tính.
95|3|Dùng không dịứng explicit, không coi antoàn cho mọi người.
96|2|Dùnglâu và lành tính nhưng không kể quan sát phảnứng, claim-only.
97|1|Dùng nóng vài chỗ được kể, chưa biết dịứng không xóa cảmgiác.
98|3|Mẹ dùng không kíchứng được thuật lại rõ.
99|2|Antoàn lành tính là nhận xét chung, chưa sựkiện phảnứng riêng.
100|1|Vẫn lênmụn saubôi explicit, lời khen antoàn và5sao không đổi.
101|2|Lành tính với da là nhậnxét chung, không nêu không kíchứng explicit.
102|2|Antoàn lành tính là nhậnxét chung, chưa phảnứng cụthể.
103|3|Xài chai2 không lênmụn explicit.
104|2|Lành tính/cấpẩm là claim chung, chưa kể phảnứng.
105|-100|Serum và kemdưỡng trong cùng câu, chưa rõ món đang được đánhgiá dù có phủđịnh kíchứng.
106|2|Mualại và lành tính vẫn thiếu sựkiện reaction riêng, claim-only.
107|3|Mình sửdụng không kíchứng rõ, filler cuối không xóa ý.
108|2|Đãdùng ok và lành tính, không có mô tả phảnứng, claim-only.
109|3|Dùngmộtthờigian không kíchứng explicit.
110|2|Ưutiên sp lành tính khi chưa dùng là claim/kỳvọng, không xác nhận antoàn thai kỳ.
111|2|Tuyênbố chung sảnphẩm lành tính không gây kíchứng, thiếu trảinghiệm cá nhân; claim-only.
112|2|Hợpda và lành tính là nhậnxét chung, không tự thành phảnứng positive.
113|3|Dưỡngẩm dùng không bị kíchứng explicit.
114|0|Antoàn không hưhại đang bổnghĩa giaođúng sảnphẩm, không phải reaction.
115|3|Mualần2 không lênmụn là dungnạp được kể.
116|2|Antoàn cho mẹbầu là claim, không có phảnứng quan sát; không xác nhận về y khoa.
117|3|Nói giảm nám cần thờigian và không bị kíchứng, có trảinghiệm dùng.
118|2|Dùngthích/antoàn là nhậnxét chung, chưa có sựkiện reaction.
119|3|Mẹ dùng không kíchứng được thuật lại, đối tượng sảnphẩm rõ.
120|0|Mỏngnhẹ không bếtrít là texture, không reaction.
121|0|Không bída và hợp dadầu là texture/suitability, không reaction riêng.
122|3|Đã dùng không caymắt rõ, không chỉ bída.
123|0|Không bếtrít và hiệuquảchậm thuộc texture/effectiveness.
124|3|Xài nhiều lần không kíchứng explicit.
125|2|Bí dễ lênmụn là cảnhbáo nguycơ, chưa chắc kể đã lênmụn; không épnegative.
126|0|Khóchịu vì bao bì cũ, không phải da.
127|-100|Không kíchứng,gâymụn thiếu liênkết phủđịnh, cóthể không áp đến gâymụn; cần phânxử.
128|1|Caymắt explicit trong nhậnxét lớp bôi.
129|0|Không bếtrít là texture, không reaction.
130|3|Dùngvàkhông bíhay lênmụn rõ, oldnegative sai phủđịnh.
131|2|Khuyên nênmua và tuyênbố không caymắt nhưng chưa ngữcảnh tựdùng, claim-only.
132|-100|Bảnmini được tặng rồi không bí/lênmụn, chưa biết SKU hiện tại có chính bảnmini đó không.
133|0|Sợ bí do bếtdính chỉ là texture, không kể hoặc nhắc triệu chứng reaction riêng.
134|1|Sảnphẩm gây lênmụn dù massage, rõ trảinghiệm.
135|3|Dùngqua khôngthấy kíchứng, positive dungnạp.
136|0|Mỏngnhẹ không bída chỉ texture.
137|1|Chânngứanổimẩn sau bôi dù tayổn, có phảnứng theo vùng.
138|3|Dùngđidùnglại không lênmụn rõ.
139|0|Không nặngmặt là texture.
140|1|Dùng3ngày nổi nhiều mụnngứađỏ, phảnứng rõ.
141|3|Không thấy nổi thêm mụn là trảinghiệm, không chỉ cảmgiác lớp bôi.
142|0|Hợpda và không bếtrít là suitability/texture.
143|1|Caymắt rõ, trắngtone/vón không che mất phảnứng.
144|3|Khi ra nắng không nóngrát được kể trong ngữcảnh thoa, ghi dungnạp chứ không chứngminh chốngnắng.
145|0|Hơi bída chỉ là texture, chưa kể mụn/ngứa.
146|1|Xài ngứa nổi mẩn đỏ rõ.
147|3|Dùng2tuần không lênmụn explicit.
148|0|Không bếtdínhkhóchịu là texture, mong chốnggià không phải reaction.
149|1|Nổi mụn bída được kể ngắn nhưng explicit.
150|0|Bôicùngretinol chânái không phảnứng riêng, không suypositive.
151|0|Phụchồi kíchứng có sẵn là effectiveness, không reaction.
152|1|Dùnglầnđầuchâmchích rõ.
153|3|Không kíchứng explicit khác với giảm kíchứng là hiệuquả.
154|0|Giảmmụnđỏ sau nửatháng là hiệuquả, không phảnứng.
155|0|Phụchồi và dưỡngẩm không có reaction riêng.
156|1|Dùng lênmụn rõ.
157|3|Lần4 không kíchứngkhông lênmụn dù nhiềutypos, phủđịnh rõ.
158|0|Chưa biết kếtquả trịmụn, không reaction.
159|1|Sángngày2 nổi nhiều mụn rõ, không khẳngđịnh causality.
160|2|Tuyênbố phùhợp da nhạycảm và không gâykíchứng chung, chưa mô tả dùng trực tiếp, claim-only.
161|0|Dadầumụn là nền, không reaction.
162|1|Lầnđầudùnghơirát explicit dù chưa phục hồi.
163|3|Dùngokkhôngkíchứng trong trảinghiệm rõ.
164|0|Mátvàdễtán, không tự suy phảnứng.
165|1|Dùngnóngđỏ mặt rõ.
166|3|Bôimềmda khôngkíchứng được kể, không chỉ côngdụng giảmmụn.
167|0|Chưa biết phụchồi, không reaction.
168|3|Mualạinhiềulần không bịbí/lênmụn nữa, old1 sai phủđịnh.
169|3|Trộmvía dùng ko kíchứng explicit.
170|0|Hạnchếmụnẩn là hiệuquả, không reactionpositive.
171|0|Cảithiện dadangbịkíchứngđỏ là hiệuquả, oldnegative nhầm nền da.
172|3|Có tácdụng vàkhônggâykíchứng là trảinghiệm rõ.
173|0|Thấmnhanhkhôngbóng là texture, không reaction.
174|1|Sau3-4hôm kíchứngmụn được kể, không xác nhận chi phí hay chẩnđoán.
175|3|Dùngkhôngkíchứng explicit.
176|0|Peeldanhẹ là côngdụng; mẫu thửok không đủ reaction.
177|1|Dùngkíchứnglênmụn explicit.
178|3|Dùngnhiềulần khôngkíchứng explicit.
179|0|Dùngdịuda là cảmgiác/hiệuquả làm dịu, chưa kể phảnứng riêng.'''

# Legacy source neutral contains broad service tradeoffs. Preserve its labels and
# mark uncertainty explicitly instead of presenting them as newly confirmed neutral.
SERVICE_NOTES='''180|Giao nhầm nhưng chấp nhận, giữ Service#neutral nguồn, không gán negative theo shipping riêng.
181|Giao lâu do tết nhưng không sao, nguồnneutral có nhượngbộ.
182|Tưvấn tốt nhưng vậnchuyển lâu, neutral nguồn có hai cực, chưa xác nhận semanticneutral độclập.
183|Giao lâu nhưng không quantrọng, neutral nguồn nhượngbộ.
184|Lời shipper bảo trảhàng khi kháchbận chưa rõ tháiđộ, giữ nguồnneutral và đánhdấu ranhgiới.
185|Nguồnneutral đánh span giao nhanh/gói cẩnthận; đoạn mẫu lỗi thuộc design, chưa đổi theo phỏngđoán ranhgiới nguồn.
186|Chuẩnbị lâu và giao nhanh, hai cực trong service_combined, giữ nguồnneutral.
187|Đónggói tốt nhưng giaolâu, mixed nguồnneutral, không táchpacking khỏi service.
188|Hơi lâu nhưng không sao, giữneutral nguồn.
189|Đónggói cẩnthận nhưng giaolâu, source-neutral mixed.
190|Gửi chậm nhưng gói cẩnthận, source-neutral mixed.
191|Nhanhnhưngnhầmmẫu, source-neutral mixed.
192|Gói oknhưngthiếuhộp, source-neutral có nhượngbộ và thắc mắc.
193|Chuẩnbịchậm/giaonhanh, source-neutral mixed.
194|Đợtnàyhơilâu vẫn5sao, giữsource-neutral không lấy5sao gánpositive.
195|Hơichậmnhưngkhôngsao, giữsource-neutral.
196|Giaolâu nhưngtưvấn nhiệt tình, source-neutral mixed.
197|Nhanhnhưngloquàtặngdo dichuyển, source-neutral ranhgiới.
198|Góicẩnthận nhưng nhầmsize, source-neutral mixed.
199|Shopthânthiệnnhưngchuyểnlâu, source-neutral mixed.
200|Chêgiaolâunhưngshipperthânthiện, source-neutral mixed.
201|Góichắcnhưnggiaolâu, source-neutral mixed.
202|Giaolâumạnhnhưnggóicẩnthận, source-neutral mixed.
203|Chuẩnbịlâu/giaonhanh, source-neutral mixed.
204|Shopdễthương/giaorấtlâu, source-neutral mixed.
205|Hộpméonghivậnchuyểnnhưnggóiổn, source-neutral mixed; không xácđịnh nguyênnhân.
206|Góikỹnhưngthiếugiấythơm, source-neutral đánhdịchvụ rộng.
207|Vậnchuyểnnhanhnhưnggóilâu, source-neutral mixed.
208|Chuẩnbịsiêulâunhưnggóiđẹp, source-neutral mixed.
209|Soạnhơilâunhưnggiaonhanhđúngmàu, source-neutral mixed.
210|Giao sai size explicit, service negative.
211|Đặt5giao2, thiếu explicit.
212|Nghi áo có mùi do gói, nguồnnegative có suyđoán chấtlượnggiaonhận, giữ để không áp taxonomy khác.
213|Đặtnâugiaobe, sai màu.
214|Giaolâu explicit, khen tổngthể không thay service.
215|Giao trễ khiến bực, negative.
216|Yêucầu2màugiao2trắng, nhận luôn không phủ nhận thiếuđúngmàu.
217|Đặt2giao1, negative.
218|Giaochậm explicit, khen áo thuộc đầu khác.
219|Đặtkiểukhácgiaokiểukhác, negative.
220|Đặt1kiểu về1kiểu, ngữcảnh khácmẫu nguồnnegative.
221|Sai màu explicit.
222|Mở hàng thấy lủng và mong kiểmhàng kỹ, negative dịchvụ theo nguồn rộng.
223|ĐặtLnhậnXL, sai sizegiao.
224|Giaolâu dù quốc tế, giữnegative nguồn.
225|Thấtvọng tháiđộkhôngreply, service negative rõ.
226|Giaisai1màu, negative dù áo tốt.
227|Chuẩnbịhơilâu, negative nguồn, khuyếnnghị mua không xóa.
228|Giaolộn và lỗi áo, service negative có evidence giao.
229|Hộpquàmóp dù2lớphộp, negative chấtlượnggiaonhận theo nguồn.
230|Đặtmộtđằnggiaomộtnẻo, chêuytín, negative.
231|Giaohơilâu, negative nguồn.
232|Giaolâu vàshopkhôngtrảlời, negative rõ.
233|Bánchẳngcótâm là đánhgiáphụcvụ implicit, giữnegative nguồn chứ không bỏvì chủyếuchêáo.
234|Không hàilòng đónggói, service rộngnegative.
235|Đặtnâugiaoxanh, negative.
236|Đónggóikhôngcẩnthậnrách, negative.
237|Giaolâu explicit, negative.
238|Áothiếumác/dơkhiranhàng, nguồnnegative vềtrạngtháihànggiaonhận, giữ kèmranhgiới.
239|Chêshopkhôngkiểmtrađồlủngtrướckhigiao, negative rõ.
240|Vải/chỉkhôngđềcậpdịchvụ, absence.
241|Khônggiốngmàuhình là mô tảhàng, chưa kểgiao sai, giữabsence.
242|Khenáovàchồngmặc, khôngservice.
243|Khônggiốngảnhmẫu, design/description khôngservice.
244|Mỏnggiátạm, khôngservice.
245|Khenáovàgiá,mualạikhôngđủservice riêng.
246|Mualần2vàchấtgiáổn khôngservice riêng.
247|Khenáovàgiá khôngservice.
248|Nhậnxétchungmàuvải khôngservice.
249|Khenform/màu,size khôngservice.
250|Môtảáomàuvải khôngservice.
251|Vảithoángkhí khôngservice.
252|Hơimỏng khôngservice.
253|Khenvảivàhìnhin khôngservice.
254|Sizechuẩnvừavàhứaủnghộ khôngservice riêng.
255|Chữinbékhônggiốngảnh khôngservice.
256|Khenvảigiá khôngservice.
257|Mualạivàchấtvải khôngservice.
258|Áomỏng khôngservice.
259|Giásale/vải khôngservice.
260|Áoxinhvảiđẹp khôngservice.
261|Màukhácảnh khôngkhẳngđịnh shopgiaisai nên giữabsence.
262|Đườngmaycóvấnđề là design, khôngservice.
263|Saikíchcỡ chưa rõgiao saiđơnhaysizefit, nguồn0 giữkèmranhgiới.
264|Vảimỏngvàgiá khôngservice.
265|Maycẩnthận là chấtlượnggia công khôngđónggói, khôngservice.
266|SizeLhơirộng là fit, khônggiaisai, absence.
267|Mualạivìgiávàvải khôngservice riêng.
268|Mỏnggiátốt khôngservice.
269|Khenáovàvải,hứaủnghộ khôngservice riêng.
270|Giaonhanhgóiđẹp, positive broadservice.
271|Giaonhanh dùáobìnhthường, positive service.
272|Giaonhanhgóichuyênnghiệp, positive.
273|Nóithẳngservice tốt vàshipnhanh, positive.
274|Giaotươngđốinhanh, positive.
275|Giaonhanhgóiok, positive.
276|Áocóvếtốnhưnggiaonhanh, nguồnpositiveđúngspanservice, khôngtruyềntừGeneral.
277|Góichắcgiaonhanh, positive.
278|Giaonhanh, positive.
279|Boxcardcẩnthậnvàkhenđángyêu, positive broadservice.
280|Gửinhanh, positive.
281|Giaonhanhnhưăncướp là cáchkhen tốcđộ, khôngđọcnegative theo từăncướp.
282|Nhanhvàcẩnthận, positive.
283|Lầntrướcnhanh,lầnnàylâunhưngvềkịpvẫnok: nguồnpositive theo chấpnhận, đánhdấu ranhgiới thờiđiểm chưa đổinhãn nguồn.
284|Đónggóichuyênnghiệp, positive broadservice.
285|Đặt11nhận12,giao siêunhanh explicit.
286|Giaonhanh,hộptúixịn, positive.
287|Giaonhanhshopthânthiện, positive.
288|Giaonhanh dùáorộng, positive service.
289|Gianhanh là typo giaonhanh trongngữcảnh, positive.
290|Giaonhanh explicit.
291|Shopgiaonhanh explicit.
292|5saochoshop là khenchung phục vụ implicit theo nguồn, giữ3 kèmranhgiới với General.
293|Giaonhanh explicit.
294|Tưvấnchuẩn,nhanh,đúngvàcẩnthận, positive.
295|Giaonhanhvàcẩnthận, positive.
296|Giaonhanh explicit.
297|Đónggóicẩnthận, positive broadservice.
298|Đúngngàyđúngmẫu được khen trongngữcảnh, giữpositive nguồn.
299|Đúngsảnphẩm,size,màuvàcảmơnshop, positive nguồn trongngữcảnh hàilòng.'''


def main():
    selected=list(map(json.loads,(OUT/'selected.jsonl').read_text(encoding='utf-8').splitlines()))
    decisions={}
    for line in SKIN.splitlines():
        i,y,note=line.split('|',2);assert int(i) not in decisions;decisions[int(i)]=(int(y),note)
    service={}
    for line in SERVICE_NOTES.splitlines():
        i,note=line.split('|',1);assert int(i) not in service;service[int(i)]=note
    assert set(decisions)==set(range(180)) and set(service)==set(range(180,300))
    assert len(selected)==300 and len({r['id'] for r in selected})==300
    audit=[]
    for r in selected:
        i=r['index']
        if i<180:y,note=decisions[i];status='assistant_context_read'
        else:
            y=r['current_label'];note=service[i]
            # Conservatively preserve original Service spans; don't convert all mixed source neutrals to -100.
            status='legacy_source_preserved_semantic_boundary' if y==2 else 'legacy_source_preserved'
            service_labels=[a[2].split('#')[1] for a in r['original_labels'] if a[2].startswith('Service#')]
            expected=next(iter(set(service_labels))) if len(set(service_labels))==1 else None
            assert y==0 and not service_labels or expected==['not_mentioned','negative','neutral','positive'][y],r['id']
        audit.append({**r,'new_label':y,'reason':note,'review_status':status,'assistant_reviewed':True,
            'human_confirmed':False,'gold':False,'applied_to_parent':False})
    changes=[r for r in audit if r['new_label']!=r['current_label']]
    for name,records in [('audit_300.jsonl',audit),('correction_delta.jsonl',changes),
        ('legacy_replay_candidates.jsonl',[r for r in audit if r['source']=='vicloabsa'])]:
        (OUT/name).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in records),encoding='utf-8')
    summary={'directly_read_reviews':300,'skincare':180,'legacy_service':120,'changed_target_cells':len(changes),
        'new_unknown_resolved':sum(r['current_label']==-100 and r['new_label']!=-100 for r in changes),
        'newly_masked_cells':sum(r['new_label']==-100 for r in changes),
        'reaction_distribution_after':dict(Counter(str(r['new_label']) for r in audit if r['source']=='skincare')),
        'legacy_distribution_retained':dict(Counter(str(r['new_label']) for r in audit if r['source']=='vicloabsa')),
        'new_unique_reviews_added_to_existing_train':0,'prior192_excluded':True,'exact_holdout_hashes_excluded':True,
        'training_started':False,'independent_human_gold':False,'parent_modified':False,
        'limitation':'Targeted short-text assistant audit, not random accuracy estimate. Legacy neutral spans may encode mixed/accepted service; preserved, not newly confirmed pure-neutral gold.'}
    (OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
    lines=['# Lô300 train đọc theo ngữcảnh — 26/10/2026','',
        '180 skincare reaction +120 ViClo service; loại192 đãrà và trùng exact hash với validation/test. Chỉ đọc nội dung train; heldout chỉ dùng hash để sàng lọc. Không thêm300 dòng trùng vào train hiện có.', '',
        f"Đềxuất {len(changes)} ôsửa; source service giữnguyên nhãn kèmnhậnxét. Đây là assistant-reviewed, không phải independent human gold.", '',
        '## Phát hiện về neutral dịch vụ','',
        '30 Service#neutral nguồn được tuyển có nhiều ca đánhgiá trái chiều/nhượngbộ; không phải30 ví dụ trung lập thuần mới. Giữ nhãn nguồn và đánhdấu semantic_boundary, không biến toàn bộ thành -100 hoặc xácnhận gold. Không áp phạmvi shipping riêng của skincare lên service_combined cũ vốn bao gồm giao/đónggói/tưvấn.', '',
        '## Cách dùng','',
        'correction_delta.jsonl là sửa theoID/hash trên snapshotR15, không được nối thành review mới. legacy_replay_candidates.jsonl chỉ là danh sách ID thamchiếu cho replay, không phải nhãn mới và không nhânđôi ngoài sampler. Các ôchưa rõ vẫn-100. Chưa thay validation/test hay modelweb; chưa tự khẳngđịnh lô này đủ khắcphục recall. Chưa tạo run hoặc train.', '',
        '## Nhật ký300 câu','']
    for r in audit:
        lines += [f"### {r['index']+1}. {r['id']} — {r['aspect']}",'',r['text'].replace('\r','').replace('\n',' / '),'',
            f"{r['current_label']} → {r['new_label']}; {r['review_status']}.",r['reason'],'']
    (OUT/'README.md').write_text('\n'.join(lines),encoding='utf-8')
    print(json.dumps(summary,ensure_ascii=False,indent=2))


if __name__=='__main__':main()
