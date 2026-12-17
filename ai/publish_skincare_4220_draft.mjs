import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {ASPECTS,complete,mergeAIDraft,validateImport} from '../frontend/src/annotation/model.mjs';

const root=new URL('../',import.meta.url);
const folder='outputs/skincare_train5000_draft_20261024/';
const read=p=>fs.readFileSync(new URL(p,root),'utf8');
const digest=p=>crypto.createHash('sha256').update(fs.readFileSync(new URL(p,root))).digest('hex');
const path=p=>new URL(p,root);
assert.ok(!fs.existsSync(path(folder+'publication_manifest.json')),'Preserve published draft revision.');
const rows=read(folder+'context_review.jsonl').trim().split(/\r?\n/).map(JSON.parse);
const lookup=new Map(rows.map(r=>[r.pilot_id,r]));
assert.equal(lookup.size,4220);
const diagnostics=JSON.parse(read(folder+'diagnostics.json'));
assert.equal(digest('data/processed/skincare_batch2_checked_20261023/combined_development_780.jsonl'),diagnostics.source_sha256);
assert.equal(digest('bamibert_source_sqrt_capped/classifier.pt'),diagnostics.baseline_classifier_sha256);
assert.equal(digest('data/processed/skincare_validation_refined_v2_20261023/ai_draft_validation_750_v2.json'),diagnostics.validation_sha256);
assert.equal(digest('data/processed/skincare_test_review_20261023/test_seal.json'),diagnostics.test_seal_sha256);
const draftId='local-assisted-skincare4220-v1-20261024';
const method='Weak draft: auxiliary word/character TF-IDF + balanced logistic regression fitted only on 780 user-accepted development reviews; 3-fold product-group OOF exploratory thresholds; phrase-scoped weak evidence rules. 170 reviews read directly by assistant. Other 4050 were not individually read semantically. No source stars or source numeric labels copied. No BamiBERT fine-tuning, external API, heldout model scoring, human confirmation or gold creation.';
const files=[];const full=[];const used=new Set();
for(let batch=1;batch<=9;batch++){
 const number=String(batch).padStart(2,'0');
 const dataPath=`frontend/public/annotation/train5000-batch-${number}.json`;
 const dataset=JSON.parse(read(dataPath));
 const records=dataset.records.map(base=>{
  const row=lookup.get(base.pilot_id);assert.ok(row&&!used.has(base.pilot_id));used.add(base.pilot_id);
  assert.equal(row.text_hash,base.text_hash);assert.equal(row.content,base.content);
  const direct=row.draft_method==='assistant_direct_semantic_read';
  const qc=row.content_qc_flags.length>0;
  const uncertain=ASPECTS.filter(([a])=>row.labels[a]==='uncertain').map(([,name])=>name);
  const prefix=direct?'[AI đọc trực tiếp — chưa duyệt độc lập] ':'[Nháp tự động cục bộ — chưa duyệt] ';
  let notes=prefix+(row.semantic_review_note??'Gợi ý từ mô hình phụ và cụm từ; chưa được đọc ngữ nghĩa riêng từng câu, không dùng thẳng để train.');
  if(qc&&!notes.includes('[QC nội dung]'))notes+=' [QC nội dung] Có dấu hiệu lệch nội dung, nhiều sản phẩm hoặc quảng bá; cần rà/cách ly, không coi là mọi khía cạnh vắng mặt.';
  if(uncertain.length)notes+=' Cần phân xử: '+uncertain.join(', ')+'.';
  const matched=ASPECTS.flatMap(([a,name])=>row.evidence_rules[a].normalized_evidence.slice(0,2).map(s=>`${name}: ${s}`));
  const evidence=direct?'Đối chiếu nguyên văn: '+row.content.slice(0,900)+(row.content.length>900?'…':''):
      matched.length?'Dấu hiệu cụm từ đã chuẩn hoá (gợi ý yếu, cần đối chiếu nguyên văn): '+matched.join(' | '):'Mô hình phụ đề xuất; chưa có bằng chứng cụm từ rõ. Cần đọc nội dung gốc.';
  const result={...base,labels:row.labels,notes,evidence,label_origin:'ai_draft',draft_id:draftId,
   label_method:row.draft_method,reviewed:false,reviewer:'',gold:false,eligible_for_training:false,
   status:'ai_draft_pending_human_review',updated_at:'2026-10-24',
   content_qc_suggestion:qc?'quarantine_pending_context_review':'not_independently_assessed_as_clean'};
  assert.ok(complete(result));assert.equal(Object.keys(result.labels).length,8);
  if(qc)assert.deepEqual(new Set(Object.values(result.labels)),new Set(['uncertain']));
  return result;
 });
 const payload={schema_version:1,dataset_id:dataset.dataset_id,taxonomy:'skincare-v1',draft_id:draftId,
  dataset_sha256:digest(dataPath),method,records};
 const validated=validateImport(payload,dataset);assert.equal(Object.keys(validated).length,records.length);
 const merged=mergeAIDraft({},payload,dataset);assert.equal(merged.added,records.length);
 assert.equal(mergeAIDraft(merged.annotations,payload,dataset).added,0);
 const first=records[0].pilot_id;
 const human={[first]:{labels:{smell:'negative'},notes:'Đã sửa riêng',reviewed:false,reviewer:'User'}};
 const preserved=mergeAIDraft(human,payload,dataset);
 assert.equal(preserved.added,records.length-1);assert.deepEqual(preserved.annotations[first],human[first]);
 const original=`${folder}ai_draft_batch_${number}.json`;
 const pub=`frontend/public/annotation/ai-draft-train5000-batch-${number}.json`;
 assert.ok(!fs.existsSync(path(original))&&!fs.existsSync(path(pub)));
 files.push({original,pub,payload,dataPath});full.push(...records);
}
assert.equal(used.size,4220);assert.equal(full.length,4220);
for(const item of files){const text=JSON.stringify(item.payload,null,2)+'\n';fs.writeFileSync(path(item.original),text);fs.writeFileSync(path(item.pub),text);}
const summary={rows:4220,label_cells:33760,batches:9,human_confirmed:0,gold_rows:0,
 direct_semantic_reviewed:full.filter(r=>r.label_method==='assistant_direct_semantic_read').length,
 weak_model_rule_suggestions:full.filter(r=>r.label_method!=='assistant_direct_semantic_read').length,
 uncertain_rows:full.filter(r=>Object.values(r.labels).includes('uncertain')).length,
 uncertain_cells:full.reduce((n,r)=>n+Object.values(r.labels).filter(v=>v==='uncertain').length,0),
 qc_rows:full.filter(r=>r.content_qc_suggestion==='quarantine_pending_context_review').length,
 method,checkpoint_unchanged:true,bamibert_training_started:false,
 diagnostics_sha256:digest(folder+'diagnostics.json'),semantic_overrides_sha256:digest(folder+'semantic_overrides.json'),
 batch_files:files.map(f=>({path:f.pub,sha256:digest(f.pub),source_dataset_sha256:digest(f.dataPath),rows:f.payload.records.length})),
 limitations:['Weak preannotation is not independent gold and has not been verified against a heldout human-labeled skincare set.',
 'Model confidence is uncalibrated. Reported OOF metrics use previously accepted development labels only.',
 'Suspected garbage/promotions remain uncertain for QC; no quarantine deletion or replacement is automatic.',
 'Existing browser labels, partial labels, notes and confirmations take precedence over the draft.']};
fs.writeFileSync(path(folder+'publication_manifest.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({...summary,method:undefined,batch_files:undefined,limitations:undefined},null,2));
