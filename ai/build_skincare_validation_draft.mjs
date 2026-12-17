import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {ASPECTS,complete,validateImport,mergeAIDraft} from '../frontend/src/annotation/model.mjs';

const root=new URL('../',import.meta.url);
const folder='data/processed/skincare_evaluation_candidates_20261023/';
const read=path=>fs.readFileSync(new URL(path,root),'utf8');
const dataset=JSON.parse(read(folder+'validation_annotation_750.json'));
const decisions=read(folder+'validation_draft_decisions.txt').trim().split(/\r?\n/).map(line=>line.trim().split(/\s+/));
const codebook={N:'not_mentioned','-':'negative','0':'neutral','+':'positive','?':'uncertain'};
const notes={
 11:'Có trường skincare nhưng phần sau là chuỗi vô nghĩa; cần rà tính hợp lệ nội dung.',
 25:'Trộn nhận xét đóng gói với áo/vải và đoạn hướng dẫn skincare chép lại.',
 37:'Nội dung proxy/mạng và chuỗi không liên quan review skincare.',
 56:'Nhận xét ốp, không khớp sản phẩm kem dưỡng.',
 61:'Giới thiệu cây dành dành, không phải trải nghiệm sản phẩm.',
 64:'Nhận xét khẩu vị thú cưng, không khớp kem dưỡng mặt.',
 85:'Nói dành cho body trong khi tên sản phẩm là kem dưỡng; cần rà phạm vi và đúng sản phẩm.',
 98:'Đoạn quảng bá NIPT/Grab, không phải trải nghiệm kem dưỡng.',
 101:'Câu chúc/tán gẫu, không có trải nghiệm skincare có nghĩa.',
 149:'Đăng tìm người giúp đẩy xe, không liên quan sản phẩm.',
 153:'Có ý giá sale nhưng trộn chuỗi tán gẫu vô nghĩa; rà phần nào có thể giữ.',
 162:'Chuỗi tán gẫu không có nhận xét skincare rõ.',
 180:'Tán gẫu không có nhận xét sản phẩm rõ.',
 191:'Tin sự việc bệnh viện, không phải review sản phẩm.',
 195:'Trộn son dưỡng và kem chưa dùng; không chuyển hiệu quả dưỡng môi sang kem dưỡng.',
 214:'Có nhận xét kem nhưng trộn câu chuyện bán Milo; cần xem phần review có thể tách.',
 217:'Tìm gia sư HSK, không liên quan sản phẩm.',
 242:'Chỉ nói ảnh/video để lấy xu, không có nhận xét sản phẩm.',
 269:'Mùi bưởi xịt lưu hương, có dấu hiệu nói về sản phẩm khác serum Torriden.',
 295:'Bảng xếp hạng sao nam, không liên quan skincare.',
 314:'Văn mẫu quảng bá dài lặp lời khen và giá, cần rà tính hợp lệ trước khi giữ.',
 340:'Đoạn trả lời lên ý tưởng/concept, không liên quan sản phẩm.',
 355:'Chuỗi ký tự vô nghĩa, không đủ thông tin gán nhãn.',
 374:'Đoạn tiếng Đức về dây thần kinh, không phải review skincare tiếng Việt.',
 394:'Nhận xét tint/bám màu son trong sản phẩm serum, lệch sản phẩm.',
 396:'Trích dẫn tuổi trẻ/công việc, không liên quan sản phẩm.',
 397:'Chuỗi văn bản và mã không có nhận xét sản phẩm rõ.',
 410:'Quảng cáo dịch vụ spa/nặn mụn, không phải trải nghiệm serum.',
 428:'Đoạn tin thị trường tài chính, không phải review serum.',
 434:'Trộn trường skincare với câu tán gẫu Việt/Anh, cần rà tính hợp lệ.',
 458:'Nhận xét son dừa/dưỡng môi trong sản phẩm serum bí đao.',
 462:'Mô tả tổng quát nhiều sản phẩm Hydra B5 giống đoạn giới thiệu chép lại, chưa phải trải nghiệm cá nhân rõ.',
 468:'Miếng dán giữ nhiệt, không khớp serum.',
 484:'Chuỗi ký tự không có nghĩa ở các trường nhận xét.',
 495:'Câu chuyện bánh trung thu, không liên quan serum.',
 497:'Nói nhiều sản phẩm bí đao, nhược điểm thuộc sữa rửa mặt; cần xác định nhãn nào áp dụng serum.',
 501:'Nói dùng body/mặt và lượng nhận gần hết; cần rà phạm vi và tình trạng giao nhận.',
 532:'Định nghĩa hóa học, không liên quan sản phẩm.',
 538:'Tán gẫu không có thông tin skincare rõ.',
 539:'Chuỗi tên/ký tự lặp lại, không có nhận xét sản phẩm.',
 613:'Chỉ nói ảnh/video minh họa và chuỗi tiếng Anh, chưa có review rõ.',
 624:'Các trường không đủ nghĩa, trộn chuỗi tán gẫu.',
 626:'Bài mẹo giao tiếp/ngoại hình dài, không phải trải nghiệm kem chống nắng.',
 646:'Chuỗi tiếng Anh không liên quan sản phẩm.',
 723:'Nhận xét mặt nạ hỏng trong sản phẩm chống nắng; cần xác định quà tặng hay lệch sản phẩm.',
 738:'Đoạn giới thiệu kính mát, không phải kem chống nắng.',
 2:'Nắp lỏng thuộc dụng cụ/bao bì sản phẩm; chưa tự ép thành đóng gói vận chuyển.',
 39:'Vòi bơm khó dùng thuộc thiết kế/dụng cụ, ngoài tám khía cạnh hiện tại.',
 50:'Không nhận sản phẩm nên không suy kết cấu/mùi; các nhận xét chưa thể biết giữ trung lập.',
 52:'Làm mịn có ích nhưng trắng sáng chậm/chưa rõ: cần phân xử đầu hiệu quả tổng hợp.',
 94:'Trường phù hợp loại da chỉ ghi tốt, thiếu nội dung xác định khía cạnh.',
 137:'Dành cho da ghi ok không xác định loại da hay sự phù hợp; cần người rà.',
 174:'Hợp da khô nhưng chống chỉ định da dầu trong cùng câu; không ép cảm xúc tổng hợp thành trung lập.',
 197:'Mùi thơm thuộc xịt bưởi, có thể khác sản phẩm chính.',
 220:'Trường dành cho da ghi ok; thiếu ngữ cảnh xác định phù hợp.',
 260:'Có ý muốn dùng thử rồi mua lại nhưng cũng viết hết mụn; cần xác định trải nghiệm/thời điểm.',
 273:'Dành cho da ghi ok không đủ ngữ cảnh sự phù hợp.',
 304:'Chuẩn bị lâu nhưng giao nhanh: cần phân xử đánh giá tổng hợp quá trình giao nhận.',
 338:'Header dưỡng ẩm tốt mâu thuẫn với phần chưa dùng/chưa thể đánh giá.',
 395:'Không xác nhận kết luận hàng giả; phản ứng mụn và thời điểm dùng chưa rõ, nhãn mùi không có bằng chứng.',
 413:'Không xác nhận sự hiểu nhầm ưu đãi là giao thiếu; cần đọc lại số lọ thực nhận/kỳ vọng.',
 437:'Bôi thử chán là nhận xét chung, chưa rõ do kết cấu hay hiệu quả.',
 448:'Đỡ bong tróc nhưng không giảm mụn sau một chai; hiệu quả tổng hợp có nhiều chiều.',
 460:'Giảm mụn khi dùng nhưng lên mụn sau ngừng; không tự khẳng định phản ứng do sản phẩm.',
 491:'Mùi không thích thuộc kem dưỡng, giá hời thuộc serum; cần tránh gộp nhãn khác sản phẩm.',
 525:'So hai phiên bản: xanh kiềm dầu hơn nhưng vàng nhẹ/mịn hơn; cần chốt phiên bản đang được đánh giá.',
 562:'Màu chất kem khác mô tả; chưa tự kết luận là giao nhầm sản phẩm.',
 596:'Không hợp kit trà xanh là quà tặng, không tự gán cho sản phẩm cherry chính.',
 603:'Header công dụng ok nhưng kết luận không nên mua; không rõ nhược điểm thuộc đầu nào.',
 614:'Nhận xét dựa ảnh không có trong bộ văn bản; chưa thể suy hộp hỏng.',
 632:'Nhận xét có điều kiện về người hợp/không hợp, chưa có trải nghiệm cụ thể rõ.',
 643:'Tem hướng dẫn serum không khớp kem chống nắng là vấn đề nhãn hàng, không tự suy sentiment hiệu quả.',
 668:'Chỉ gán trải nghiệm chống nắng; không xác nhận hay lặp lời khuyên bôi sản phẩm vào miệng.',
 675:'Trường dành cho da chỉ ghi ok, không có bằng chứng phù hợp cụ thể.',
 680:'Giao nhanh nhưng giao nhầm, kèm trích dẫn ngoài chủ đề; cần phân xử giao nhận.',
 736:'Header kiểm soát dầu/nâng tông ok nhưng nói chưa dùng; cần phân xử hiệu quả.',
 745:'Có nhận xét đổ dầu/loang lổ nhưng trộn câu không liên quan; cần rà ranh giới kết cấu/hiệu quả.',
};
assert.equal(decisions.length,750);
const records=decisions.map(([number,codes],index)=>{
 const n=Number(number);assert.equal(n,index+1);assert.equal(codes.length,8);
 const labels=Object.fromEntries(ASPECTS.map(([key],i)=>{assert.ok(codebook[codes[i]]);return [key,codebook[codes[i]]];}));
 const qc=codes==='????????';
 const reason=notes[n]??(codes.includes('?')?'Có mô tả nhiều chiều hoặc chưa đủ ngữ cảnh ở khía cạnh đánh dấu phân xử; cần người đọc chốt.':'Gán theo văn bản và guideline skincare-v1; không dùng số sao/nhãn nguồn.');
 return {...dataset.records[index],labels,reviewer:'',reviewed:false,evidence:'',
  notes:'[AI nháp — chưa duyệt] '+(qc?'[QC nội dung] ':'')+reason,
  label_origin:'ai_draft',draft_id:'assistant-validation-750-v1-20261023',updated_at:'2026-10-23',
  status:'ai_draft_pending_human_review',gold:false,
  content_qc_suggestion:qc?'quarantine_pending_human_decision':'not_assessed_as_clean'};
});
const payload={schema_version:1,dataset_id:dataset.dataset_id,taxonomy:'skincare-v1',
 draft_id:'assistant-validation-750-v1-20261023',
 method:'Assistant read all 750 validation texts and authored semantic labels using skincare-v1. No source ratings/labels, external API, or test annotations used. Not independently adjudicated.',
 dataset_sha256:crypto.createHash('sha256').update(read(folder+'validation_annotation_750.json')).digest('hex'),records};
