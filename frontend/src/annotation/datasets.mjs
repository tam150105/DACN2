export function annotationBatch(search=''){
 const batch=new URLSearchParams(search).get('batch');
 const teacher35k=/^skincare35teacher-([1-9]|1[0-9]|2[0-2])$/.exec(batch??'');
 if(teacher35k){
  const n=Number(teacher35k[1]),num=String(n).padStart(2,'0');
  return {id:batch,count:n===22?150:500,
   data:`/annotation/skincare35teacher-20261108/data_${num}.json`,
   draft:`/annotation/skincare35teacher-20261108/draft_${num}.json`};
 }
 const delta35k=/^skincare35delta-([1-9]|1[0-9]|2[0-2])$/.exec(batch??'');
 if(delta35k){
  const n=Number(delta35k[1]),num=String(n).padStart(2,'0');
  return {id:batch,count:n===22?150:500,
   data:`/annotation/skincare35delta-20261108/data_${num}.json`,
   draft:`/annotation/skincare35delta-20261108/draft_${num}.json`};
 }
 const delta50k=/^skincare50delta-([1-9]|[12][0-9]|30)$/.exec(batch??'');
 if(delta50k){
  const n=Number(delta50k[1]),num=String(n).padStart(2,'0');
  return {id:batch,count:500,
   data:`/annotation/skincare50delta-20261112/data_${num}.json`,
   draft:`/annotation/skincare50delta-20261112/draft_${num}.json`};
 }
 const skincare35kArchived=/^skincare35000-(v3|v4)-([1-9]|[12][0-9]|3[01])$/.exec(batch??'');
 if(skincare35kArchived){
  const revision=skincare35kArchived[1],n=Number(skincare35kArchived[2]),num=String(n).padStart(2,'0');
  return {id:`skincare35000-${n}`,archived:true,currentHref:`/annotate.html?batch=skincare35000-${n}`,count:n===31?216:500,
   data:`/annotation/skincare35000-${revision}/data_${num}.json`,draft:`/annotation/skincare35000-${revision}/draft_${num}.json`};
 }
 const skincare35k=/^skincare35000-([1-9]|[12][0-9]|3[01])$/.exec(batch??'');
 if(skincare35k){
  const n=Number(skincare35k[1]),num=String(n).padStart(2,'0');
  return {id:batch,count:n===31?216:500,
   data:`/annotation/skincare35000-v5/data_${num}.json`,draft:`/annotation/skincare35000-v5/draft_${num}.json`,
   previous:{dataset_id:`skincare35000-v4-batch${num}-20261027`,data:`/annotation/skincare35000-v4/data_${num}.json`,
    draft:`/annotation/skincare35000-v4/draft_${num}.json`,href:`/annotate.html?batch=skincare35000-v4-${n}`},
   previousAlternatives:[{dataset_id:`skincare35000-v3-batch${num}-20261027`,data:`/annotation/skincare35000-v3/data_${num}.json`,
    draft:`/annotation/skincare35000-v3/draft_${num}.json`,href:`/annotate.html?batch=skincare35000-v3-${n}`}]};
 }
 const skincare15kArchive=/^skincare15000-(r4|r5|r6|r7|r11|r13|r14)-([1-9]|[12][0-9]|30)$/.exec(batch??'');
 if(skincare15kArchive){
  const revision=skincare15kArchive[1],n=Number(skincare15kArchive[2]),num=String(n).padStart(2,'0');
  return {id:`skincare15000-${n}`,archived:true,currentHref:`/annotate.html?batch=skincare15000-${n}`,count:500,
   data:`/annotation/skincare15000-${revision}/data_${num}.json`,draft:`/annotation/skincare15000-${revision}/draft_${num}.json`};
 }
 const skincare15k=/^skincare15000-([1-9]|[12][0-9]|30)$/.exec(batch??'');
 if(skincare15k){
  const num=String(Number(skincare15k[1])).padStart(2,'0');
  const n=Number(skincare15k[1]);
  return {id:batch,count:500,data:`/annotation/skincare15000-r15/data_${num}.json`,draft:`/annotation/skincare15000-r15/draft_${num}.json`,
   previous:{dataset_id:`skincare15000-r14-batch${num}-20261025`,data:`/annotation/skincare15000-r14/data_${num}.json`,
    draft:`/annotation/skincare15000-r14/draft_${num}.json`,href:`/annotate.html?batch=skincare15000-r14-${n}`},
   previousAlternatives:[{dataset_id:`skincare15000-r13-batch${num}-20261025`,data:`/annotation/skincare15000-r13/data_${num}.json`,
    draft:`/annotation/skincare15000-r13/draft_${num}.json`,href:`/annotate.html?batch=skincare15000-r13-${n}`},
    {dataset_id:`skincare15000-r11-batch${num}-20261025`,data:`/annotation/skincare15000-r11/data_${num}.json`,
    draft:`/annotation/skincare15000-r11/draft_${num}.json`,href:`/annotate.html?batch=skincare15000-r11-${n}`},
    {dataset_id:`skincare15000-r7-batch${num}-20261025`,data:`/annotation/skincare15000-r7/data_${num}.json`,
    draft:`/annotation/skincare15000-r7/draft_${num}.json`,href:`/annotate.html?batch=skincare15000-r7-${n}`},
    {dataset_id:`skincare15000-r6-batch${num}-20261025`,data:`/annotation/skincare15000-r6/data_${num}.json`,
    draft:`/annotation/skincare15000-r6/draft_${num}.json`,href:`/annotate.html?batch=skincare15000-r6-${n}`},
    {dataset_id:`skincare15000-r5-batch${num}-20261025`,data:`/annotation/skincare15000-r5/data_${num}.json`,
    draft:`/annotation/skincare15000-r5/draft_${num}.json`,href:`/annotate.html?batch=skincare15000-r5-${n}`},
    {dataset_id:`skincare15000-r4-batch${num}-20261025`,data:`/annotation/skincare15000-r4/data_${num}.json`,
    draft:`/annotation/skincare15000-r4/draft_${num}.json`,href:`/annotate.html?batch=skincare15000-r4-${n}`}],
   originalHref:`/annotate.html?batch=skincare15000-r4-${n}`};
 }
 const archived=/^train5000-v1-([1-9])$/.exec(batch??'');
 if(archived){
  const number=Number(archived[1]),num=String(number).padStart(2,'0');
  return {id:`train5000-${number}`,archived:true,currentHref:`/annotate.html?batch=train5000-${number}`,
   count:number===9?220:500,data:`/annotation/train5000-batch-${num}.json`,draft:`/annotation/ai-draft-train5000-batch-${num}.json`};
 }
 const expansion=/^train5000-([1-9])$/.exec(batch??'');
 if(expansion){
  const number=Number(expansion[1]);
  const num=String(number).padStart(2,'0');
  return {id:batch,count:number===9?220:500,data:`/annotation/train5000-v2-batch-${num}.json`,draft:`/annotation/ai-draft-train5000-v2-batch-${num}.json`,
   previous:{dataset_id:`skincare-train5000-expansion-batch${number}-20261024`,data:`/annotation/train5000-batch-${num}.json`,
    draft:`/annotation/ai-draft-train5000-batch-${num}.json`,href:`/annotate.html?batch=train5000-v1-${number}`}};
 }
 if(batch==='validation')return {id:'validation',count:750,data:'/annotation/validation750-v2.json',draft:'/annotation/ai-draft-validation750-v2.json',previous:{dataset_id:'skincare-validation-candidate-v1-20261023',data:'/annotation/validation750.json',draft:'/annotation/ai-draft-validation750.json'}};
 if(batch==='manual5000check')return {id:'manual5000check',count:100,data:'/annotation/skincare-manual-audit-100-20261101/data.json',draft:'/annotation/skincare-manual-audit-100-20261101/draft.json'};
 if(batch==='skincare35delta-final100')return {id:'skincare35delta-final100',count:100,data:'/annotation/skincare35delta-final-100-20261112/data.json',draft:'/annotation/skincare35delta-final-100-20261112/draft.json'};
 if(batch==='2')return {id:'2',count:500,data:'/annotation/batch2-500.json',draft:'/annotation/ai-draft-batch2-500.json'};
 // Test is deliberately not published through the development annotation UI.
 if(batch && batch!=='1')throw new Error('Đợt này chưa được mở trong công cụ gán nhãn.');
 return {id:'1',count:300,data:'/annotation/pilot300.json',draft:'/annotation/ai-draft-remaining260.json'};
}
