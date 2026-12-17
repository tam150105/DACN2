require('reflect-metadata');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {ReviewController,reviewQuery} = require('../dist/review/review.controller');

test('Review query từ chối rating sai, page vượt phạm vi và ID không hợp lệ',()=>{
 assert.equal(reviewQuery().page,1);
 assert.equal(reviewQuery('2','4','000000000000000000000006').rating,4);
 for(const params of [['0'],['1001'],['x'],['1','0'],['1','5.0'],['1','6'],['1',undefined,'bad']]){
  assert.throws(()=>reviewQuery(...params));
 }
});
test('Dashboard demo tắt mặc định và không mở trên database khác',async()=>{
 const previous=process.env.ENABLE_DEMO_DASHBOARD;
 try{
  delete process.env.ENABLE_DEMO_DASHBOARD;
  const demo=new ReviewController(null,null,null,null,{name:'dacn2_demo'});
  await assert.rejects(demo.demoSellerReviews(),{status:404});
  process.env.ENABLE_DEMO_DASHBOARD='true';
  const production=new ReviewController(null,null,null,null,{name:'dacn2_production'});
  await assert.rejects(production.demoSellerReviews(),{status:404});
 }finally{
  if(previous===undefined)delete process.env.ENABLE_DEMO_DASHBOARD;else process.env.ENABLE_DEMO_DASHBOARD=previous;
 }
});