const validated=validateImport(payload,dataset);
assert.equal(Object.keys(validated).length,750);
assert.ok(Object.values(validated).every(r=>complete(r)&&!r.reviewed&&!r.reviewer));
assert.equal(mergeAIDraft({},payload,dataset).added,750);
const id=dataset.records[0].pilot_id,human={[id]:{labels:{packing:'negative'},notes:'Human',reviewed:false}};
assert.deepEqual(mergeAIDraft(human,payload,dataset).annotations[id],human[id]);
const serialized=JSON.stringify(payload,null,2)+'\n';
fs.writeFileSync(new URL(folder+'ai_draft_validation_750.json',root),serialized);
fs.writeFileSync(new URL('frontend/public/annotation/validation750.json',root),read(folder+'validation_annotation_750.json'));
fs.writeFileSync(new URL('frontend/public/annotation/ai-draft-validation750.json',root),serialized);
const report={records:750,human_confirmed:0,label_cells:6000,
 uncertain_rows:records.filter(r=>Object.values(r.labels).includes('uncertain')).length,
 uncertain_cells:records.reduce((n,r)=>n+Object.values(r.labels).filter(v=>v==='uncertain').length,0),
 content_qc_pending_ids:records.filter(r=>r.content_qc_suggestion==='quarantine_pending_human_decision').map(r=>r.pilot_id),
 distribution:Object.fromEntries(ASPECTS.map(([key])=>[key,records.reduce((counts,r)=>(counts[r.labels[key]]=(counts[r.labels[key]]??0)+1,counts),{})])),
 method:payload.method,test_labels_generated:false,training_started:false};
fs.writeFileSync(new URL(folder+'validation_draft_report.json',root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,distribution:undefined,content_qc_pending_ids:report.content_qc_pending_ids.length},null,2));
