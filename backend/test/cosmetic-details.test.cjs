require('reflect-metadata');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createConnection,Types}=require('mongoose');
const {registerModels}=require('../dist/database/models');
const {parseCosmeticDetails}=require('../dist/catalog/cosmetic-details');
const {CatalogToolsService,parseSearch}=require('../dist/catalog/catalog-tools.service');
const {compactCatalog}=require('../dist/chat/chat.controller');
const {executeCatalogTool}=require('../dist/catalog/catalog-tools.contract');
const id='000000000000000000000006',shopId='000000000000000000000009';
const details={productType:'moisturizer',skinTypes:['dry'],concerns:['dryness'],ingredientList:'',keyIngredients:[],warnings:[],sourceType:'demo',sourceLabel:'Fixture'};

test('cosmetic metadata validates known fields, bounded text and structured labels',()=>{
 assert.deepEqual(parseCosmeticDetails(details),details);
 for(const value of [{...details,skinTypes:['sensitive']},{...details,skinTypes:{$ne:''}},
  {...details,sourceType:'clinically_verified'},{...details,ingredientList:'x'.repeat(6001)},
  {...details,keyIngredients:[42]},{...details,sourceUrl:'javascript:alert(1)'},{...details,$where:'bad'}])assert.throws(()=>parseCosmeticDetails(value),{status:400});
});

test('schema retains cosmetic knowledge only on beauty products; old catalog remains valid',async()=>{
 const connection=createConnection(),models=registerModels(connection);
 const product={shopId:new Types.ObjectId(),categoryId:new Types.ObjectId(),industry:'beauty',name:'Demo',optionGroups:[],variants:[{sku:'TEST',options:{},price:100,stock:1}],cosmeticDetails:details};
 const doc=new models.Product(product);await doc.validate();assert.equal(doc.cosmeticDetails.sourceType,'demo');
 await assert.rejects(new models.Product({...product,industry:'fashion'}).validate());
 const {cosmeticDetails,...old}=product;await new models.Product({...old,industry:'fashion'}).validate();
 await connection.close();
});

test('beauty filters imply beauty, reject unknown types and retain shop scope',async()=>{
 assert.equal(parseSearch({skinType:'dry',concern:'dryness'}).industry,'beauty');
 for(const args of [{skinType:{$ne:''}},{skinType:'unknown'},{industry:'fashion',concern:'dryness'}])assert.throws(()=>parseSearch(args),{status:400});
 let pipeline;const service=new CatalogToolsService({aggregate:p=>{pipeline=p;return{option:async()=>[]};}},null);
 await service.search({skinType:'dry',concern:'dryness'},shopId);
 assert.equal(String(pipeline[0].$match.shopId),shopId);
 const beautyFilter=pipeline.find(s=>s.$match?.['cosmeticDetails.skinTypes']);
 assert.equal(beautyFilter.$match['cosmeticDetails.skinTypes'],'dry');
 assert.equal(beautyFilter.$match['cosmeticDetails.concerns'],'dryness');
});

test('product knowledge tools enforce shop/status checks and do not leak private fields',async()=>{
 let query;const product={_id:id,shopId,name:'Demo',industry:'beauty',description:'Demo',cosmeticDetails:{...details,internalNote:'secret'},passwordHash:'secret'};
 const products={findOne:q=>{query=q;return{select:()=>({lean:async()=>product})};}};
 const service=new CatalogToolsService(products,{exists:async()=>true});
 const result=await service.details(id,shopId);assert.equal(query.shopId,shopId);assert.equal(query.status,'active');
 assert.equal(result.cosmeticDetails.ingredientList,'');assert.equal(JSON.stringify(result).includes('secret'),false);
 await assert.rejects(new CatalogToolsService(products,{exists:async()=>false}).details(id),{status:404});
 await assert.rejects(service.details('bad'),{status:400});
 await assert.rejects(executeCatalogTool(service,'get_product_details',{productId:id,shopId}),{status:400});
 assert.equal((await executeCatalogTool(service,'get_product_details',{productId:id})).productId,id);
});

test('chat carries beauty summary and complete knowledge separately, missing INCI stays missing',()=>{
 const search=compactCatalog({items:[{_id:id,name:'Demo',cosmeticDetails:details,variants:[]}],currency:'VND'});
 assert.equal(search.items[0].cosmeticDetails.fullDetailsRequired,true);
 assert.equal(search.items[0].cosmeticDetails.ingredientList,undefined);
 const full=compactCatalog({productId:id,name:'Demo',cosmeticDetails:{...details,internalNote:'secret'},description:'Demo'});
 assert.equal(full.cosmeticDetails.ingredientList,'');assert.deepEqual(full.cosmeticDetails.warnings,[]);
 assert.equal(JSON.stringify(full).includes('secret'),false);
 assert.equal(compactCatalog({productId:id,name:'Old',description:''}).cosmeticDetails,null);
});
