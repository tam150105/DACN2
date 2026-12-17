import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {annotationBatch} from '../frontend/src/annotation/datasets.mjs';
import {validateImport,mergeAIDraft,migrateRevision,choose,blank} from '../frontend/src/annotation/model.mjs';

const read=url=>JSON.parse(fs.readFileSync(new URL('../frontend/public'+url,import.meta.url),'utf8'));
test('archived r7 preserves 15000 previous proposals and recoverable user work',()=>{
 const ids=new Set(),hashes=new Set();let total=0,replaced=0;
 for(let n=1;n<=30;n++){
  const route=annotationBatch(`?batch=skincare15000-r7-${n}`);
  const data=read(route.data),draft=read(route.draft);
  const priorRoute=annotationBatch(`?batch=skincare15000-r4-${n}`);
  const prior=read(priorRoute.data),priorDraft=read(priorRoute.draft);
  assert.equal(data.records.length,500);assert.equal(draft.records.length,500);
  const current=annotationBatch(`?batch=skincare15000-${n}`);
  assert.ok([current.previous,...current.previousAlternatives].some(x=>x.dataset_id===data.dataset_id));
  const validated=validateImport(draft,data);assert.equal(Object.keys(validated).length,500);
  const same=data.records.find(r=>prior.records.some(o=>o.pilot_id===r.pilot_id));
  if(same){
   const changed=choose(blank(),'shipping','negative');changed.notes='User edit';
   const old={schema_version:1,dataset_id:prior.dataset_id,records:[{...prior.records.find(r=>r.pilot_id===same.pilot_id),...changed}]};
   const migrated=migrateRevision(old,prior,priorDraft,data);
   assert.equal(migrated.preserved,1);assert.equal(migrated.annotations[same.pilot_id].notes,'User edit');
   assert.equal(mergeAIDraft(migrated.annotations,draft,data).annotations[same.pilot_id].labels.shipping,'negative');
  }
  for(const r of draft.records){
   assert.ok(!ids.has(r.pilot_id));ids.add(r.pilot_id);
   assert.ok(!hashes.has(r.text_hash));hashes.add(r.text_hash);
   assert.equal(Object.keys(r.labels).length,8);
   assert.ok(!Object.values(r.labels).includes('uncertain'));
   assert.equal(r.reviewed,false);assert.equal(r.gold,false);assert.equal(r.eligible_for_training,false);
   if(r.pilot_id.startsWith('SKIN-R5-'))replaced++;
   total++;
  }
 }
 assert.equal(total,15000);assert.equal(replaced,5181);
});
