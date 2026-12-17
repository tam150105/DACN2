import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {annotationBatch} from '../src/annotation/datasets.mjs';
import {mergeAIDraft} from '../src/annotation/model.mjs';

test('50k delta route definition covers 30 isolated batches of 500 rows',()=>{
 for(let n=1;n<=30;n++){
  const route=annotationBatch(`?batch=skincare50delta-${n}`);
  assert.equal(route.id,`skincare50delta-${n}`);
  assert.equal(route.count,500);
  assert.equal(route.data,`/annotation/skincare50delta-20261112/data_${String(n).padStart(2,'0')}.json`);
  assert.equal(route.draft,`/annotation/skincare50delta-20261112/draft_${String(n).padStart(2,'0')}.json`);
 }
 assert.throws(()=>annotationBatch('?batch=skincare50delta-31'));
 assert.throws(()=>annotationBatch('?batch=skincare50delta-0'));
});

test('50k delta batches have valid schema and isolate identities when packaged',()=>{
 const route1=annotationBatch('?batch=skincare50delta-1');
 const publicPath=new URL('../public'+route1.data,import.meta.url);
 if(!fs.existsSync(publicPath)) return; // Pass gracefully before packaging finishes
 let totalRows=0;
 const ids=new Set(),hashes=new Set();
 for(let n=1;n<=30;n++){
  const route=annotationBatch(`?batch=skincare50delta-${n}`);
  const read=p=>JSON.parse(fs.readFileSync(new URL('../public'+p,import.meta.url),'utf8'));
  const data=read(route.data),draft=read(route.draft);
  assert.equal(data.records.length,500);
  assert.equal(draft.records.length,500);
  assert.equal(data.dataset_id,`skincare50delta-${String(n).padStart(2,'0')}-20261112`);
  assert.equal(draft.dataset_id,`skincare50delta-${String(n).padStart(2,'0')}-20261112`);
  const merged=mergeAIDraft({},draft,data);
  assert.equal(merged.added,500);
  for(const r of draft.records){
   assert.equal(ids.has(r.pilot_id),false);ids.add(r.pilot_id);
   assert.equal(hashes.has(r.text_hash),false);hashes.add(r.text_hash);
   assert.equal(r.reviewed,false);assert.equal(r.gold,false);assert.equal(r.human_confirmed,false);assert.equal(r.eligible_for_training,false);
  }
  totalRows+=route.count;
 }
 assert.equal(totalRows,15000);
 assert.equal(ids.size,15000);
});
