import test from 'node:test';
import assert from 'node:assert/strict';
import {ASPECTS,blank,choose,fillEmpty,complete,validateImport,exportCSV,exportData,mergeAIDraft,migrateRevision} from '../src/annotation/model.mjs';
import fs from 'node:fs';
import {annotationBatch} from '../src/annotation/datasets.mjs';
const dataset={dataset_id:'pilot',records:[{pilot_id:'p1',text_hash:'hash',product_name:'Test',content:'=SUM(1,2)'}]};

test('train expansion uses nine isolated unlabeled batches and never defaults to test',()=>{
 const ids=new Set(),hashes=new Set(),datasets=new Set();let total=0;
 for(let i=1;i<=9;i++){
  const route=annotationBatch(`?batch=train5000-${i}`);
  assert.equal(route.count,i===9?220:500);
  assert.equal(route.draft,`/annotation/ai-draft-train5000-v2-batch-${String(i).padStart(2,'0')}.json`);
  assert.equal(route.previous.dataset_id,`skincare-train5000-expansion-batch${i}-20261024`);
  const batch=JSON.parse(fs.readFileSync(new URL(`../public${route.data}`,import.meta.url),'utf8'));
  assert.equal(batch.records.length,route.count);
  const draft=JSON.parse(fs.readFileSync(new URL(`../public${route.draft}`,import.meta.url),'utf8'));
  assert.equal(draft.dataset_id,batch.dataset_id);
  assert.equal(draft.records.length,route.count);
  assert.equal(Object.keys(validateImport(draft,batch)).length,route.count);
  for(const r of draft.records){
   assert.ok(complete(r));assert.equal(r.reviewed,false);assert.equal(r.reviewer,'');
   assert.ok(!Object.values(r.labels).includes('uncertain'));
   assert.equal(r.label_origin,'ai_draft');assert.equal(r.gold,false);assert.equal(r.eligible_for_training,false);
   assert.match(r.notes,/chưa duyệt/);
   if(r.content_qc_suggestion==='quarantine_pending_context_review'){
    assert.deepEqual(new Set(Object.values(r.labels)),new Set(['uncertain']));
    assert.ok(r.notes.includes('[QC nội dung]'));
   }
  }
  const first=batch.records[0].pilot_id;
  const original={[first]:{labels:{skin_reaction:'negative'},notes:'Ghi chú riêng',reviewed:false}};
  const merged=mergeAIDraft(original,draft,batch);
  assert.equal(merged.added,route.count-1);assert.deepEqual(merged.annotations[first],original[first]);
  assert.equal(mergeAIDraft(merged.annotations,draft,batch).added,0);
  assert.ok(!datasets.has(batch.dataset_id));datasets.add(batch.dataset_id);
  for(const r of batch.records){
   assert.ok(!ids.has(r.pilot_id));ids.add(r.pilot_id);
   assert.ok(!hashes.has(r.text_hash));hashes.add(r.text_hash);
   assert.deepEqual(r.labels,{});assert.equal(r.reviewed,false);
   assert.equal(r.gold,false);assert.ok(!('sampling_rating' in r));
  }
  assert.throws(()=>validateImport({schema_version:1,dataset_id:'pilot',records:[]},batch));
  total+=batch.records.length;
 }
 assert.equal(total,4220);
 assert.throws(()=>annotationBatch('?batch=train5000-10'));
 assert.throws(()=>annotationBatch('?batch=train5000-0'));
});

test('train revision preserves edits and retains retired reviews in its accessible v1 archive',()=>{
 const current=annotationBatch('?batch=train5000-1');
 const archived=annotationBatch('?batch=train5000-v1-1');
 assert.equal(archived.data,current.previous.data);assert.ok(archived.archived);
 const load=url=>JSON.parse(fs.readFileSync(new URL(`../public${url}`,import.meta.url),'utf8'));
 const old=load(archived.data),draft=load(archived.draft),next=load(current.data);
 const human=structuredClone(draft);
 const retained=human.records.find(r=>r.pilot_id==='SKIN-T5K-0002');
 const retired=human.records.find(r=>r.pilot_id==='SKIN-T5K-0001');
 retained.notes='Người dùng sửa nhãn';retained.reviewed=true;retained.reviewer='User';
 retired.notes='Người dùng ghi chú câu cũ';
 const result=migrateRevision(human,old,draft,next);
 assert.equal(result.preserved,1);assert.equal(result.retired,1);
 assert.equal(result.annotations[retained.pilot_id].notes,'Người dùng sửa nhãn');
 assert.equal(retired.notes,'Người dùng ghi chú câu cũ');
 assert.ok(next.records.some(r=>r.replacement_for===retired.pilot_id));
});

