import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {validateImport} from '../frontend/src/annotation/model.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const input=process.argv[2]??'C:/Users/adm/Downloads/final1.json';
const output=process.argv[3]?path.resolve(process.argv[3]):path.join(root,'outputs/skincare-content-qc-20261022-v2');
assert.ok(output.startsWith(root+path.sep),'Output must be inside the project');
const bytes=fs.readFileSync(input);
const source=JSON.parse(bytes.toString('utf8'));
const dataset=JSON.parse(fs.readFileSync(path.join(root,'frontend/public/annotation/pilot300.json'),'utf8'));
validateImport(source,dataset);
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');
const sourceHash=sha256(bytes);
// Decisions follow reading the full review, not keyword/ratings-based sentiment inference.
const decisions=[
 [58,'exclude','off_topic_filler','Cuộc sống là một chuỗi trải nghiệm','Hầu hết nội dung là đoạn triết lý không liên quan. Trường mùi 6/10 đơn lẻ không đủ cứu chất lượng mẫu; cách ly nguyên câu, không đổi nhãn thành N.'],
 [95,'exclude','off_topic_text','Nước là một hợp chất vô cơ','Định nghĩa nước, không phải nhận xét sản phẩm skincare.'],
 [110,'exclude','product_advertisement','Bộ mẫu thử size mini DIVE IN All in One','Danh mục, quảng cáo và hướng dẫn sử dụng; không có đánh giá trải nghiệm. Các công dụng quảng cáo không được coi là hiệu quả khách hàng xác nhận.'],
 [135,'exclude','wrong_product_domain','no căng bụng','Nội dung đánh giá đồ ăn lạc sang sản phẩm skincare. Không chuyển lời khen giá/đóng gói của đồ ăn thành nhãn mỹ phẩm.'],
 [158,'exclude','off_topic_filler','Đường thẳng d cắt mặt phẳng','Bài toán hình học chen sau các trường đánh giá mẫu. Cách ly toàn review, không dùng các trường ok/tot như nhãn đáng tin.'],
 [211,'exclude','off_topic_text','dạy thêm, học thêm','Đoạn tin/chính sách giáo dục, không nhận xét sản phẩm.'],
 [212,'exclude','review_template_list','1. Sản phẩm đẹp, đúng mô tả.','Danh sách năm mẫu review chung được ghép thành một bản ghi, không phải một trải nghiệm có đối tượng nhất quán. Đây là nhận định về cấu trúc nội dung, không khẳng định ai hoặc AI đã viết.'],
 [229,'exclude','off_topic_text','4 cặp tương tác thuốc','Trao đổi về bài học/bài tập tương tác thuốc, không phải đánh giá sản phẩm.'],
 [245,'exclude','off_topic_text','công nghiệp hóa hiện đại hóa','Bài thuyết trình công nghiệp hóa không liên quan sản phẩm.'],
 [256,'exclude','off_topic_text','Hứa Quang Hán','Đoạn học tiếng Trung/người nổi tiếng, không nhận xét mỹ phẩm.'],
 [298,'exclude','unrelated_advertisement','Tivi, tủ lạnh, máy giặt','Quảng cáo đồ điện chen vào các trường review mỹ phẩm. Cách ly nguyên bản, không lấy lời chào giá/giao hàng của quảng cáo làm nhãn.'],
 [36,'exclude','mixed_relevant_and_filler','is the one for you and i','Người dùng giao trợ lý quyết định câu 36. Loại toàn câu vì chỉ có trường mùi ngắn, các trường khác thiếu nghĩa và phần thân trộn câu tiếng Anh/tiếng Việt rời rạc không liên quan. Giữ nguyên bản trong nhóm cách ly; không cắt đoạn để tạo trải nghiệm mới hoặc đổi nhãn sentiment.'],
];
const map=new Map(decisions.map(([n,decision,code,evidence,reason])=>['SKIN-P'+String(n).padStart(4,'0'),{decision,reason_codes:[code],evidence,reason}]));
assert.equal(map.size,decisions.length);
assert.equal(source.records.length,300);
const original=new Map(dataset.records.map(r=>[r.pilot_id,r]));
const records=source.records.map(r=>{
 const ref=original.get(r.pilot_id);
 assert.equal(r.content,ref.content,'Changed original text '+r.pilot_id);
 const decision=map.get(r.pilot_id)??{decision:'retain',reason_codes:[],evidence:'',reason:'Chưa phát hiện nội dung rác/quảng cáo rõ để loại ở lượt rà nội dung này; nhãn vẫn cần duyệt riêng.'};
 if(decision.evidence)assert.ok(r.content.includes(decision.evidence),'Evidence mismatch '+r.pilot_id);
 return {...r,content_qc:{...decision,origin:'assistant_content_review',human_confirmed:false,version:'skincare-content-qc-v2-20261022',source_text_hash:r.text_hash}};
});
const excluded=records.filter(r=>r.content_qc.decision==='exclude');
const held=records.filter(r=>r.content_qc.decision==='needs_review');
const retained=records.filter(r=>r.content_qc.decision==='retain');
assert.equal(excluded.length,12);assert.equal(held.length,0);assert.equal(retained.length,288);
assert.ok(excluded.some(r=>r.pilot_id==='SKIN-P0036'));
// QC never edits sentiment labels, annotation provenance, or human confirmation.
for(let i=0;i<records.length;i++){
 const {content_qc,...unchanged}=records[i];assert.deepEqual(unchanged,source.records[i]);
}
assert.equal(new Set([...excluded,...held,...retained].map(r=>r.pilot_id)).size,source.records.length);
const provenance={version:'skincare-content-qc-v2-20261022',date:'2026-10-22',source_file:path.basename(input),source_sha256:sourceHash,
 scope:'Content quality only; AI-assisted decisions, not independent human gold. Retain does not mean labels are correct or ready for training.',
 counts:{total:records.length,exclude:excluded.length,needs_review:held.length,retain:retained.length}};
