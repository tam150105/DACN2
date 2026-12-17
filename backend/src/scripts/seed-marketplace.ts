import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { createConnection, Types } from 'mongoose';
import { mongoUri, registerModels } from '../database/models';

// Fictional shops/catalog. Stable IDs + insert-only writes keep reruns safe.
const id = (key: string) => new Types.ObjectId(createHash('sha256').update(`dacn2-marketplace-demo-v1:${key}`).digest('hex').slice(0,24));
type Item = [name: string, category: string, price: number, material: string];
const shops: {slug:string;name:string;industry:'fashion'|'beauty';style:string;occasion:string;season:string;items:Item[]}[] = [
  {slug:'demo-may-basics',name:'Mây Basics',industry:'fashion',style:'Tối giản, basic, dễ phối',occasion:'Đi học, đi chơi, mặc hằng ngày',season:'Quanh năm',items:[
    ['Áo thun cotton cổ tròn','ao-thun',99000,'Cotton 95%, spandex 5%'],
    ['Áo polo pique basic','ao-thun',189000,'Cotton pique'],
    ['Áo thun tay dài kẻ ngang','ao-thun',159000,'Cotton'],
    ['Áo sơ mi linen thoải mái','ao-so-mi',249000,'Linen pha cotton'],
    ['Quần short kaki túi chéo','quan',179000,'Kaki cotton'],
    ['Quần jogger thun co giãn','quan',229000,'Cotton pha polyester'],
    ['Áo khoác chống nắng nhẹ','ao-khoac',279000,'Polyester'],
    ['Quần jeans ống đứng','quan',349000,'Denim cotton'],
  ]},
  {slug:'demo-an-nhien-office',name:'An Nhiên Office',industry:'fashion',style:'Thanh lịch, công sở',occasion:'Đi làm, gặp khách hàng, dự tiệc nhẹ',season:'Thu đông và quanh năm',items:[
    ['Áo sơ mi cổ đức công sở','ao-so-mi',269000,'Cotton poplin'],
    ['Áo blouse cổ nơ','ao-so-mi',289000,'Polyester crepe'],
    ['Quần tây ống suông','quan',359000,'Polyester pha viscose'],
    ['Chân váy chữ A midi','vay',299000,'Twill pha viscose'],
    ['Đầm sơ mi thắt eo','vay',459000,'Cotton pha polyester'],
    ['Áo blazer hai khuy','ao-khoac',649000,'Twill polyester'],
    ['Áo cardigan dệt kim mỏng','ao-khoac',329000,'Viscose pha nylon'],
    ['Quần culottes lưng cao','quan',319000,'Polyester crepe'],
  ]},
  {slug:'demo-pho-streetwear',name:'Phố Streetwear',industry:'fashion',style:'Streetwear, năng động, oversize',occasion:'Đi học, đi chơi, dạo phố',season:'Thu đông, đông xuân',items:[
    ['Áo thun oversize in hình','ao-thun',179000,'Cotton 100%'],
    ['Áo thun boxy wash','ao-thun',219000,'Cotton washed'],
    ['Áo hoodie nỉ có mũ','ao-khoac',399000,'Nỉ cotton pha polyester'],
    ['Áo sweater nỉ cổ tròn','ao-khoac',329000,'Nỉ cotton'],
    ['Áo bomber phối bo','ao-khoac',549000,'Nylon, lót polyester'],
    ['Quần cargo túi hộp','quan',389000,'Kaki cotton'],
    ['Quần jeans ống rộng','quan',429000,'Denim cotton'],
    ['Áo sơ mi flannel caro','ao-so-mi',299000,'Cotton flannel'],
  ]},
  {slug:'demo-nang-lip-studio',name:'Nắng Lip Studio',industry:'beauty',style:'Tự nhiên, trẻ trung',occasion:'Đi học, đi làm, trang điểm hằng ngày',season:'Quanh năm',items:[
    ['Son kem lì Soft Matte','son-moi',149000,'Kết cấu kem lì'],
    ['Son tint nước Daily Tint','son-moi',129000,'Kết cấu tint nước'],
    ['Son thỏi satin Everyday','son-moi',189000,'Kết cấu satin'],
    ['Son kem nhung Velvet Cloud','son-moi',179000,'Kết cấu kem nhung'],
    ['Son bóng nhẹ Glass Shine','son-moi',139000,'Kết cấu bóng'],
    ['Son tint sữa Milky Tint','son-moi',159000,'Kết cấu tint sữa'],
    ['Son dưỡng có màu Tinted Balm','son-moi',99000,'Kết cấu dưỡng mềm'],
    ['Bộ đôi son Mini Duo','son-moi',229000,'Hai son kem mini cùng tông'],
  ]},
  {slug:'demo-petal-beauty',name:'Petal Beauty',industry:'beauty',style:'Thanh lịch, nổi bật',occasion:'Đi làm, dự tiệc, làm quà',season:'Quanh năm',items:[
    ['Son thỏi lì Petal Matte','son-moi',249000,'Kết cấu thỏi lì'],
    ['Son kem nhung Petal Velvet','son-moi',279000,'Kết cấu kem nhung'],
    ['Son satin mượt Silk Lip','son-moi',299000,'Kết cấu satin'],
    ['Son tint bóng Dewy Tint','son-moi',219000,'Kết cấu tint bóng'],
    ['Son dưỡng màu Rose Balm','son-moi',179000,'Kết cấu dưỡng mềm'],
    ['Son kem lì dạng mousse','son-moi',259000,'Kết cấu mousse'],
    ['Bộ son ba màu Gift Trio','son-moi',599000,'Ba son mini trong hộp quà'],
    ['Son thỏi phiên bản mùa thu','son-moi',329000,'Kết cấu lì mềm'],
  ]},
];
const categoryNames:Record<string,string>={'ao-thun':'Áo thun','ao-so-mi':'Áo sơ mi','quan':'Quần','ao-khoac':'Áo khoác','vay':'Váy và đầm','son-moi':'Son môi'};

