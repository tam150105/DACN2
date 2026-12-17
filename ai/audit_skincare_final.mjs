import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {ASPECTS,OPTIONS,complete,validateImport} from '../frontend/src/annotation/model.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const input=process.argv[2]??'C:/Users/adm/Downloads/final.json';
const bytes=fs.readFileSync(input);
const final=JSON.parse(bytes.toString('utf8'));
const dataset=JSON.parse(fs.readFileSync(path.join(root,'frontend/public/annotation/pilot300.json'),'utf8'));
const ai=JSON.parse(fs.readFileSync(path.join(root,'frontend/public/annotation/ai-draft-remaining260.json'),'utf8'));
validateImport(final,dataset);
const original=new Map(dataset.records.map(r=>[r.pilot_id,r]));
const drafts=new Map(ai.records.map(r=>[r.pilot_id,r]));
const count=values=>values.reduce((acc,value)=>(acc[value]=(acc[value]??0)+1,acc),{});
const issues=[];
for(const r of final.records){
 const ref=original.get(r.pilot_id);
 if(r.content!==ref.content||r.product_name!==ref.product_name||r.group!==ref.group)issues.push({id:r.pilot_id,issue:'Original text/metadata changed'});
 if(!complete(r)||Object.keys(r.labels??{}).length!==ASPECTS.length)issues.push({id:r.pilot_id,issue:'Incomplete/extra labels'});
 if(r.reviewed&&!r.reviewer?.trim())issues.push({id:r.pilot_id,issue:'Confirmed without reviewer'});
 const uncertain=Object.values(r.labels??{}).includes('uncertain');
 if(r.reviewed&&uncertain&&r.status!=='needs_adjudication')issues.push({id:r.pilot_id,issue:'Uncertain but status not needs_adjudication'});
 if(r.reviewed===false&&r.status==='human_labeled_not_adjudicated')issues.push({id:r.pilot_id,issue:'Status inconsistent with reviewed'});
}
const changed=final.records.filter(r=>drafts.has(r.pilot_id)&&ASPECTS.some(([a])=>r.labels[a]!==drafts.get(r.pilot_id).labels[a]));
const changedCells=changed.flatMap(r=>ASPECTS.filter(([a])=>r.labels[a]!==drafts.get(r.pilot_id).labels[a]).map(([a])=>({id:r.pilot_id,aspect:a,before:drafts.get(r.pilot_id).labels[a],after:r.labels[a]})));
const report={input,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),dataset_id:final.dataset_id,records:final.records.length,expected_records:dataset.records.length,
 complete_rows:final.records.filter(complete).length,label_cells:final.records.reduce((n,r)=>n+Object.keys(r.labels??{}).length,0),structural_issues:issues,
 reviewed:count(final.records.map(r=>String(r.reviewed))),statuses:count(final.records.map(r=>r.status)),origins:count(final.records.map(r=>r.label_origin)),
 uncertain_rows:final.records.filter(r=>Object.values(r.labels??{}).includes('uncertain')).length,
 changed_ai_rows:changed.length,changed_ai_cells:changedCells.length,changed_but_not_confirmed:changed.filter(r=>!r.reviewed).map(r=>r.pilot_id),
 labels:Object.fromEntries(ASPECTS.map(([a])=>[a,count(final.records.map(r=>r.labels[a]))])),changed_cells:changedCells};
const out=process.argv[3]?path.resolve(process.argv[3]):path.join(root,'outputs/skincare-final-audit-20261022');fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'structure-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,changed_cells:undefined,labels:undefined},null,2));
