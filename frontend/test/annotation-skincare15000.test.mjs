import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {annotationBatch} from '../src/annotation/datasets.mjs';
import {validateImport,mergeAIDraft,choose,blank} from '../src/annotation/model.mjs';

test('15000 proposals have isolated identities and preserve human edits',()=>{
 const ids=new Set(),hashes=new Set(),datasets=new Set();
 let total=0,uncertainRows=0,uncertainCells=0;
 for(let i=1;i<=30;i++){
  const route=annotationBatch(`?batch=skincare15000-r4-${i}`);
  const read=url=>JSON.parse(fs.readFileSync(new URL('../public'+url,import.meta.url),'utf8'));
  const data=read(route.data),draft=read(route.draft);
  assert.equal(data.records.length,500);assert.equal(draft.records.length,500);
  assert.ok(!datasets.has(data.dataset_id));datasets.add(data.dataset_id);
  const validated=validateImport(draft,data);
  assert.equal(Object.keys(validated).length,500);
  for(const [j,r] of draft.records.entries()){
   assert.ok(!ids.has(r.pilot_id));ids.add(r.pilot_id);
   assert.ok(!hashes.has(r.text_hash));hashes.add(r.text_hash);
   assert.equal(r.content,data.records[j].content);
   assert.equal(r.reviewed,false);assert.equal(r.gold,false);assert.equal(r.eligible_for_training,false);
   assert.deepEqual(data.records[j].labels,{});
   assert.equal(Object.keys(r.labels).length,8);
   const unknown=Object.values(r.labels).filter(x=>x==='uncertain').length;
   uncertainCells+=unknown;uncertainRows+=Number(unknown>0);total++;
  }
  const id=data.records[0].pilot_id;
  const human={[id]:choose(blank(),'skin_reaction','negative')};
  const merged=mergeAIDraft(human,draft,data);
  assert.equal(merged.added,499);assert.deepEqual(merged.annotations[id],human[id]);
 }
 assert.equal(total,15000);assert.equal(uncertainRows,7409);assert.equal(uncertainCells,12498);
 assert.throws(()=>annotationBatch('?batch=skincare15000-31'));
 assert.throws(()=>annotationBatch('?batch=skincare15000-0'));
});