async function main(){
 const connection=await createConnection(mongoUri(),{serverSelectionTimeoutMS:5000,autoIndex:false}).asPromise();
 try{
  if(connection.name!=='dacn2_demo')throw new Error('Chỉ được seed trong dacn2_demo.');
  const models=registerModels(connection),plan:{model:any;data:any}[]=[];
  const categories:Record<string,Types.ObjectId>={};
  for(const [slug,name] of Object.entries(categoryNames)){
   const industry=slug==='son-moi'?'beauty':'fashion';
   const existing=await models.Category.findOne({slug}).lean();
   if(existing){if(existing.industry!==industry||!existing.active)throw new Error(`Category không phù hợp: ${slug}`);categories[slug]=existing._id;}
   else {categories[slug]=id(`category:${slug}`);plan.push({model:models.Category,data:{_id:categories[slug],name,slug,industry,active:true}});}
  }
  for(const [shopIndex,shop] of shops.entries()){
   const ownerId=id(`owner:${shop.slug}`),shopId=id(`shop:${shop.slug}`);
   const salt=randomBytes(16).toString('hex');
   const passwordHash=`scrypt:${salt}:${scryptSync(randomBytes(32),salt,64).toString('hex')}`;
   plan.push({model:models.User,data:{_id:ownerId,email:`${shop.slug}@example.invalid`,displayName:`Chủ shop demo ${shop.name}`,passwordHash,roles:['buyer','seller'],status:'active'}});
   plan.push({model:models.Shop,data:{_id:shopId,ownerId,name:`[DEMO] ${shop.name}`,slug:shop.slug,
    description:`Shop giả lập phục vụ đồ án DACN2, không nhận đơn hàng thật. Phong cách: ${shop.style}.`,status:'active',chatbotProvider:'google',chatbotModel:'gemini-3.5-flash-lite'}});
   for(const [index,[name,category,price,material]] of shop.items.entries()){
    const key=`${shop.slug}:${index}`,productId=id(`product:${key}`);
    const beauty=shop.industry==='beauty',colors=beauty?['Đỏ đất','Hồng đất','Cam đào']:(shopIndex===1?['Kem','Đen']:['Đen','Xanh navy']);
    const sizes=shopIndex===1?['S','M','L']:['M','L','XL'];
    const variants=colors.flatMap((color,colorIndex)=>(beauty?['']:sizes).map((size,sizeIndex)=>({
     _id:id(`variant:${key}:${colorIndex}:${sizeIndex}`),sku:`DEMO-${shopIndex+1}-${index+1}-${colorIndex+1}-${sizeIndex+1}`,
     options:{color,...(beauty?{}:{size})},price:price+(colorIndex===1?10000:0),
     stock:(index===7&&shopIndex===2)||((index+colorIndex+sizeIndex)%7===0)?0:5+((shopIndex*17+index*11+colorIndex*7+sizeIndex*3)%46),active:true,
    })));
    plan.push({model:models.Product,data:{_id:productId,shopId,categoryId:categories[category],industry:shop.industry,
     name:`[DEMO] ${name}`,description:`${name} thuộc catalog giả lập ${shop.name}. ${beauty?'Màu sắc và kết cấu chỉ là mô tả demo.':'Có nhiều màu và kích cỡ để thử phân loại.'} Không phải hàng hóa/giao dịch thật.`,images:[],
     attributes:{material,brand:`${shop.name} (thương hiệu giả lập)`,style:shop.style,occasion:shop.occasion,season:shop.season,
      ...(beauty?{care:'Thông tin demo; xem hướng dẫn của sản phẩm thật trước khi dùng.'}:{sizeGuide:'Bảng size demo: S 45–52 kg, M 53–60 kg, L 61–70 kg, XL 71–80 kg; cần đối chiếu số đo thực tế.',care:'Giặt nhẹ, phơi thoáng; thông tin chăm sóc giả lập.'})},
     optionGroups:[{key:'color',name:beauty?'Màu son':'Màu',values:colors},...(beauty?[]:[{key:'size',name:'Size',values:sizes}])],variants,status:'active'}});
   }
  }
  // Validate the entire batch and detect collisions before any inserts.
  for(const {model,data} of plan){
   await new model(data).validate();
   const existing=await model.findById(data._id).lean();
   if(existing){
    for(const key of ['slug','email','name','shopId','ownerId'])if(data[key]!==undefined&&String(existing[key])!==String(data[key]))throw new Error(`ID đã dùng cho dữ liệu khác: ${model.modelName}`);
   }else{
    const identity=data.email?{email:data.email}:data.slug?{slug:data.slug}:undefined;
    if(identity&&await model.exists(identity))throw new Error(`Email/slug đã tồn tại ngoài fixture: ${model.modelName}`);
   }
  }
  const inserted:Record<string,number>={};
  for(const {model,data} of plan){
   const raw=new model(data).toObject(),now=new Date();
   const result=await model.collection.updateOne({_id:data._id},{$setOnInsert:{...raw,createdAt:now,updatedAt:now,__v:0}},{upsert:true});
   inserted[model.modelName]=(inserted[model.modelName]??0)+result.upsertedCount;
  }
  const shopIds=shops.map(s=>id(`shop:${s.slug}`));
  const report=await models.Product.aggregate([{$match:{shopId:{$in:shopIds}}},{$group:{_id:'$shopId',products:{$sum:1},variants:{$sum:{$size:'$variants'}}}}]);
  console.log(JSON.stringify({database:connection.name,inserted,shops:shops.map(s=>{const row=report.find(r=>String(r._id)===String(id(`shop:${s.slug}`)));return{name:s.name,slug:s.slug,products:row?.products??0,variants:row?.variants??0};})},null,2));
 }finally{await connection.close();}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Không seed được marketplace demo.');process.exitCode=1;});
