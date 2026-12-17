const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Types}=require('mongoose');
const {addAspects,ProductAiService}=require('../dist/analytics/product-ai.service');

test('Tổng hợp bỏ not_mentioned, đếm từng cảm xúc thay vì dùng số sao',()=>{
 const rows=new Map();
 addAspects(rows,[{aspect:'fabric',sentiment:'positive'},{aspect:'price',sentiment:'not_mentioned'}]);
 addAspects(rows,[{aspect:'fabric',sentiment:'negative'},{aspect:'fabric',sentiment:'neutral'}]);
 assert.deepEqual([...rows.values()],[{aspect:'fabric',positive:1,negative:1,neutral:1,mentioned:3}]);
});
test('Summary tính độ phủ/demo/lỗi trên mọi review và chỉ chọn cache cùng model/revision',async()=>{
 let pipeline;
 const reviews={aggregate(p){pipeline=p;return {cursor:async function*(){
  yield {provenance:'seed',analysis:[{status:'completed',completedAt:new Date('2026-10-12'),aspects:[{aspect:'price',sentiment:'positive'}]}]};
  yield {provenance:'user',analysis:[]};
  yield {provenance:'user',analysis:[{status:'failed'}]};
 }}}};
 const service=new ProductAiService(reviews,{});
 service.health=async()=>({ready:true,model:{id:'real-checkpoint',name:'BamiBERT'}});
 const result=await service.summary(new Types.ObjectId());
 assert.equal(result.total,3);assert.equal(result.analyzed,1);assert.equal(result.demoCount,1);
 assert.equal(result.pending,1);assert.equal(result.failed,1);
 const match=pipeline[1].$lookup.pipeline[0].$match;
 assert.equal(match.modelVersion,'real-checkpoint');
 assert.deepEqual(match.$expr.$and[1],{$eq:['$reviewRevision','$$revision']});
});
test('Model offline vẫn dùng cache nhưng công bố trạng thái offline',async()=>{
 const service=new ProductAiService({aggregate(){return {cursor:async function*(){}}}},
  {aggregate:async()=>[{modelVersion:'cached-version'}]});
 service.health=async()=>({ready:false});
 const result=await service.summary(new Types.ObjectId());
 assert.equal(result.connection.ready,false);assert.equal(result.modelVersion,'cached-version');
 assert.equal(result.analyzed,0);assert.deepEqual(result.aspects,[]);
});
