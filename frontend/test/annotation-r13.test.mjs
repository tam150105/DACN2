import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {annotationBatch} from '../src/annotation/datasets.mjs';
import {validateImport,migrateRevision,mergeAIDraft,choose,blank} from '../src/annotation/model.mjs';

test('r13 publishes all identities and new content decisions without losing user edits',()=>{
 const read=p=>JSON.parse(fs.readFileSync(new URL('../public'+p,import.meta.url),'utf8'));
 const ids=new Set();let total=0,qc=0,redacted=0,unknown=0;
 for(let n=1;n<=30;n++){
  const route=annotationBatch(`?batch=skincare15000-r13-${n}`);
  const data=read(route.data),draft=read(route.draft);
  const num=String(n).padStart(2,'0');
  const prior=read(`/annotation/skincare15000-r11/data_${num}.json`),priorDraft=read(`/annotation/skincare15000-r11/draft_${num}.json`);
  assert.ok(data.dataset_id.includes('r13'));assert.equal(data.records.length,500);
  assert.equal(Object.keys(validateImport(draft,data)).length,500);
  for(let i=0;i<500;i++){
   const r=draft.records[i],old=prior.records[i];assert.ok(!ids.has(r.pilot_id));ids.add(r.pilot_id);
   assert.equal(r.pilot_id,old.pilot_id);assert.equal(r.text_hash,old.text_hash);
   if(r.display_redacted){redacted++;assert.ok(r.content.startsWith('[Nội dung'));}else assert.equal(r.content,old.content);
   assert.equal(r.reviewed,false);assert.equal(r.gold,false);assert.equal(r.eligible_for_training,false);
   if(r.notes.includes('[QC nội dung]'))qc++;
   if(Object.values(r.labels).includes('uncertain'))unknown++;
   total++;
  }
  const edit=choose(blank(),'skincare_effectiveness','negative');edit.notes='My reviewed text';
  const payload={schema_version:1,dataset_id:prior.dataset_id,records:[{...prior.records[0],...edit}]};
  const migrated=migrateRevision(payload,prior,priorDraft,data);
  const merged=mergeAIDraft(migrated.annotations,draft,data);
  assert.equal(merged.annotations[data.records[0].pilot_id].notes,'My reviewed text');
  assert.equal(merged.annotations[data.records[0].pilot_id].labels.skincare_effectiveness,'negative');
 }
 assert.equal(total,15000);assert.equal(qc,210);assert.equal(redacted,2);assert.ok(unknown>=3865);
});
