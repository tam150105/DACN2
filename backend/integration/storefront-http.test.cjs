require('reflect-metadata');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');const {NestFactory}=require('@nestjs/core');
const {getConnectionToken}=require('@nestjs/mongoose');const {Types}=require('mongoose');
const {storefrontDefaults}=require('../dist/catalog/storefront.schema');
test('storefront draft/publish is isolated by owner and public shop pages cannot cross shop boundaries',async t=>{
 const db='dacn2_storefront_test_'+randomBytes(8).toString('hex');
 process.env.MONGODB_URI='mongodb://127.0.0.1:27017/'+db;process.env.NODE_ENV='test';process.env.ABSA_AUTO_ANALYZE='false';
 const {AppModule}=require('../dist/app.module');const app=await NestFactory.create(AppModule,{logger:false});
 const conn=app.get(getConnectionToken());
 try{
  app.setGlobalPrefix('api');await app.listen(0,'127.0.0.1');const base=(await app.getUrl())+'/api';
  async function call(path,body,cookie,status=200){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return{data,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
  const password=randomBytes(20).toString('hex');
  for(const name of ['a','b'])await call('/auth/register',{email:name+'@example.invalid',displayName:name,password},undefined,201);
  const a=(await call('/auth/login',{email:'a@example.invalid',password})).cookie,b=(await call('/auth/login',{email:'b@example.invalid',password})).cookie;
  const sa=(await call('/seller/shop',{name:'Shop A',slug:'shop-a'},a,201)).data,sb=(await call('/seller/shop',{name:'Shop B',slug:'shop-b'},b,201)).data;
  const products=conn.model('Product');const make=shop=>({shopId:shop.id,categoryId:new Types.ObjectId(),industry:'fashion',name:'Áo '+shop.name,status:'active',optionGroups:[],variants:[{sku:shop.id,options:{},price:100,stock:2}]});
  const pa=await products.create(make(sa)),pb=await products.create(make(sb));
  const draft={...storefrontDefaults,headline:'Bản nháp riêng tư',introduction:'Câu chuyện của Shop A',featuredProductIds:[String(pa._id)]};
  await t.test('authentication and spoofed ownership are rejected',async()=>{
   await call('/seller/storefront',undefined,undefined,401);
   await call('/seller/storefront',{action:'draft',version:0,storefront:draft,shopId:sb.id},a,400);
   await call('/seller/storefront',{action:'publish',version:0,storefront:{...draft,featuredProductIds:[String(pb._id)]}},a,400);
   assert.equal((await call('/seller/storefront',undefined,b)).data.draft.headline,storefrontDefaults.headline);
  });
  await t.test('draft is private, publication is explicit and stale updates fail',async()=>{
   await call('/seller/storefront',{action:'draft',version:0,storefront:draft},a,201);
   const before=(await call('/catalog/shops/shop-a')).data;assert.equal(before.storefront.headline,storefrontDefaults.headline);assert.equal(before.storefrontDraft,undefined);assert.equal(before.ownerId,undefined);
   assert.equal((await call('/seller/storefront',undefined,a)).data.draft.headline,draft.headline);
   await call('/seller/storefront',{action:'publish',version:0,storefront:draft},a,409);
   await call('/seller/storefront',{action:'publish',version:1,storefront:{...draft,headline:'Đã xuất bản'}},a,201);
   const after=(await call('/catalog/shops/shop-a')).data;assert.equal(after.storefront.headline,'Đã xuất bản');assert.equal(after.featuredProducts[0]._id,String(pa._id));
   assert.equal((await call('/catalog/shops/shop-b')).data.storefront.headline,storefrontDefaults.headline);
  });
  await t.test('public products remain scoped, invalid CSS/URLs fail, suspended shops disappear',async()=>{
   const page=(await call('/catalog/shops/shop-a/products?limit=50')).data;assert.equal(page.total,1);assert.equal(page.items[0]._id,String(pa._id));
   for(const config of [{...draft,accent:'red;display:none'},{...draft,bannerUrl:'javascript:alert(1)'},{...draft,sections:['featured','featured']},{...draft,featuredProductIds:[String(pa._id),String(pa._id)]}])await call('/seller/storefront',{action:'publish',version:2,storefront:config},a,400);
   await call('/catalog/shops/shop-a/products?shopId='+sb.id,undefined,undefined,400);
   await conn.model('Shop').updateOne({_id:sa.id},{$set:{status:'suspended'}});
   await call('/catalog/shops/shop-a',undefined,undefined,404);await call('/catalog/shops/shop-a/products',undefined,undefined,404);
   await call('/catalog/products/'+String(pa._id),undefined,undefined,404);
   assert.equal((await call('/catalog/products')).data.items.some(p=>p._id===String(pa._id)),false);
   assert.equal((await call('/catalog/shops')).data.items.some(s=>s.id===sa.id),false);
  });
 }finally{await app.close();if(conn.name===db&&db.startsWith('dacn2_storefront_test_')){await conn.openUri('mongodb://127.0.0.1:27017/'+db);await conn.dropDatabase();await conn.close();}}
});
