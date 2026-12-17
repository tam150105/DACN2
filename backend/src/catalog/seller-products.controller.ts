import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InferSchemaType, Model, isObjectIdOrHexString } from 'mongoose';
import { AuthService, objectBody } from '../auth/auth.service';
import { AuthGuard, AuthRequest } from '../auth/auth.guard';
import { CategorySchema, ProductSchema } from './catalog.schema';
import { parseCosmeticDetails } from './cosmetic-details';

const fields = ['categoryId','industry','name','description','images','attributes','cosmeticDetails','optionGroups','variants','status'];
export function productInput(body: unknown, update=false) {
  const data=objectBody(body,update?[...fields,'version']:fields);
  if(update&&(!Number.isSafeInteger(data.version)||(data.version as number)<0))throw new BadRequestException('Cần version hiện tại của sản phẩm.');
  if(typeof data.categoryId!=='string'||!isObjectIdOrHexString(data.categoryId))throw new BadRequestException('Danh mục không hợp lệ.');
  if(!['fashion','beauty'].includes(data.industry as string)||typeof data.name!=='string'||!data.name.trim()||data.name.length>250)throw new BadRequestException('Tên/ngành sản phẩm không hợp lệ.');
  if(data.cosmeticDetails!==undefined){
    if(data.industry!=='beauty')throw new BadRequestException('Chỉ sản phẩm beauty có thông tin mỹ phẩm.');
    data.cosmeticDetails=parseCosmeticDetails(data.cosmeticDetails);
    if ((data.cosmeticDetails as any).sourceType === 'reference') throw new BadRequestException('Nguồn tham khảo chỉ do quy trình catalog quản lý.');
  }
  if(typeof data.description!=='string'||data.description.length>20000)throw new BadRequestException('Mô tả tối đa 20.000 ký tự.');
  if(!['draft','active','archived'].includes(data.status as string))throw new BadRequestException('Trạng thái không hợp lệ.');
  if(!Array.isArray(data.images)||data.images.length>20||data.images.some(x=>typeof x!=='string'||x.length>2048||!/^https?:\/\//i.test(x)))throw new BadRequestException('Ảnh cần URL http/https, tối đa 20 ảnh.');
  const attrs=objectBody(data.attributes,['material','brand','style','occasion','care','sizeGuide','season']);
  if(Object.values(attrs).some(v=>typeof v!=='string'||v.length>2000))throw new BadRequestException('Thuộc tính cần văn bản tối đa 2.000 ký tự.');
  if(!Array.isArray(data.optionGroups)||data.optionGroups.length>3)throw new BadRequestException('Tối đa 3 nhóm phân loại.');
  for(const group of data.optionGroups)objectBody(group,['key','name','values']);
  if(!Array.isArray(data.variants)||!data.variants.length||data.variants.length>200)throw new BadRequestException('Cần 1–200 SKU.');
  for(const raw of data.variants){
    const v=objectBody(raw,['_id','sku','options','price','stock','active','imageUrl']);
    if((v._id!==undefined&&(typeof v._id!=='string'||!isObjectIdOrHexString(v._id)))||typeof v.sku!=='string'||!v.sku.trim()||
      !Number.isSafeInteger(v.price)||(v.price as number)<0||(v.price as number)>1_000_000_000||!Number.isSafeInteger(v.stock)||(v.stock as number)<0||(v.stock as number)>1_000_000||typeof v.active!=='boolean')throw new BadRequestException('SKU/giá/tồn/trạng thái biến thể không hợp lệ.');
    if(v.imageUrl!==undefined&&(typeof v.imageUrl!=='string'||v.imageUrl.length>2048||(v.imageUrl&&!/^https?:\/\//i.test(v.imageUrl))))throw new BadRequestException('Ảnh biến thể không hợp lệ.');
    if(!v.options||typeof v.options!=='object'||Array.isArray(v.options)||Object.entries(v.options).some(([k,val])=>!/^[a-z][a-z0-9_]*$/.test(k)||typeof val!=='string'||val.length>100))throw new BadRequestException('Lựa chọn biến thể không hợp lệ.');
  }
  const {version,...value}=data;return {version:version as number|undefined,value};
}
@Controller('seller/products') @UseGuards(AuthGuard)
export class SellerProductsController {
  constructor(private readonly auth:AuthService,
    @InjectModel('Product') private readonly products:Model<InferSchemaType<typeof ProductSchema>>,
    @InjectModel('Category') private readonly categories:Model<InferSchemaType<typeof CategorySchema>>){}
  @Get()
  async list(@Req() req:AuthRequest,@Query('page') rawPage='1',@Res({passthrough:true}) res:{setHeader(n:string,v:string):void}){
    res.setHeader('Cache-Control','no-store');const shop=await this.auth.ownedShop(req.user);const page=Number(rawPage);
    if(!Number.isSafeInteger(page)||page<1||page>1000)throw new BadRequestException('page không hợp lệ.');
    const [items,total]=await Promise.all([this.products.find({shopId:shop._id}).sort({createdAt:-1,_id:-1}).skip((page-1)*20).limit(20).lean(),this.products.countDocuments({shopId:shop._id})]);
    return {items,total,page,limit:20};
  }
  private async category(data:Record<string,unknown>){if(!await this.categories.exists({_id:data.categoryId,industry:data.industry,active:true}))throw new BadRequestException('Danh mục không thuộc ngành hoặc đã tắt.');}
  @Post()
  async create(@Req() req:AuthRequest,@Body() body:unknown){
    const shop=await this.auth.ownedShop(req.user);const {value}=productInput(body);await this.category(value);
    if((value.variants as {_id?:string}[]).some(v=>v._id))throw new BadRequestException('Không truyền ID cho SKU mới.');
    try{return await this.products.create({...value,shopId:shop._id});}catch(e){if((e as Error).name==='ValidationError')throw new BadRequestException('Phân loại/SKU không khớp hoặc dữ liệu trùng.');throw e;}
  }
  @Patch(':id')
  async update(@Req() req:AuthRequest,@Param('id') id:string,@Body() body:unknown){
    if(!isObjectIdOrHexString(id))throw new BadRequestException('ID không hợp lệ.');
    const shop=await this.auth.ownedShop(req.user);const doc=await this.products.findOne({_id:id,shopId:shop._id});if(!doc)throw new NotFoundException();
    if(doc.catalogProfileId)throw new BadRequestException('Sản phẩm tham khảo đang được quản lý bằng bộ dữ liệu demo.');
    const {version,value}=productInput(body,true);if(doc.__v!==version)throw new ConflictException('Sản phẩm vừa thay đổi. Tải lại trước khi lưu.');await this.category(value);
    const previous=new Set(doc.variants.map(v=>String(v._id)));
    const next=(value.variants as {_id?:string}[]).filter(v=>v._id).map(v=>v._id!.toLowerCase());
    if([...previous].some(id=>!next.includes(id))||next.some(id=>!previous.has(id)))throw new BadRequestException('Giữ nguyên ID SKU cũ; ngừng SKU bằng active=false.');
    doc.set(value);
    try{return await doc.save();}catch(e){if((e as Error).name==='VersionError')throw new ConflictException('Giá/tồn vừa thay đổi. Tải lại sản phẩm.');if((e as Error).name==='ValidationError')throw new BadRequestException('Phân loại/SKU không khớp hoặc dữ liệu trùng.');throw e;}
  }
}