fs.mkdirSync(output,{recursive:true});
function write(name,subset,kind){
 const value={...source,content_qc_run:{...provenance,subset:kind},records:subset};
 fs.writeFileSync(path.join(output,name),JSON.stringify(value,null,2)+'\n');
 const actual=JSON.parse(fs.readFileSync(path.join(output,name),'utf8'));
 assert.equal(actual.records.length,subset.length);validateImport(actual,dataset);
}
write('final1_content_qc_all300.json',records,'all_with_marks');
write('retained_288_label_review_pending.json',retained,'retained_content_candidates');
write('excluded_12_quarantine.json',excluded,'excluded_content_quarantine');
if(held.length)write('needs_review.json',held,'manual_content_decision_required');
fs.writeFileSync(path.join(output,'content_qc_manifest.json'),JSON.stringify({...provenance,decisions:[...excluded,...held].map(({pilot_id,content_qc})=>({pilot_id,...content_qc}))},null,2)+'\n');
const table=[...excluded,...held].map(r=>`| ${r.pilot_id} | ${r.content_qc.decision} | ${r.content_qc.reason} |`).join('\n');
fs.writeFileSync(path.join(output,'README.md'),`# Đánh dấu review rác/quảng cáo — 22/10/2026

Đã rà nội dung từ final1.json: 300 review, 12 câu đánh dấu loại, không còn câu chờ quyết định nội dung, 288 câu còn lại giữ làm ứng viên duyệt nhãn. Phiên bản v2 loại thêm câu 36 sau khi người dùng giao trợ lý quyết định. Quyết định nội dung do trợ lý thực hiện theo yêu cầu của người dùng; chưa phải gán nhãn độc lập của người thứ hai. Bản QC v1 được giữ nguyên ở thư mục trước đó.

## Các file

- final1_content_qc_all300.json: đủ 300 câu, thêm content_qc.decision và lý do. Đây là bản chính có đánh dấu; không ghi đè nguồn.
- excluded_12_quarantine.json: nguyên văn và nhãn cũ của 12 câu bị loại (gồm câu 36), giữ để phục hồi/kiểm tra.
- retained_288_label_review_pending.json: 288 ứng viên qua lượt rà nội dung, chưa phải tập train/gold đã hoàn tất duyệt nhãn.
- content_qc_manifest.json: ID, quyết định, lý do và SHA-256 của file đầu vào.

Không sửa bất kỳ ô sentiment nào, không tự biến review rác thành not_mentioned và không tự đánh dấu reviewed=true. Các review thiếu quà, phàn nàn hàng giả, khen/chê chung, chưa dùng hoặc chỉ nêu thói quen dùng chống nắng không bị loại chỉ vì nằm ngoài 8 khía cạnh. Review 136 và 295 vẫn được giữ; review 36 đã quyết định loại theo ủy quyền của người dùng.

## Danh sách loại/cần xem

| ID | Quyết định | Lý do |
|---|---|---|
${table}

## Sử dụng tiếp

Lượt sau xử lý nhãn trên 288 ứng viên. Khi tạo dữ liệu train, chỉ lấy content_qc.decision=retain; nhãn vẫn cần kiểm tra reviewed, uncertain và các tiêu chí chia tập riêng. Các quyết định loại không phải một lớp sentiment mới.

Giao diện gán nhãn hiện tại chưa giữ trường content_qc khi nhập/xuất. Các file QC này được quản lý riêng trong thư mục này; không dùng thao tác nhập/xuất web để thay thế bản đánh dấu chính. Tác vụ này chỉ đánh dấu dữ liệu, chưa sửa giao diện hay train.

Kiểm tra đã chạy: không thay đổi 300 nội dung/nhãn/trạng thái duyệt; các tập tách không giao nhau và hợp lại đủ 300 ID; bằng chứng đều tồn tại trong nguyên văn; input SHA-256 trước và sau không đổi.
`,'utf8');
assert.equal(sha256(fs.readFileSync(input)),sourceHash,'Source file must be unchanged');
console.log(JSON.stringify({...provenance,output,verification:'All assertions passed; source and labels unchanged'},null,2));
