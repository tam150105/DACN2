import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {annotationBatch} from '../src/annotation/datasets.mjs';
import {mergeAIDraft} from '../src/annotation/model.mjs';

test('35k expansion has 31 isolated batches, valid drafts and no automatic review',()=>{
 let rows=0;const ids=new Set();
 for(let n=1;n<=31;n++){
  const route=annotationBatch(`?batch=skincare35000-${n}`);
  assert.ok(route.previous.dataset_id.startsWith('skincare35000-v4-'));
  const read=p=>JSON.parse(fs.readFileSync(new URL('../public'+p,import.meta.url),'utf8'));
  const data=read(route.data),draft=read(route.draft);
  assert.equal(data.records.length,route.count);
  assert.equal(draft.records.length,route.count);
  assert.ok(draft.dataset_id.startsWith('skincare35000-v5-'));
  const merged=mergeAIDraft({},draft,data);
  assert.equal(merged.added,route.count);
  for(const r of draft.records){
   assert.equal(ids.has(r.pilot_id),false);ids.add(r.pilot_id);
   assert.equal(r.reviewed,false);assert.equal(r.gold,false);assert.equal(r.eligible_for_training,false);
  }
  rows+=route.count;
 }
 assert.equal(rows,15216);
 assert.throws(()=>annotationBatch('?batch=skincare35000-32'));
 assert.throws(()=>annotationBatch('?batch=skincare35000-0'));
});

test('skincare35delta-final100 publishes 100 unique reviewed proposals without automatic confirmation',()=>{
 const route=annotationBatch('?batch=skincare35delta-final100');
 assert.equal(route.count,100);
 const read=p=>JSON.parse(fs.readFileSync(new URL('../public'+p,import.meta.url),'utf8'));
 const data=read(route.data),draft=read(route.draft);
 assert.equal(data.records.length,100);
 assert.equal(draft.records.length,100);
 assert.equal(data.dataset_id,'skincare35delta-final-100-20261112');
 const merged=mergeAIDraft({},draft,data);
 assert.equal(merged.added,100);
 const ids=new Set(),hashes=new Set();
 for(const r of draft.records){
  assert.equal(ids.has(r.pilot_id),false);ids.add(r.pilot_id);
  assert.equal(hashes.has(r.text_hash),false);hashes.add(r.text_hash);
  assert.equal(r.reviewed,false);assert.equal(r.gold,false);assert.equal(r.human_confirmed,false);assert.equal(r.eligible_for_training,false);
 }
});