test('validation routing is distinct and test is not exposed',()=>{
 assert.equal(annotationBatch('?batch=validation').count,750);
 assert.equal(annotationBatch('?batch=validation').data,'/annotation/validation750-v2.json');
 assert.equal(annotationBatch('?batch=2').count,500);
 assert.equal(annotationBatch('').count,300);
 assert.throws(()=>annotationBatch('?batch=test'));
 assert.ok(!fs.existsSync(new URL('../public/annotation/test750.json',import.meta.url)));
});

test('revision migration preserves human changes, retains removed work in old payload, and refreshes untouched AI',()=>{
 const source={dataset_id:'old',records:['one','two','gone','notes'].map(id=>({pilot_id:id,text_hash:id}))};
 const draft={schema_version:1,dataset_id:'old',records:source.records.map(r=>({...r,...fillEmpty(blank()),label_origin:'ai_draft',notes:'AI note'}))};
 const previous=structuredClone(draft);
 previous.records[0]={...previous.records[0],reviewed:true,reviewer:'Human'};
 previous.records[2].labels.price='negative';
 previous.records[3].notes='Human clarification';
 const target={dataset_id:'new',records:source.records.filter(r=>r.pilot_id!=='gone')};
 const before=JSON.stringify(previous);
 const migrated=migrateRevision(previous,source,draft,target);
 assert.equal(migrated.preserved,2);assert.equal(migrated.retired,1);
 assert.equal(migrated.annotations.one.reviewed,true);
 assert.equal(migrated.annotations.notes.notes,'Human clarification');
 assert.equal(migrated.annotations.two,undefined);
 assert.equal(migrated.annotations.gone,undefined);
 assert.equal(JSON.stringify(previous),before);
});

test('validation v2 has 750 complete suggestions, 81 replacements and no uncertain AI labels',()=>{
 const ds=JSON.parse(fs.readFileSync(new URL('../public/annotation/validation750-v2.json',import.meta.url),'utf8'));
 const draft=JSON.parse(fs.readFileSync(new URL('../public/annotation/ai-draft-validation750-v2.json',import.meta.url),'utf8'));
 const old=JSON.parse(fs.readFileSync(new URL('../public/annotation/validation750.json',import.meta.url),'utf8'));
 const oldDraft=JSON.parse(fs.readFileSync(new URL('../public/annotation/ai-draft-validation750.json',import.meta.url),'utf8'));
 assert.notEqual(ds.dataset_id,old.dataset_id);
 assert.equal(ds.records.length,750);assert.equal(new Set(ds.records.map(r=>r.text_hash)).size,750);
 assert.equal(ds.records.filter(r=>r.replacement_for).length,81);
 for(const group of ['moisturizer','serum','sunscreen'])assert.equal(ds.records.filter(r=>r.group===group).length,250);
 const validated=validateImport(draft,ds);
 for(const row of Object.values(validated)){assert.ok(complete(row));assert.ok(!Object.values(row.labels).includes('uncertain'));assert.equal(row.reviewed,false);}
 const previous=exportData(old,validateImport(oldDraft,old));
 const migrated=migrateRevision(previous,old,oldDraft,ds);
 assert.equal(migrated.preserved,0);
 const merged=mergeAIDraft(migrated.annotations,draft,ds);
 assert.equal(merged.added,750);
 assert.equal(Object.values(merged.annotations).filter(r=>Object.values(r.labels).includes('uncertain')).length,0);
});

