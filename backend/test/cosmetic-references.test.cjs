require('reflect-metadata');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createConnection,Types}=require('mongoose');
const {registerModels}=require('../dist/database/models');
const {parseCosmeticDetails}=require('../dist/catalog/cosmetic-details');
const {productInput}=require('../dist/catalog/seller-products.controller');
const {cosmeticReferences}=require('../dist/scripts/cosmetic-reference-data');

test('reference corpus has twenty distinct sourced profiles and every profile passes schema validation',async()=>{
 const conn=createConnection(),m=registerModels(conn);
 try{
  assert.equal(cosmeticReferences.length,20);assert.equal(new Set(cosmeticReferences.map(p=>p.key)).size,20);
  for(const p of cosmeticReferences){
   const details=parseCosmeticDetails(p.details);assert.equal(details.sourceType,'reference');
   assert.equal(details.sourceCheckedAt,'2026-10-20');assert.ok(new URL(details.sourceUrl));
   await new m.CatalogProfile({key:p.key,name:p.name,brand:p.brand,cosmeticDetails:details}).validate();
  }
 }finally{await conn.close();}
});
test('full INCI cannot be claimed for empty or abbreviated lists and sellers cannot forge imported provenance',()=>{
 for(const ingredientList of ['', 'Water, …', 'Water, ...'])assert.throws(()=>parseCosmeticDetails({productType:'serum',ingredientStatus:'complete',ingredientList}),{status:400});
 assert.throws(()=>productInput({categoryId:String(new Types.ObjectId()),name:'Forged',industry:'beauty',cosmeticDetails:{productType:'serum',sourceType:'reference'}}),{status:400});
 assert.throws(()=>parseCosmeticDetails({productType:'serum',sourceCheckedAt:'not-a-date'}),{status:400});
});
