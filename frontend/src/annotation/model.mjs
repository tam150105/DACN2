export const ASPECTS = [
 ['skincare_texture','Kết cấu & thẩm thấu','Đặc/lỏng, thấm, tán, nhờn rít, vón khi thoa.'],
 ['skincare_effectiveness','Hiệu quả sử dụng','Kết quả khách kể: dưỡng ẩm, làm sạch, kiềm dầu, cải thiện da…'],
 ['skin_suitability','Phù hợp với da','Có nhận xét hợp/không hợp; chỉ nêu loại da chưa đủ.'],
 ['skin_reaction','Phản ứng trên da','Rát, ngứa, mẩn, châm chích, hoặc không gây kích ứng.'],
 ['smell','Mùi hương','Cảm nhận về mùi sản phẩm.'],
 ['price','Giá cả','Đắt/rẻ, đáng tiền, ưu đãi.'],
 ['packing','Đóng gói','Đóng hàng, chống sốc, bảo vệ hàng; khác thiết kế chai.'],
 ['shipping','Giao hàng','Tốc độ và kết quả giao nhận, không suy lỗi đơn vị vận chuyển.'],
];
export const OPTIONS=[['not_mentioned','Không đề cập','0'],['negative','Tiêu cực','1'],['neutral','Trung lập','2'],['positive','Tích cực','3'],['uncertain','Phân xử','4']];
export const blank=()=>({labels:{},notes:'',evidence:'',reviewed:false,reviewer:'',updated_at:null});
export const complete=r=>ASPECTS.every(([key])=>OPTIONS.some(([value])=>r?.labels?.[key]===value));
export const needsReview=r=>Object.values(r?.labels??{}).includes('uncertain');
export function choose(record,key,value){
 if(!ASPECTS.some(([a])=>a===key)||!OPTIONS.some(([v])=>v===value)) throw new Error('Invalid annotation');
 return {...blank(),...record,labels:{...record?.labels,[key]:value},reviewed:false};
}
export function fillEmpty(record){
 const labels={...record?.labels};
 for(const [key] of ASPECTS) if(!labels[key]) labels[key]='not_mentioned';
 return {...blank(),...record,labels,reviewed:false};
}
export function validateImport(data,dataset){
 if(data?.schema_version!==1||data?.dataset_id!==dataset.dataset_id||!Array.isArray(data.records)) throw new Error('File không thuộc bộ pilot này.');
 const known=new Map(dataset.records.map(r=>[r.pilot_id,r.text_hash]));
 const result={};
 for(const r of data.records){
  if(!known.has(r.pilot_id)||known.get(r.pilot_id)!==r.text_hash||result[r.pilot_id]) throw new Error('Mã review bị trùng hoặc khác dữ liệu gốc.');
  const labels=r.labels??{};
  if(typeof labels!=='object'||Array.isArray(labels)||Object.entries(labels).some(([key,value])=>!ASPECTS.some(([a])=>a===key)||!OPTIONS.some(([v])=>v===value))) throw new Error('File chứa nhãn không hợp lệ.');
  for(const field of ['notes','evidence','reviewer']) if(r[field]!=null && (typeof r[field]!=='string'||r[field].length>20000)) throw new Error('Ghi chú không hợp lệ.');
  const origin=['ai_draft','ai_assisted_human_reviewed'].includes(r.label_origin)?r.label_origin:'human_interface';
  result[r.pilot_id]={...blank(),labels:{...labels},notes:r.notes??'',evidence:r.evidence??'',reviewer:r.reviewer??'',reviewed:r.reviewed===true&&complete(r),updated_at:typeof r.updated_at==='string'?r.updated_at:null,label_origin:origin,draft_id:typeof r.draft_id==='string'?r.draft_id.slice(0,100):undefined};
 }
 return result;
}
export function exportData(dataset,annotations){
 return {schema_version:1,dataset_id:dataset.dataset_id,taxonomy:'skincare-v1',exported_at:new Date().toISOString(),records:dataset.records.map(r=>{
  const annotation=annotations[r.pilot_id];
  const ai=['ai_draft','ai_assisted_human_reviewed'].includes(annotation?.label_origin);
  return {...r,...blank(),...annotation,label_origin:ai?(annotation.reviewed?'ai_assisted_human_reviewed':'ai_draft'):'human_interface',status:annotation?.reviewed?(needsReview(annotation)?'needs_adjudication':'human_labeled_not_adjudicated'):(ai?'ai_draft_pending_human_review':'draft')};
 })};
}
export function mergeAIDraft(annotations,payload,dataset){
 const drafts=validateImport(payload,dataset),result={...annotations};let added=0;
 for(const [id,draft] of Object.entries(drafts)){
  const previous=annotations[id];
  // Preserve even partially filled human work, notes, evidence and confirmed all-N rows.
  if(previous&&(previous.reviewed||Object.keys(previous.labels??{}).length||previous.notes||previous.evidence||previous.reviewer))continue;
  if(draft.label_origin!=='ai_draft'||!complete(draft))throw Error('Bản nháp AI không hợp lệ.');
  result[id]={...draft,reviewed:false,reviewer:''};added++;
 }
 return {annotations:result,added};
}
export function migrateRevision(previousPayload,previousDataset,previousDraft,nextDataset){
 const old=validateImport(previousPayload,previousDataset);
 const draft=validateImport(previousDraft,previousDataset);
 const hashes=new Map(previousDataset.records.map(r=>[r.pilot_id,r.text_hash]));
 const result={};let preserved=0,retired=0;
 const target=new Map(nextDataset.records.map(r=>[r.pilot_id,r.text_hash]));
 for(const [id,row] of Object.entries(old)){
  const before=draft[id];
  const sameLabels=before&&ASPECTS.every(([key])=>row.labels[key]===before.labels[key])&&Object.keys(row.labels).length===8;
  const untouched=before&&row.label_origin==='ai_draft'&&!row.reviewed&&!row.reviewer&&sameLabels&&row.notes===before.notes&&row.evidence===before.evidence;
  if(untouched)continue; // New revision may replace only untouched AI suggestions.
  if(target.get(id)!==hashes.get(id)){retired++;continue;}
  result[id]=row;preserved++;
 }
 return {annotations:result,preserved,retired};
}
export function exportCSV(dataset,annotations){
 const safe=value=>{let s=String(value??''); if(/^[=+@\-\t\r]/.test(s)) s="'"+s; return '"'+s.replaceAll('"','""')+'"';};
 const headers=['pilot_id','product_name','content',...ASPECTS.map(([key])=>key),'evidence','notes','reviewer','status','label_origin','draft_id'];
 const rows=exportData(dataset,annotations).records.map(r=>[r.pilot_id,r.product_name,r.content,...ASPECTS.map(([key])=>r.labels[key]??''),r.evidence,r.notes,r.reviewer,r.status,r.label_origin,r.draft_id]);
 return '\uFEFF'+[headers,...rows].map(row=>row.map(safe).join(',')).join('\r\n');
}
