import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {annotationBatch} from '../src/annotation/datasets.mjs';
import {validateImport,migrateRevision,mergeAIDraft,choose,blank} from '../src/annotation/model.mjs';

test('r15 exposes the completed full pass and preserves edits across all 30 batches',()=>{
 const read=p=>JSON.parse(fs.readFileSync(new URL('../public'+p,import.meta.url),'utf8'));
 let total=0,qc=0,redacted=0;const ids=new Set();
 for(let n=1;n<=30;n++){
  const route=annotationBatch(`?batch=skincare15000-${n}`);
  const data=read(route.data),draft=read(route.draft),old=read(route.previous.data),oldDraft=read(route.previous.draft);
  assert.ok(data.dataset_id.includes('r15'));assert.equal(data.records.length,500);
  assert.ok(old.dataset_id.includes('r14'));assert.ok(route.previousAlternatives.some(r=>r.dataset_id.includes('r13')));
  assert.equal(Object.keys(validateImport(draft,data)).length,500);
  assert.ok(data.revision_summary.includes('3.651'));
  data.records.forEach((r,i)=>{
   assert.ok(!ids.has(r.pilot_id));ids.add(r.pilot_id);
   assert.equal(r.text_hash,old.records[i].text_hash);assert.equal(r.content,old.records[i].content);
   if(r.display_redacted)redacted++;
   const d=draft.records[i];assert.equal(d.gold,false);assert.equal(d.reviewed,false);assert.equal(d.eligible_for_training,false);
   if(d.notes.includes('[QC nội dung]'))qc++;total++;
  });
  const edit=choose(blank(),'skin_reaction','negative');edit.notes='My correction stays';
  const migrated=migrateRevision({schema_version:1,dataset_id:old.dataset_id,records:[{...old.records[0],...edit}]},old,oldDraft,data);
  const merged=mergeAIDraft(migrated.annotations,draft,data);
  assert.equal(merged.annotations[data.records[0].pilot_id].notes,edit.notes);
  assert.equal(merged.annotations[data.records[0].pilot_id].labels.skin_reaction,'negative');
 }
 assert.equal(total,15000);assert.equal(qc,215);assert.equal(redacted,2);
});
