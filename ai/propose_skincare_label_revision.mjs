import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {ASPECTS,complete,validateImport} from '../frontend/src/annotation/model.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const input=path.join(root,'outputs/skincare-content-qc-20261022-v2/final1_content_qc_all300.json');
const bytes=fs.readFileSync(input),source=JSON.parse(bytes.toString('utf8'));
const dataset=JSON.parse(fs.readFileSync(path.join(root,'frontend/public/annotation/pilot300.json'),'utf8'));
validateImport(source,dataset);
const N='not_mentioned',U='uncertain',P='positive',M='negative',Z='neutral';
// Review-specific proposals, not regex sentiment inference or agreement with AI drafts.
const proposals=[
 [1,{skincare_effectiveness:N,skin_suitability:N},'Thấm lâu/bí và nổi mụn là texture/reaction; chưa có hiệu quả mục tiêu hoặc kết luận hợp/không hợp rõ.'],
 [2,{skincare_effectiveness:N,skin_suitability:N},'Khô/khó bôi trong lúc thoa thuộc texture; không suy hiệu quả hoặc suitability.'],
 [3,{skincare_effectiveness:N},'Sản phẩm tốt/vichy khỏi bàn là lời khen chung, chưa có kết quả sử dụng cụ thể.'],
 [4,{skin_reaction:N},'Không cải thiện mụn và dầu hơn thuộc hiệu quả; không nói mọc thêm mụn/rát/ngứa.'],
 [5,{skin_suitability:N},'Dưỡng ẩm không duy trì đến sáng chưa tự hỗ trợ đầu hợp da.'],
 [7,{skin_suitability:N,skin_reaction:N,smell:Z},'Mọi loại da là mô tả; đỡ mụn là hiệu quả, không phải dung nạp; nước hoa mô tả mùi chưa có thích/ghét.'],
 [9,{skin_suitability:N,skin_reaction:N,skincare_texture:U},'Da dầu chỉ metadata; không có phản ứng; kết cấu bị chê lỏng nhưng lại nói cũng ổn, cần phân xử ý trái chiều.'],
 [15,{smell:U,packing:U},'Ký tự k ở trường mùi thiếu nghĩa; Bao bì:ok chưa rõ thiết kế hay đóng hàng. Không tự chê mùi/khen đóng hàng.'],
 [17,{price:N},'Thiếu quà khuyến mãi không phải nhận xét đắt/rẻ.'],
 [18,{skincare_effectiveness:N,skin_suitability:N},'Khó tán/khô và ngứa hỗ trợ texture/reaction, không đủ cho hiệu quả và hợp da.'],
 [19,{skincare_effectiveness:N,skin_suitability:N,skin_reaction:N},'Finish đẹp, thấm nhanh và không bết chỉ hỗ trợ texture positive.'],
 [20,{skincare_effectiveness:Z},'Chưa biết có trắng không là chưa đánh giá công dụng, không phải hiệu quả tiêu cực.'],
 [22,{skin_suitability:M,skin_reaction:N},'Không dành cho da khô là đánh giá phù hợp tiêu cực; khô khi thoa chưa phải phản ứng kích ứng.'],
 [25,{skincare_texture:N,skin_suitability:N,skin_reaction:N,skincare_effectiveness:U},'Kiềm dầu khá nhưng xuống tông nhiều là mixed hiệu quả; ba đầu khác không có bằng chứng riêng.'],
 [27,{skincare_texture:N,skin_suitability:N,skin_reaction:N},'Không mô tả kết cấu hoặc phản ứng. Mọi loại da không chứng minh phù hợp thực tế. Shipping đã được người dùng sửa đúng nên giữ nguyên.'],
 [29,{skin_suitability:N,skin_reaction:N},'Nhanh thấm và sáng tone thuộc texture/effectiveness, không suy hợp da hoặc không kích ứng.'],
 [32,{skin_suitability:N,skin_reaction:N},'Dễ thoa, thấm và hiệu quả ổn không đồng nghĩa hợp da/không kích ứng.'],
 [34,{skincare_texture:N,skincare_effectiveness:N,price:N,packing:U},'Dùng thích là lời khen chung, không có giá. Bao bì đẹp/sang cần phân biệt thiết kế với đóng hàng.'],
 [35,{skin_suitability:N},'Dưỡng ẩm bình thường thuộc effectiveness; không có đánh giá hợp da.'],
 [37,{price:N},'Không được minisize là vấn đề quà tặng, không phải giá.'],
 [40,{skincare_texture:M,skincare_effectiveness:N,skin_suitability:N},'Bóng nhờn và không thích là texture negative, không phải hiệu quả hoặc hợp da.'],
 [49,{skin_suitability:N,skincare_effectiveness:Z},'Liệt kê da thường/da khô chỉ mô tả đối tượng. Chống nắng mô tả chức năng; đỉnh là khen chung, chưa nêu kết quả công dụng.'],
 [61,{skincare_effectiveness:N,skin_suitability:N,packing:N},'Các trường c/ts không đủ nghĩa. Thẩm mỹ và nhãn mác thuộc bao bì sản phẩm, chưa phải đóng hàng vận chuyển.'],
 [62,{skin_reaction:N},'Bợn/rít chỉ hỗ trợ texture negative; chưa có ngứa/rát/mẩn.'],
 [65,{packing:N},'Review chê mùi và nghi hàng giả; không có nhận xét đóng hàng.'],
 [71,{skin_reaction:N},'Da mịn, ít dầu thuộc hiệu quả/cảm giác; không đồng nghĩa không kích ứng.'],
 [92,{skincare_texture:U,shipping:U},'Dầu khi vừa thoa nhưng dùng cùng dưỡng lại khá thích: texture mixed. Nhanh chóng có thể bổ nghĩa đóng gói, không chắc đang khen giao hàng.'],
 [94,{skincare_effectiveness:U},'Lỗ chân lông chưa có tác dụng nhưng có kiềm dầu một chút, không tự ép mixed thành neutral.'],
 [104,{packing:N,skincare_effectiveness:U},'Thiết kế miếng chắn/nắp không phải packing vận chuyển. Kiềm dầu tốt ở má nhưng không tốt ở vùng T là mixed.'],
 [112,{skincare_texture:U},'Thấm nhanh:cung là trường bị gõ thiếu; chưa đủ chắc để gán positive.'],
 [170,{skincare_effectiveness:U},'Sáng da có chút cải thiện nhưng không giảm thâm, cần phân xử theo quy tắc mixed.'],
 [176,{skincare_effectiveness:U},'Thu nhỏ lỗ chân lông/mịn hơn nhưng kiềm dầu chưa tốt: mixed, không chỉ chọn vế tích cực.'],
 [177,{packing:N},'Khác dạng chai/tuýp là giao khác phiên bản, không chứng minh đóng hàng kém. Giữ shipping negative.'],
 [182,{skincare_texture:U},'Dễ tán nhưng đôi khi không tiệp và loang vệt: cùng đầu có đánh giá trái chiều.'],
 [188,{packing:N,shipping:M},'Gửi không đúng mẫu là giao nhận sai mẫu, không phải đóng hàng.'],
 [205,{skin_reaction:N},'Dưỡng và giảm kích ứng là hiệu quả được kể; chưa có nhận xét rõ về bản thân sản phẩm có/không gây kích ứng. Giữ effectiveness positive.'],
 [224,{skin_suitability:U},'Hai phiên bản vàng xanh/hồng có đánh giá phù hợp trái chiều; cần xác minh SKU trước khi chọn một polarity.'],
 [236,{skincare_effectiveness:U},'Nâng tone mặt được khen nhưng cổ ít nâng; mụn đã có reaction riêng. Không suy hiệu quả toàn bộ tiêu cực từ phản ứng mụn.'],
 [238,{smell:U},'Có thích mùi nhưng cũng chê hơi nồng; cần thống nhất mixed, không tự ép neutral.'],
 [247,{skincare_texture:U},'Thẩm thấu tốt nhưng không thích cảm giác không trơn khi thoa: mixed texture.'],
 [248,{skincare_effectiveness:N},'Chất lượng khỏi bàn là lời khen chung, chưa có kết quả skincare cụ thể.'],
 [255,{skincare_effectiveness:U},'Kiềm dầu rất tốt nhưng Chứ thấy thu nhỏ lcl có thể là lỗi gõ chưa thấy; cần phân xử.'],
 [259,{skin_reaction:U},'Đầu câu phủ định lên mụn, cuối lại kể mụn trắng; không tự chọn một vế để kết luận.'],
 [266,{skin_suitability:U},'Không phù hợp hoặc hàng giả mới là hai giả thuyết của tác giả, chưa phải đánh giá không hợp chắc chắn. Reaction negative được giữ.'],
 [273,{skin_suitability:N,skincare_texture:U},'Da dầu chỉ là điều kiện bôi lượng ít; chưa có kết luận hợp/không hợp. Texture vừa khen thấm/mát vừa cảnh báo bí nếu bôi nhiều, cần rà cách xử lý điều kiện.'],
 [276,{skincare_effectiveness:Z},'Giúp khỏe/sáng da được liệt kê như chức năng, không có lời kể kết quả thực tế.'],
 [291,{skin_suitability:U},'Không khuyên cho da vàng/không trắng là về màu da và finish. Cần chốt suitability có bao gồm màu da hay chỉ loại da; giữ uncertain trước khi chốt phạm vi.'],
 [296,{skincare_texture:U},'Chê chất lỏng chảy xuống mũi nhưng khen thấm nhanh, phải áp dụng cùng quy tắc mixed với các câu khác.'],
];
const scopeChecks=[
 [7,['packing'],'Sự cố nước tẩy trang là món khác trong đơn, không tự gán cho serum hiện tại.'],
 [57,['skincare_effectiveness','skin_reaction'],'Trải nghiệm của bạn tác giả, không phải trực tiếp. Chốt có nhận lời kể gián tiếp hay phải mask.'],
 [68,['skin_suitability','skin_reaction'],'Lời khuyên tốt cho da dầu nhưng bong tróc cho da khô; chốt đối tượng/loại da của nhãn.'],
 [87,['smell'],'Khen trường mùi rồi chê không ưng trong trải nghiệm; nháp chọn negative theo câu trải nghiệm, người duyệt kiểm tra.'],
 [118,['skincare_effectiveness','skin_reaction'],'Hiệu quả kể từ mẹ và phản ứng của bản thân, cần chốt quy tắc khác chủ thể.'],
 [184,['skincare_texture'],'Có hai sản phẩm nước nghệ và tinh chất; rà đúng đối tượng trước train.'],
 [220,['skincare_effectiveness'],'Dùng cả serum và kem, cải thiện thuộc cả bộ; chưa tách tác dụng sản phẩm hiện tại.'],
 [224,['skincare_effectiveness','skin_reaction'],'So sánh hai SKU, không chuyển tác dụng/triệu chứng của SKU kia thành nhãn cho SKU hiện tại.'],
 [232,['skincare_effectiveness','skincare_texture','smell'],'Nhận xét chính cho chai hồng so chai tím, cần đối chiếu sản phẩm/SKU đang gán.'],
];
const proposed=new Map(proposals.map(([n,labels,reason])=>['SKIN-P'+String(n).padStart(4,'0'),{labels,reason}]));
assert.equal(proposed.size,proposals.length);
const checks=new Map(scopeChecks.map(([n,aspects,reason])=>['SKIN-P'+String(n).padStart(4,'0'),{aspects,reason}]));
const changes=[],resets=[];
const records=source.records.map(r=>{
 if(r.content_qc.decision!=='retain')return r;
 const proposal=proposed.get(r.pilot_id),labels={...r.labels};
 const rowChanges=[];
 if(proposal)for(const [aspect,to] of Object.entries(proposal.labels)){
  assert.ok(ASPECTS.some(([key])=>key===aspect));
  if(labels[aspect]!==to){rowChanges.push({pilot_id:r.pilot_id,aspect,from:labels[aspect],to,reason:proposal.reason});labels[aspect]=to;}
 }
 const scope=checks.get(r.pilot_id);
 if(!rowChanges.length&&!scope)return r;
 changes.push(...rowChanges);
 if(r.reviewed)resets.push(r.pilot_id);
 const previous={labels:r.labels,notes:r.notes,evidence:r.evidence,reviewed:r.reviewed,reviewer:r.reviewer,label_origin:r.label_origin,status:r.status,updated_at:r.updated_at};
 const reviewNote=[proposal&&rowChanges.length?'Đề xuất sửa: '+proposal.reason:null,scope?'Cần duyệt phạm vi: '+scope.reason:null].filter(Boolean).join('\n');
 return {...r,labels,notes:[r.notes,'[Đề xuất rà nhãn 22/10/2026 — chưa được người dùng duyệt]',reviewNote].filter(Boolean).join('\n'),reviewed:false,reviewer:'',label_origin:'ai_draft',status:'ai_draft_pending_human_review',draft_id:'skincare-label-revision-v1-20261022',updated_at:'2026-10-22',
  label_revision:{version:'skincare-label-revision-v1-20261022',origin:'assistant_review_proposal',human_approved:false,previous_annotation:previous,changes:rowChanges,scope_review:scope??null}};
});
const retained=records.filter(r=>r.content_qc.decision==='retain');
assert.equal(retained.length,288);assert.equal(records.length,300);
for(let i=0;i<records.length;i++){
 assert.equal(records[i].content,source.records[i].content);assert.equal(records[i].text_hash,source.records[i].text_hash);
 assert.deepEqual(records[i].content_qc,source.records[i].content_qc);
 assert.ok(complete(records[i]));
 if(records[i].content_qc.decision==='exclude')assert.deepEqual(records[i],source.records[i]);
 if(records[i].label_revision)assert.equal(records[i].reviewed,false);
 else assert.deepEqual(records[i],source.records[i]);
}
const out=path.join(root,'outputs/skincare-label-proposal-20261022');fs.mkdirSync(out,{recursive:true});
const digest=crypto.createHash('sha256').update(bytes).digest('hex');
const metadata={version:'skincare-label-revision-v1-20261022',source_qc_file:path.relative(root,input),source_sha256:digest,human_approved:false,
 changed_rows:new Set(changes.map(r=>r.pilot_id)).size,changed_cells:changes.length,scope_check_rows:scopeChecks.length,confirmation_reset_ids:resets,
 uncertain_rows:retained.filter(r=>Object.values(r.labels).includes(U)).length,
 note:'Proposal only; not gold and not training-ready. Existing content exclusions are preserved. Uncertain maps to -100 only when building training data later.'};
