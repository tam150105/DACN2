import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthService, objectBody } from '../auth/auth.service';
import { AuthGuard, AuthRequest } from '../auth/auth.guard';
import { parseStorefront, publicStorefront } from './storefront.schema';
import { resolveCatalogPage } from './catalog.schema';

function pagination(query:Record<string,unknown>){
 const args=objectBody(query,['page','limit']);const page=Number(args.page??1),limit=Number(args.limit??20);
 if(!Number.isSafeInteger(page)||page<1||page>1000||!Number.isSafeInteger(limit)||limit<1||limit>50)throw new BadRequestException('page 1–1000, limit 1–50.');return{page,limit};
}
@Controller('catalog/shops')
export class PublicShopsController{
 constructor(@InjectModel('Shop') private readonly shops:Model<any>,@InjectModel('Product') private readonly products:Model<any>){}
 private async active(slug:string){
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>180)throw new BadRequestException('Đường dẫn shop không hợp lệ.');
  const shop=await this.shops.findOne({slug,status:'active'}).select('name slug description storefrontPublished').lean();
  if(!shop)throw new NotFoundException('Shop không còn hoạt động.');return shop as any;
 }
 @Get() async list(@Query() query:Record<string,unknown>){
  const {page,limit}=pagination(query);
  const [shops,total]=await Promise.all([this.shops.find({status:'active'}).select('name slug description storefrontPublished').sort({name:1,_id:1}).skip((page-1)*limit).limit(limit).lean(),this.shops.countDocuments({status:'active'})]);
  return{page,limit,total,items:shops.map((s:any)=>({id:String(s._id),name:s.name,slug:s.slug,description:s.description,storefront:publicStorefront(s.storefrontPublished)}))};
 }
 @Get(':slug') async detail(@Param('slug') slug:string){
  const shop=await this.active(slug),storefront=publicStorefront(shop.storefrontPublished);
  const featured=await this.products.find({_id:{$in:storefront.featuredProductIds},shopId:shop._id,status:'active'}).select('shopId name industry images variants cosmeticDetails catalogProfileId offerMode ratingSummary').lean();
  const resolved=await resolveCatalogPage(featured,this.products);
  const byId=new Map(resolved.map((p:any)=>[String(p._id),p]));
  return{id:String(shop._id),name:shop.name,slug:shop.slug,description:shop.description,storefront,
   featuredProducts:storefront.featuredProductIds.map((id:string)=>byId.get(id)).filter(Boolean),
   productCount:await this.products.countDocuments({shopId:shop._id,status:'active'})};
 }
 @Get(':slug/products') async catalog(@Param('slug') slug:string,@Query() query:Record<string,unknown>){
  const {page,limit}=pagination(query),shop=await this.active(slug),filter={shopId:shop._id,status:'active'};
  const [items,total]=await Promise.all([this.products.find(filter).select('shopId categoryId industry name images variants ratingSummary cosmeticDetails catalogProfileId offerMode').sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean(),this.products.countDocuments(filter)]);
  return{page,limit,total,items:await resolveCatalogPage(items,this.products)};
 }
}
@Controller('seller/storefront') @UseGuards(AuthGuard)
export class SellerStorefrontController{
 constructor(private readonly auth:AuthService,@InjectModel('Shop') private readonly shops:Model<any>,@InjectModel('Product') private readonly products:Model<any>){}
 @Get() async get(@Req() req:AuthRequest,@Res({passthrough:true}) res:{setHeader(n:string,v:string):void}){
  res.setHeader('Cache-Control','no-store');const owned=await this.auth.ownedShop(req.user);
  const shop:any=await this.shops.findById(owned._id).lean();
  return{shop:{id:String(shop._id),name:shop.name,slug:shop.slug},version:shop.storefrontVersion??0,
   draft:publicStorefront(shop.storefrontDraft??shop.storefrontPublished),published:publicStorefront(shop.storefrontPublished),
   products:await resolveCatalogPage(await this.products.find({shopId:shop._id,status:'active'}).select('name images industry variants cosmeticDetails catalogProfileId shopId').sort({name:1}).limit(200).lean(),this.products)};
 }
 @Post() async save(@Req() req:AuthRequest,@Body() body:unknown,@Res({passthrough:true}) res:{setHeader(n:string,v:string):void}){
  res.setHeader('Cache-Control','no-store');const owned=await this.auth.ownedShop(req.user),args=objectBody(body,['action','version','storefront']);
  if(!['draft','publish'].includes(args.action as string)||!Number.isSafeInteger(args.version)||(args.version as number)<0)throw new BadRequestException('Thao tác hoặc phiên bản không hợp lệ.');
  const config=parseStorefront(args.storefront);
  if(await this.products.countDocuments({_id:{$in:config.featuredProductIds},shopId:owned._id,status:'active'})!==config.featuredProductIds.length)throw new BadRequestException('Sản phẩm nổi bật phải đang bán và thuộc shop của bạn.');
  const version=args.version as number;
  const result=await this.shops.updateOne({_id:owned._id,ownerId:req.user.id,status:'active',...(version===0?{$or:[{storefrontVersion:0},{storefrontVersion:{$exists:false}}]}:{storefrontVersion:version})},
   {$set:{storefrontDraft:config,...(args.action==='publish'?{storefrontPublished:config}:{})},$inc:{storefrontVersion:1}},{runValidators:true});
  if(!result.modifiedCount)throw new ConflictException('Trang shop vừa thay đổi. Tải lại trước khi lưu.');
  return{version:version+1,action:args.action};
 }
}
