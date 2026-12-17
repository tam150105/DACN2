import { createHash } from 'node:crypto';
import { createConnection, Types } from 'mongoose';
import { mongoUri, registerModels } from '../database/models';
import { cosmeticReferences } from './cosmetic-reference-data';
const id=(key:string)=>new Types.ObjectId(createHash('sha256').update('dacn2-cosmetic-reference-v1:'+key).digest('hex').slice(0,24));
async function main(){
 const connection=await createConnection(mongoUri(),{serverSelectionTimeoutMS:5000,autoIndex:false}).asPromise();
 try{
  if(connection.name!=='dacn2_demo')throw new Error('Chỉ được thêm vào dacn2_demo.');
  const m=registerModels(connection);
  const shops=await m.Shop.find({slug:{$in:['demo-nang-lip-studio','demo-petal-beauty']},status:'active'}).sort({slug:1}).lean();
  if(shops.length!==2||shops.some(s=>!s.name.startsWith('[DEMO]')))throw new Error('Cần hai shop marketplace demo đang active.');
  const categories=new Map<string,any>();
  const plan:{model:any;data:any}[]=[];
  for(const type of new Set(cosmeticReferences.map(x=>x.details.productType))){
   const slug='reference-'+type;
   const category=await m.Category.findOne({slug}).lean();
   if(category&&(!category.active||category.industry!=='beauty'))throw new Error('Danh mục không tương thích.');
   categories.set(type,category?._id??id(slug));
   if(!category)plan.push({model:m.Category,data:{_id:id(slug),slug,name:({cleanser:'Rửa mặt',toner:'Nước dưỡng và toner',serum:'Serum',moisturizer:'Dưỡng ẩm',sunscreen:'Chống nắng',other:'Tẩy trang'} as any)[type],industry:'beauty',active:true}});
  }
  cosmeticReferences.forEach((item,index)=>{
   const profileId=id('profile:'+item.key);
   plan.push({model:m.CatalogProfile,data:{_id:profileId,key:item.key,name:item.name,brand:item.brand,cosmeticDetails:item.details}});
   // Four shared products appear in both demo shops to exercise independent offers.
   const sellers=index<4?shops:[shops[index%2]];
   sellers.forEach((shop,shopIndex)=>plan.push({model:m.Product,data:{
    _id:id('offer:'+shop.slug+':'+item.key),shopId:shop._id,categoryId:categories.get(item.details.productType),
    catalogProfileId:profileId,offerMode:'demo',industry:'beauty',status:'active',name:'[DEMO] '+item.name,
    description:'Tên sản phẩm thật và thông tin tham khảo có nguồn. Gian hàng, SKU, giá và tồn kho là giả lập phục vụ đồ án; không đại diện hãng hoặc đại lý thật.',
    attributes:{brand:item.brand},images:[],optionGroups:[{key:'volume',name:'Quy cách',values:[item.size]}],
    variants:[{_id:id('sku:'+shop.slug+':'+item.key),sku:'REF-DEMO-'+item.key.toUpperCase()+'-'+shopIndex,
      options:{volume:item.size},price:item.price+shopIndex*10000,stock:10+index,active:true}],
   }}));
  });
  // Validate every document and detect ID collisions before any insert.
  for(const {model,data} of plan){
   await new model(data).validate();
   const existing=await model.findById(data._id).lean();
   if(existing&&['key','name','shopId','catalogProfileId'].some(k=>data[k]!==undefined&&String(data[k])!==String(existing[k])))throw new Error('ID trùng dữ liệu khác.');
  }
  await m.CatalogProfile.createIndexes();
  const session=await connection.startSession();let inserted=0;
  try{await session.withTransaction(async()=>{
   inserted=0;
   for(const {model,data} of plan){const raw=new model(data).toObject(),now=new Date();
    const result=await model.collection.updateOne({_id:data._id},{$setOnInsert:{...raw,createdAt:now,updatedAt:now,__v:0}},{upsert:true,session});inserted+=result.upsertedCount;
   }
  });}finally{await session.endSession();}
  console.log(JSON.stringify({database:connection.name,referenceProfiles:cosmeticReferences.length,demoOffers:24,inserted}));
 }finally{await connection.close();}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Không thêm được dữ liệu tham khảo.');process.exitCode=1;});