for(const [name,subset] of [['proposed_all300_with_qc.json',records],['proposed_retained288.json',retained]]){
 const payload={...source,label_revision_run:metadata,records:subset};validateImport(payload,dataset);
 fs.writeFileSync(path.join(out,name),JSON.stringify(payload,null,2)+'\n');
 validateImport(JSON.parse(fs.readFileSync(path.join(out,name),'utf8')),dataset);
}
fs.writeFileSync(path.join(out,'change_manifest.json'),JSON.stringify({...metadata,changes,scope_checks:scopeChecks.map(([n,aspects,reason])=>({pilot_id:'SKIN-P'+String(n).padStart(4,'0'),aspects,reason}))},null,2)+'\n');
const aspectNames=Object.fromEntries(ASPECTS.map(([key,title])=>[key,title]));
const title={not_mentioned:'Không đề cập',negative:'Tiêu cực',neutral:'Trung lập',positive:'Tích cực',uncertain:'Phân xử'};
const rows=changes.map(c=>`| ${c.pilot_id} | ${aspectNames[c.aspect]} | ${title[c.from]} → ${title[c.to]} | ${c.reason} |`).join('\n');
fs.writeFileSync(path.join(out,'REVIEW_CHANGES.md'),`# Đề xuất sửa nhãn — chưa duyệt

Đã đối chiếu các phát hiện rà nhãn với bản final1 và quyết định loại nội dung v2. ${metadata.changed_rows} câu có ${changes.length} ô đề xuất đổi; ${metadata.scope_check_rows} câu có ghi chú cần rà phạm vi (có thể trùng câu sửa). ${metadata.uncertain_rows} câu còn ít nhất một nhãn Phân xử trong bản đề xuất. Đây không phải số lỗi đã được người gán độc lập xác nhận.

12 câu loại vẫn cách ly; 288 câu giữ lại. Không thay đổi final1.json, các file QC v2 hay trạng thái trình duyệt. Câu được đề xuất sửa hoặc cần rà phạm vi đều reviewed=false, không mượn tên người dùng để xác nhận. Nhãn cũ, ghi chú cũ và người gán cũ lưu trong label_revision.previous_annotation. Các câu không có đề xuất giữ nguyên toàn bộ trạng thái, không có nghĩa được trợ lý chứng nhận đúng.

## Đọc và duyệt

- proposed_retained288.json: bản đề xuất nhãn cho 288 câu, giữ metadata QC.
- proposed_all300_with_qc.json: đủ 300 câu để đối chiếu cả nhóm cách ly.
- change_manifest.json: thay đổi từng ô và lý do, cùng các câu cần rà đúng đối tượng.
- Ghi chú AI trước đó được giữ để truy vết; ghi chú đề xuất mới nằm ở cuối. Người duyệt cần cập nhật/xóa ghi chú lỗi thời khi chốt.

Giao diện web hiện tại chưa giữ metadata QC/revision qua nhập/xuất; chưa nhập các file này vào web tự động. Bản này để duyệt đề xuất riêng trước khi tích hợp vòng duyệt. Chưa tạo vector train hoặc huấn luyện model. Khi tạo dữ liệu train sau này, Phân xử phải được phân xử hoặc mask -100, không ép trung lập.

## Các ô đề xuất đổi

| ID | Khía cạnh | Nhãn cũ → đề xuất | Lý do |
|---|---|---|---|
${rows}

## Các câu cần rà phạm vi/chủ thể

${scopeChecks.map(([n,aspects,reason])=>'- SKIN-P'+String(n).padStart(4,'0')+': '+reason+' ('+aspects.join(', ')+')').join('\n')}

## Kiểm tra đã thực hiện

Đủ 300 ID gốc, tập giữ lại 288; các nhãn hợp lệ; nguyên văn/text_hash và content_qc không đổi; 12 câu loại không thay đổi bất kỳ trường nào; các câu sửa không tự được xác nhận; file nguồn có SHA-256 không đổi sau khi tạo đề xuất.
`,'utf8');
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),digest);
console.log(JSON.stringify({...metadata,output:out,verification:'Assertions passed'},null,2));
