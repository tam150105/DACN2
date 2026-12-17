// Creates and removes a dedicated test database. Never touches dacn2_demo.
require('reflect-metadata');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {NestFactory}=require('@nestjs/core');
const {getConnectionToken}=require('@nestjs/mongoose');
const {Types}=require('mongoose');

test('Auth and ownership with real MongoDB in an isolated database',async t=>{
 const dbName=`dacn2_auth_test_${randomBytes(8).toString('hex')}`;
 process.env.MONGODB_URI=`mongodb://127.0.0.1:27017/${dbName}`;
 process.env.ABSA_AUTO_ANALYZE='false';process.env.ENABLE_DEMO_DASHBOARD='false';
 process.env.NODE_ENV='test';delete process.env.AUTH_ALLOWED_ORIGINS;
 const {AppModule}=require('../dist/app.module');
 const app=await NestFactory.create(AppModule,{logger:false});
 const connection=app.get(getConnectionToken());
 try{
  for(const name of ['User','Shop','Session'])await connection.model(name).createIndexes();
  app.setGlobalPrefix('api');await app.listen(0,'127.0.0.1');
  const base=`${await app.getUrl()}/api`;
  async function call(path,method='GET',body,cookie,expected=200,headers={}){
   const response=await fetch(base+path,{method,headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{cookie}:{}),...headers},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
   const data=await response.json();assert.equal(response.status,expected,`${path}: ${response.status}`);
   return {data,cookie:response.headers.get('set-cookie')?.split(';')[0],headers:response.headers};
  }
  const password=randomBytes(16).toString('hex');
  const register=async name=>(await call('/auth/register','POST',{email:`${name}@example.invalid`,displayName:name,password},undefined,201)).data;
  const login=async name=>call('/auth/login','POST',{email:`${name}@example.invalid`,password});
  const a=await register('a'),b=await register('b');const loginA=await login('a'),loginB=await login('b');
  await t.test('new users are buyers, cookies are HttpOnly and sessions store only hash',async()=>{
   assert.deepEqual(a.roles,['buyer']);assert.ok(loginA.cookie);assert.match(loginA.headers.get('set-cookie'),/HttpOnly/);
   assert.equal(loginA.headers.get('cache-control'),'no-store');
   const sessions=await connection.model('Session').find({}).lean();assert.equal(sessions.length,2);
   for(const s of sessions){assert.match(s.tokenHash,/^[a-f0-9]{64}$/);assert.equal(s.token,undefined);assert.ok(!loginA.cookie.includes(s.tokenHash));}
   await call('/auth/me','GET',undefined,undefined,401);
   assert.equal((await call('/auth/me','GET',undefined,loginA.cookie)).data.user.id,a.id);
   await call('/seller/reviews','GET',undefined,loginA.cookie,403);
   await call('/auth/register','POST',{email:'admin@example.invalid',displayName:'admin',password,roles:['admin']},undefined,400);
   await call('/auth/login','POST',{email:'a@example.invalid',password:'wrong'},undefined,401);
   await call('/auth/login','POST',{email:'a@example.invalid',password},undefined,403,{origin:'https://evil.example'});
  });
  const shopA=(await call('/seller/shop','POST',{name:'Shop A',slug:`shop-a-${dbName.replace(/_/g,'-')}`},loginA.cookie,201)).data;
  const shopB=(await call('/seller/shop','POST',{name:'Shop B',slug:`shop-b-${dbName.replace(/_/g,'-')}`},loginB.cookie,201)).data;
  await t.test('shop identity is derived from current authenticated owner',async()=>{
   assert.equal((await call('/seller/shop','GET',undefined,loginA.cookie)).data.id,shopA.id);
   assert.equal((await call('/seller/shop','GET',undefined,loginB.cookie)).data.id,shopB.id);
   assert.ok((await call('/auth/me','GET',undefined,loginA.cookie)).data.user.roles.includes('seller'));
   await call('/seller/shop','POST',{name:'Other',slug:'other',ownerId:b.id},loginA.cookie,400);
  });
  const product=await connection.model('Product').create({shopId:shopA.id,categoryId:new Types.ObjectId(),industry:'fashion',name:'Private A',status:'active',variants:[{sku:'A-1',price:100,stock:1}]});
  await t.test('chat uses public MongoDB catalog within shop scope; mocked Gemini makes no paid request',async()=>{
   const gemini=require('../dist/chat/gemini'),original=gemini.runGeminiChat,oldKey=process.env.GEMINI_API_KEY;
   process.env.GEMINI_API_KEY='test-only';
   gemini.runGeminiChat=async(model,messages,initial,execute)=>{
    assert.deepEqual(initial.items,[]);assert.equal(initial.scope,'shop');assert.equal(initial.shopId,shopA.id);
    const found=await execute('search_catalog',{});assert.equal(found.items.length,1);
    await assert.rejects(()=>execute('delete_database',{}),{status:400});
    return{text:'Mock Gemini — Áo giá 100đ.',toolCalls:1};
   };
   try{
    await connection.model('Shop').updateOne({_id:shopA.id},{$set:{chatbotProvider:'google',chatbotModel:'gemini-3.5-flash-lite'}});
    const r=(await call('/chat','POST',{message:'Giá áo?',shopId:shopA.id},undefined,201)).data;
    assert.match(r.text,/Mock Gemini/);assert.equal(r.scope,'shop');assert.equal(r.sources[0].productId,String(product._id));
    await call('/chat','POST',{message:'x',shopId:shopB.id},undefined,503);
    await call('/chat','POST',{message:'x',shopId:{$ne:''}},undefined,400);
    await call('/chat','POST',{message:'x'},undefined,403,{origin:'https://evil.example'});
   }finally{gemini.runGeminiChat=original;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;
    await connection.model('Shop').updateOne({_id:shopA.id},{$set:{chatbotProvider:'openai',chatbotModel:'gpt-5-mini'}});}
  });
  await t.test('chatbot selection persists in MongoDB and remains isolated between shops',async()=>{
   await call('/seller/chatbot-settings','GET',undefined,undefined,401);
   const initial=(await call('/seller/chatbot-settings','GET',undefined,loginA.cookie)).data;
   assert.equal(initial.provider,'openai');assert.equal(initial.model,'gpt-5-mini');assert.equal(initial.chatAvailable,false);
   const saved=await call('/seller/chatbot-settings','POST',{provider:'google',model:'gemini-3.5-flash-lite'},loginA.cookie,201);
   assert.equal(saved.headers.get('cache-control'),'no-store');
   assert.equal((await call('/seller/chatbot-settings','GET',undefined,loginA.cookie)).data.model,'gemini-3.5-flash-lite');
   assert.equal((await connection.model('Shop').findById(shopA.id).lean()).chatbotProvider,'google');
   assert.equal((await call('/seller/chatbot-settings','GET',undefined,loginB.cookie)).data.provider,'openai');
   await call('/seller/chatbot-settings','POST',{provider:'google',model:'gpt-5-mini'},loginA.cookie,400);
   await call('/seller/chatbot-settings','POST',{provider:'openai',model:'gpt-5-mini',shopId:shopA.id},loginB.cookie,400);
   await call('/seller/chatbot-settings','POST',{provider:'openai',model:'gpt-5-mini'},loginA.cookie,403,{origin:'https://evil.example'});
  });
  await connection.model('Review').create({shopId:shopA.id,buyerId:b.id,productId:product._id,variantId:product.variants[0]._id,orderId:new Types.ObjectId(),orderItemId:new Types.ObjectId(),industry:'fashion',rating:3,text:'Only shop A',provenance:'synthetic'});
  await t.test('seller reviews cannot cross shops, even with spoofed query IDs',async()=>{
   const own=(await call('/seller/reviews','GET',undefined,loginA.cookie)).data;assert.equal(own.total,1);assert.equal(own.items[0].text,'Only shop A');
   const other=(await call(`/seller/reviews?shopId=${shopA.id}&userId=${a.id}`,'GET',undefined,loginB.cookie)).data;assert.equal(other.total,0);assert.deepEqual(other.products,[]);
   await call(`/seller/reviews?productId=${product._id}`,'GET',undefined,loginB.cookie,404);
   await connection.model('Shop').updateOne({_id:shopA.id},{$set:{status:'suspended'}});
   await call('/seller/reviews','GET',undefined,loginA.cookie,403);
  });
  await t.test('logout, expiry before TTL cleanup and disabled users revoke access immediately',async()=>{
   await call('/auth/logout','POST',{},loginA.cookie);await call('/auth/me','GET',undefined,loginA.cookie,401);
   await connection.model('Session').updateMany({userId:b.id},{$set:{expiresAt:new Date(0)}});
   await call('/auth/me','GET',undefined,loginB.cookie,401);
   const freshB=await login('b');
   await connection.model('User').updateOne({_id:b.id},{$set:{status:'disabled'}});
   await call('/auth/me','GET',undefined,freshB.cookie,401);
   await call('/auth/login','POST',{email:'b@example.invalid',password},undefined,401);
  });
 }finally{
  try{if(connection.name!==dbName||!/^dacn2_auth_test_[a-f0-9]{16}$/.test(dbName))throw new Error('Unsafe test cleanup target');await connection.dropDatabase();}
  finally{await app.close();}
 }
});
