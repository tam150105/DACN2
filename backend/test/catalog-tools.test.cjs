require('reflect-metadata');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {CatalogToolsService,parseSearch} = require('../dist/catalog/catalog-tools.service');
const {catalogTools,executeCatalogTool} = require('../dist/catalog/catalog-tools.contract');
const id = '000000000000000000000006';
const v1 = '000000000000000000000061', v2 = '000000000000000000000062';
function fixture(status=true) {
 const product = {_id:id,shopId:'shop',name:'Áo',variants:[
  {_id:v1,active:true,price:120000,stock:20,sku:'DEN-M',options:{size:'M'}},
  {_id:v2,active:true,price:125000,stock:0,sku:'TRANG-L',options:{size:'L'}},
  {_id:'hidden',active:false,price:1,stock:100,sku:'HIDDEN'}]};
 const products = {findOne:()=>({select:()=>({lean:async()=>product})})};
 return new CatalogToolsService(products,{exists:async()=>status});
}
test('search validates price, type, limits and refuses Mongo operators',()=>{
 assert.equal(parseSearch({maxPrice:'150000',inStock:'true'}).maxPrice,150000);
 assert.equal(parseSearch({}).limit,8);
 for (const input of [{q:{$ne:''}},{$where:'bad'},{industry:'other'},{limit:'21'},
  {limit:'0'},{minPrice:200,maxPrice:100},{maxPrice:-1},{maxPrice:null},{inStock:'yes'},{q:'a'.repeat(121)}]) assert.throws(()=>parseSearch(input));
});
test('availability asks for variant when ambiguous and filters inactive variants',async()=>{
 const result=await fixture().availability(id);
 assert.equal(result.requiresVariantSelection,true);
 assert.equal(result.variants.length,2);
 assert.equal(result.variants[1].inStock,false);
 const selected=await fixture().availability(id,v1);
 assert.equal(selected.requiresVariantSelection,false);
 assert.equal(selected.variants[0].stock,20);
 assert.equal(selected.variants[0].price,120000);
 assert.equal(selected.currency,'VND');
});
test('availability refuses suspended shop, invalid IDs and missing variant',async()=>{
 await assert.rejects(fixture(false).availability(id),{status:404});
 await assert.rejects(fixture().availability('bad'),{status:400});
 await assert.rejects(fixture().availability(id,'bad'),{status:400});
 await assert.rejects(fixture().availability(id,'000000000000000000000099'),{status:404});
});
test('search escapes regex and applies budget to same active SKU, joins shop before limit',async()=>{
 let pipeline,options;
 const service=new CatalogToolsService({aggregate:p=>{pipeline=p;return{option:async o=>{options=o;return[];}};}},null);
 const result=await service.search({q:'.*',minPrice:100,maxPrice:200,inStock:true,limit:5});
 assert.equal(pipeline[0].$match.name.$regex,'\\.\\*');
 assert.deepEqual(pipeline[0].$match.variants.$elemMatch,{active:true,price:{$gte:100,$lte:200},stock:{$gt:0}});
 const activeShopIndex=pipeline.findIndex(s=>s.$match?.publicShop);
 const limitIndex=pipeline.findIndex(s=>s.$limit);
 assert.equal(pipeline[activeShopIndex].$match.publicShop.$elemMatch.status,'active');
 assert.ok(activeShopIndex<limitIndex);assert.equal(pipeline[limitIndex].$limit,5);
 assert.equal(options.maxTimeMS,3000);
 assert.deepEqual(result.items,[]);
});
test('OpenAI tool dispatcher enforces allowlist and normalizes nullable arguments',async()=>{
 let received;
 const service={search:async args=>{received=args;return{items:[]};},availability:async(...args)=>args};
 await executeCatalogTool(service,'search_catalog',{q:null,industry:'fashion',minPrice:null,maxPrice:150000,inStock:true,limit:null});
 assert.equal(received.q,undefined);
 assert.equal(received.maxPrice,150000);
 assert.deepEqual(await executeCatalogTool(service,'get_product_availability',{productId:id,variantId:null}),[id,undefined]);
 await assert.rejects(executeCatalogTool(service,'run_mongo_query',{}),{status:400});
 await assert.rejects(executeCatalogTool(service,'get_product_availability',{productId:id,shopId:'other'}),{status:400});
 await assert.rejects(executeCatalogTool(service,'search_catalog',[]),{status:400});
 for(const tool of catalogTools){
  assert.equal(tool.strict,true);
  assert.equal(tool.parameters.additionalProperties,false);
  assert.deepEqual([...tool.parameters.required].sort(),Object.keys(tool.parameters.properties).sort());
 }
});
