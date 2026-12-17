import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {annotationBatch} from '../src/annotation/datasets.mjs';
import {validateImport,mergeAIDraft,migrateRevision,choose,blank} from '../src/annotation/model.mjs';

test('context revision keeps uncertainty explicit, preserves edits and all original identities',()=>{
 const ids=new Set(),hashes=new Set();let total=0,unknown=0,qc=0;
 const read=p=>JSON.parse(fs.readFileSync(new URL('../public'+p,import.meta.url),'utf8'));
 for(let n=1;n<=30;n++){
  const route=annotationBatch(`?batch=skincare15000-r11-${n}`),previous=annotationBatch(`?batch=skincare15000-r7-${n}`);
  const data=read(route.data),draft=read(route.draft),old=read(previous.data),oldDraft=read(previous.draft);
  assert.equal(data.records.length,500);assert.equal(draft.records.length,500);
  assert.notEqual(data.dataset_id,old.dataset_id);
  const validated=validateImport(draft,data);assert.equal(Object.keys(validated).length,500);
  for(let i=0;i<500;i++){
   const r=draft.records[i];assert.ok(!ids.has(r.pilot_id));ids.add(r.pilot_id);
   assert.ok(!hashes.has(r.text_hash));hashes.add(r.text_hash);
   for(const key of ['pilot_id','content','text_hash'])assert.equal(r[key],old.records[i][key]);
   assert.equal(r.reviewed,false);assert.equal(r.gold,false);assert.equal(r.eligible_for_training,false);
   assert.equal(Object.keys(r.labels).length,8);
   if(Object.values(r.labels).includes('uncertain'))unknown++;
   if(r.notes.includes('[QC nội dung]'))qc++;
   total++;
  }
  const id=data.records[0].pilot_id,edit=choose(blank(),'skin_reaction','negative');edit.notes='User correction';
  const oldExport={schema_version:1,dataset_id:old.dataset_id,records:[{...old.records[0],...edit}]};
  const migrated=migrateRevision(oldExport,old,oldDraft,data);
  assert.equal(migrated.preserved,1);
  const merged=mergeAIDraft(migrated.annotations,draft,data);
  assert.equal(merged.annotations[id].notes,'User correction');assert.equal(merged.annotations[id].labels.skin_reaction,'negative');
 }
 assert.equal(total,15000);assert.equal(qc,497);assert.ok(unknown>=4999);
});
