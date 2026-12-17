import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {ASPECTS,complete,validateImport,mergeAIDraft} from '../frontend/src/annotation/model.mjs';

const root=new URL('../',import.meta.url);
const location='data/processed/skincare_v2_preparation_20261022/';
const datasetBytes=fs.readFileSync(new URL('frontend/public/annotation/batch2-500.json',root));
const dataset=JSON.parse(datasetBytes);
const decisions=JSON.parse(fs.readFileSync(new URL(location+'ai_draft_batch2_rows.json',root),'utf8'));
assert.equal(decisions.rows.length,500);
assert.deepEqual(decisions.aspect_order,ASPECTS.map(([key])=>key));
const seen=new Set();
const quarantine=[35,49,173,249,303,348,406,442];
const records=decisions.rows.map(([n,codes,reason])=>{
 assert.ok(Number.isInteger(n)&&n>=1&&n<=500&&!seen.has(n));seen.add(n);
 assert.equal(codes.length,8);assert.ok(reason);
 const labels=Object.fromEntries(ASPECTS.map(([key],i)=>{const value=decisions.codebook[codes[i]];assert.ok(value);return [key,value];}));
 const original=dataset.records[n-1];
 assert.equal(original.pilot_id,'SKIN-B2-'+String(n).padStart(4,'0'));
 if(quarantine.includes(n))assert.ok(Object.values(labels).every(v=>v==='uncertain'));
 return {...original,labels,notes:'[AI nháp — chưa duyệt] '+reason,evidence:'',reviewer:'',reviewed:false,
  label_origin:'ai_draft',draft_id:'assistant-batch2-500-v1-20261022',updated_at:'2026-10-22',
  status:'ai_draft_pending_human_review',gold:false,
  content_qc_suggestion:quarantine.includes(n)?'quarantine_pending_human_decision':'not_assessed_as_clean'};
});
const payload={schema_version:1,dataset_id:dataset.dataset_id,taxonomy:'skincare-v1',
 draft_id:'assistant-batch2-500-v1-20261022',method:decisions.method,
 dataset_sha256:crypto.createHash('sha256').update(datasetBytes).digest('hex'),records};
const validated=validateImport(payload,dataset);
assert.equal(Object.keys(validated).length,500);
assert.ok(Object.values(validated).every(r=>complete(r)&&!r.reviewed&&!r.reviewer));
const merged=mergeAIDraft({},payload,dataset);assert.equal(merged.added,500);
// Even a single human label or note takes precedence over the draft for that whole record.
const id=dataset.records[0].pilot_id;
const human={[id]:{labels:{smell:'negative'},reviewed:false,notes:'Human note'}};
const preserved=mergeAIDraft(human,payload,dataset);
assert.equal(preserved.added,499);assert.deepEqual(preserved.annotations[id],human[id]);
assert.equal(mergeAIDraft(merged.annotations,payload,dataset).added,0);
const serialized=JSON.stringify(payload,null,2)+'\n';
fs.writeFileSync(new URL(location+'ai_draft_batch2_500.json',root),serialized);
fs.writeFileSync(new URL('frontend/public/annotation/ai-draft-batch2-500.json',root),serialized);
const distribution=Object.fromEntries(ASPECTS.map(([key])=>[key,records.reduce((a,r)=>(a[r.labels[key]]=(a[r.labels[key]]??0)+1,a),{})]));
const report={records:500,label_cells:4000,human_confirmed:0,
 uncertain_rows:records.filter(r=>Object.values(r.labels).includes('uncertain')).length,
 uncertain_cells:records.reduce((n,r)=>n+Object.values(r.labels).filter(v=>v==='uncertain').length,0),
 quarantine_suggestion_ids:quarantine.map(n=>dataset.records[n-1].pilot_id),
 distribution,method:decisions.method,verification:'500 legal unique records; merge preserves human edits; repeated merge is idempotent.'};
fs.writeFileSync(new URL(location+'ai_draft_batch2_report.json',root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,distribution:undefined},null,2));