test('validation suggestions preserve identity, blank source labels and human work',()=>{
 const ds=JSON.parse(fs.readFileSync(new URL('../public/annotation/validation750.json',import.meta.url),'utf8'));
 const draft=JSON.parse(fs.readFileSync(new URL('../public/annotation/ai-draft-validation750.json',import.meta.url),'utf8'));
 assert.equal(ds.records.length,750);
 const validated=validateImport(draft,ds);assert.equal(Object.keys(validated).length,750);
 for(const row of ds.records){assert.deepEqual(row.labels,{});assert.equal(row.reviewed,false);}
 for(const row of Object.values(validated)){assert.ok(complete(row));assert.equal(row.reviewed,false);assert.equal(row.reviewer,'');assert.equal(row.label_origin,'ai_draft');}
 const qc=draft.records.filter(r=>r.notes.includes('[QC nội dung]'));
 assert.equal(qc.length,46);
 for(const row of qc)assert.ok(Object.values(row.labels).every(v=>v==='uncertain'));
 const id=ds.records[0].pilot_id,human={[id]:choose(blank(),'packing','positive')};
 const result=mergeAIDraft(human,draft,ds);assert.equal(result.added,749);assert.deepEqual(result.annotations[id],human[id]);
 assert.equal(mergeAIDraft(result.annotations,draft,ds).added,0);
 const batch2=JSON.parse(fs.readFileSync(new URL('../public/annotation/batch2-500.json',import.meta.url),'utf8'));
 assert.throws(()=>validateImport(draft,batch2));
});
test('fill missing preserves actual sentiment and makes eight explicit labels',()=>{const before=choose(blank(),'skincare_texture','negative');const after=fillEmpty(before);assert.equal(after.labels.skincare_texture,'negative');assert.equal(complete(after),true);assert.equal(Object.keys(before.labels).length,1);assert.equal(after.reviewed,false);});
test('unknown/unlabeled is not treated as not mentioned',()=>{assert.equal(complete(blank()),false);assert.deepEqual(blank().labels,{});assert.throws(()=>choose(blank(),'general_product','positive'));});
test('restore rejects foreign datasets, changed text hashes, duplicate IDs, and illegal classes',()=>{const good={schema_version:1,dataset_id:'pilot',records:[{pilot_id:'p1',text_hash:'hash',labels:{smell:'neutral'}}]};assert.equal(validateImport(good,dataset).p1.labels.smell,'neutral');assert.throws(()=>validateImport({...good,dataset_id:'other'},dataset));assert.throws(()=>validateImport({...good,records:[...good.records,...good.records]},dataset));assert.throws(()=>validateImport({...good,records:[{...good.records[0],text_hash:'wrong'}]},dataset));assert.throws(()=>validateImport({...good,records:[{...good.records[0],labels:{smell:'0'}}]},dataset));});
test('CSV is BOM UTF8 and neutralizes review formulas; untouched labels remain blank',()=>{const csv=exportCSV(dataset,{});assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes("'=SUM(1,2)"));assert.ok(csv.includes('"draft"'));assert.equal(ASPECTS.length,8);});
test('AI merge preserves confirmed human labels, partial work, notes, and evidence; never confirms drafts',()=>{
 const ds={dataset_id:'pilot',records:Array.from({length:6},(_,i)=>({pilot_id:'p'+i,text_hash:'h'+i}))};
 const human={p0:{...fillEmpty(blank()),reviewed:true,reviewer:'Nghĩa'},p1:choose(blank(),'smell','positive'),p2:{...blank(),notes:'Human note'},p3:{...blank(),evidence:'Human evidence'},p4:blank()};
 const payload={schema_version:1,dataset_id:'pilot',records:ds.records.map(r=>({...r,...fillEmpty(blank()),label_origin:'ai_draft',draft_id:'draft1',reviewed:true,reviewer:'AI'}))};
 const merged=mergeAIDraft(human,payload,ds);
 assert.equal(merged.added,2);
 for(const id of ['p0','p1','p2','p3'])assert.deepEqual(merged.annotations[id],human[id]);
 assert.equal(merged.annotations.p4.reviewed,false);assert.equal(merged.annotations.p4.reviewer,'');
 assert.equal(mergeAIDraft(merged.annotations,payload,ds).added,0);
});
test('AI origin survives autosave and export and is only marked reviewed after explicit confirmation',()=>{
 const record={...dataset.records[0],...fillEmpty(blank()),label_origin:'ai_draft',draft_id:'draft1'};
 const restored=validateImport({schema_version:1,dataset_id:'pilot',records:[record]},dataset);
 let result=exportData(dataset,restored).records[0];
 assert.equal(result.status,'ai_draft_pending_human_review');assert.equal(result.label_origin,'ai_draft');
 const confirmed={p1:{...restored.p1,reviewed:true,reviewer:'Nghĩa'}};
 result=exportData(dataset,confirmed).records[0];assert.equal(result.label_origin,'ai_assisted_human_reviewed');assert.equal(result.status,'human_labeled_not_adjudicated');
 assert.equal(choose(confirmed.p1,'smell','negative').reviewed,false);
 assert.ok(exportCSV(dataset,restored).includes('"ai_draft_pending_human_review"'));
});
test('published AI draft covers exactly reviews 41–300 with eight legal labels and no human confirmations',()=>{
 const ds=JSON.parse(fs.readFileSync(new URL('../public/annotation/pilot300.json',import.meta.url),'utf8'));
 const payload=JSON.parse(fs.readFileSync(new URL('../public/annotation/ai-draft-remaining260.json',import.meta.url),'utf8'));
 const validated=validateImport(payload,ds);
 assert.equal(Object.keys(validated).length,260);
 assert.deepEqual(payload.records.map(r=>r.pilot_id),ds.records.slice(40).map(r=>r.pilot_id));
 for(const r of Object.values(validated)){assert.ok(complete(r));assert.equal(r.reviewed,false);assert.equal(r.reviewer,'');assert.equal(r.label_origin,'ai_draft');assert.ok(r.notes);assert.ok(r.evidence);}
 const human=Object.fromEntries(ds.records.slice(0,40).map(r=>[r.pilot_id,{...fillEmpty(blank()),reviewed:true,reviewer:'Nghĩa'}]));
 const result=mergeAIDraft(human,payload,ds);assert.equal(result.added,260);
 assert.deepEqual(Object.fromEntries(Object.entries(result.annotations).filter(([id])=>id<='SKIN-P0040')),human);
 assert.equal(Object.values(result.annotations).filter(r=>r.reviewed).length,40);
});
test('batch2 has 500 unknown records, keeps its own dataset identity, and rejects pilot imports',()=>{
 const batch=JSON.parse(fs.readFileSync(new URL('../public/annotation/batch2-500.json',import.meta.url),'utf8'));
 const pilot=JSON.parse(fs.readFileSync(new URL('../public/annotation/pilot300.json',import.meta.url),'utf8'));
 assert.equal(batch.records.length,500);assert.notEqual(batch.dataset_id,pilot.dataset_id);
 for(const r of batch.records){assert.deepEqual(r.labels,{});assert.equal(r.reviewed,false);assert.ok(!('sampling_rating' in r));assert.ok(!('selection_hints' in r));}
 const exported=exportData(batch,{});assert.equal(Object.keys(validateImport(exported,batch)).length,500);
 assert.throws(()=>validateImport(exported,pilot));assert.throws(()=>validateImport(exportData(pilot,{}),batch));
});
test('batch2 AI suggestions do not label promotional garbage as not-mentioned or confirm human work',()=>{
 const batch=JSON.parse(fs.readFileSync(new URL('../public/annotation/batch2-500.json',import.meta.url),'utf8'));
 const draft=JSON.parse(fs.readFileSync(new URL('../public/annotation/ai-draft-batch2-500.json',import.meta.url),'utf8'));
 const validated=validateImport(draft,batch);assert.equal(Object.keys(validated).length,500);
 for(const r of Object.values(validated)){assert.ok(complete(r));assert.equal(r.reviewed,false);assert.equal(r.reviewer,'');assert.ok(r.notes.includes('AI nháp'));}
 const quarantined=draft.records.filter(r=>r.content_qc_suggestion==='quarantine_pending_human_decision');
 assert.equal(quarantined.length,8);
 for(const r of quarantined)assert.ok(Object.values(r.labels).every(v=>v==='uncertain'));
 const first=batch.records[0].pilot_id;
 const edited={[first]:{...blank(),labels:{packing:'negative'},notes:'Đang gán dở'}};
 const merged=mergeAIDraft(edited,draft,batch);assert.equal(merged.added,499);assert.deepEqual(merged.annotations[first],edited[first]);
 assert.equal(mergeAIDraft(merged.annotations,draft,batch).added,0);
 assert.throws(()=>mergeAIDraft({},draft,JSON.parse(fs.readFileSync(new URL('../public/annotation/pilot300.json',import.meta.url),'utf8'))));
});
