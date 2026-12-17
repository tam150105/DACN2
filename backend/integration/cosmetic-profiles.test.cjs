// Only creates and removes its own randomly named test DB.
require('reflect-metadata');
const {test}=require('node:test');const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');const {createConnection,Types}=require('mongoose');
const {registerModels}=require('../dist/database/models');
const {CatalogToolsService}=require('../dist/catalog/catalog-tools.service');
const {CatalogController}=require('../dist/catalog/catalog.controller');
test('shared cosmetic profile resolves consistently across catalog/tools while prices and shop scope remain separate',async()=>{
 const db='dacn2_cosmetic_test_'+randomBytes(8).toString('hex');
 const conn=await createConnection('mongodb://127.0.0.1:27017/'+db,{autoIndex:false}).asPromise();
 try{
  const m=registerModels(conn),owner=new Types.ObjectId();
  const a=await m.Shop.create({ownerId:owner,name:'Test A',slug:'a'}),b=await m.Shop.create({ownerId:owner,name:'Test B',slug:'b'});
  const profile=await m.CatalogProfile.create({key:'shared',name:'Shared',brand:'Fixture',cosmeticDetails:{productType:'moisturizer',skinTypes:['dry'],concerns:['dryness'],sourceType:'reference',sourceUrl:'https://example.invalid/product',sourceCheckedAt:'2026-10-20',ingredientStatus:'partial',ingredientList:'Water, …'}});
  const make=shop=>({shopId:shop._id,categoryId:new Types.ObjectId(),catalogProfileId:profile._id,industry:'beauty',name:'Shared',offerMode:'demo',status:'active',optionGroups:[],variants:[{sku:String(shop._id),options:{},price:shop===a?100:200,stock:3}]});
  const p=await m.Product.create(make(a));await m.Product.create(make(b));
  const service=new CatalogToolsService(m.Product,m.Shop),controller=new CatalogController(m.Product,m.Category);
  const all=await service.search({skinType:'dry',concern:'dryness'});assert.equal(all.items.length,2);assert.deepEqual(all.items.map(p=>p.variants[0].price).sort(),[100,200]);
  assert.equal((await service.search({skinType:'dry'},String(a._id))).items.length,1);
  await assert.rejects(service.details(String(p._id),String(b._id)),{status:404});
  assert.equal((await controller.detail(String(p._id))).cosmeticDetails.ingredientStatus,'partial');
  assert.equal((await controller.list(undefined,'1','20')).items.filter(p=>p.cosmeticDetails.productType==='moisturizer').length,2);
  await m.CatalogProfile.updateOne({_id:profile._id},{$set:{'cosmeticDetails.concerns':['fine_lines']}});
  assert.equal((await service.search({concern:'dryness'})).items.length,0);
  assert.equal((await service.search({concern:'fine_lines'})).items.length,2);
  await m.Shop.updateOne({_id:a._id},{$set:{status:'suspended'}});
  assert.equal((await service.search({concern:'fine_lines'})).items.length,1);
  await assert.rejects(service.details(String(p._id)),{status:404});
 }finally{if(conn.name===db&&db.startsWith('dacn2_cosmetic_test_'))await conn.dropDatabase();await conn.close();}
});
