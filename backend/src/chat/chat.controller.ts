import { BadRequestException, Controller, Get, HttpException, Injectable, NotFoundException, Post, Body, Req, Res, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InferSchemaType, Model } from 'mongoose';
import { ShopSchema } from '../user/user.schema';
import { CatalogToolsService } from '../catalog/catalog-tools.service';
import { AuthRequest, checkWriteRequest } from '../auth/auth.guard';
import { objectBody } from '../auth/auth.service';
import { parseChatInput, runGeminiChat } from './gemini';
import { cosmeticSummary, cosmeticPublicDetails } from '../catalog/cosmetic-details';

export function compactCatalog(value: any) {
  const variant = (v: any) => ({ variantId: String(v.variantId ?? v._id), sku: v.sku, options: v.options,
    price: v.price, stock: v.stock });
  if (value.items) return { currency: value.currency, checkedAt: value.checkedAt, limited: true,
    items: value.items.slice(0, 8).map((p: any) => ({ productId: String(p._id), name: p.name, industry: p.industry,
      cosmeticDetails: cosmeticSummary(p.cosmeticDetails), offerMode: p.offerMode, shopName: p.shopName,
      attributes: Object.fromEntries(Object.entries(p.attributes ?? {}).filter(([k])=>['material','style','occasion','brand','season','sizeGuide'].includes(k)).map(([k,v])=>[k,String(v).slice(0,500)])),
      variantsLimited: p.variants.length > 20, variants: p.variants.slice(0,20).map(variant) })) };
  if (value.cosmeticDetails !== undefined || value.description !== undefined) return {
    productId: value.productId, name: value.name, industry: value.industry,
    description: String(value.description ?? '').slice(0, 20000), offerMode: value.offerMode, cosmeticDetails: cosmeticPublicDetails(value.cosmeticDetails), checkedAt: value.checkedAt };
  return { ...value, variantsLimited: value.variants.length > 20, variants: value.variants.slice(0,20).map(variant) };
}
@Injectable()
export class ChatLimiter {
  private readonly users = new Map<string, { minute: number; minuteCount: number; day: number; count: number; running: boolean }>();
  private daily = { day: 0, count: 0 };
  acquire(ip = 'unknown') {
    const now = Date.now(), day = Math.floor(now / 86400000);
    for (const [key,v] of this.users) if(v.day !== day && !v.running) this.users.delete(key);
    if(this.daily.day !== day) this.daily = {day,count:0};
    const item = this.users.get(ip) ?? {minute:now,minuteCount:0,day,count:0,running:false};
    if(now-item.minute >= 60000){item.minute=now;item.minuteCount=0;}
    if(item.running || item.minuteCount >= 10 || item.count >= 100 || this.daily.count >= 1000 || (!this.users.has(ip) && this.users.size >= 10000))
      throw new HttpException('Đã chạm giới hạn chat thử. Hãy đợi hoặc thử lại vào ngày mai.',429);
    item.running=true;item.count++;item.minuteCount++;this.daily.count++;this.users.set(ip,item);
    return ()=>{item.running=false;};
  }
}
@Controller('chat')
export class ChatController {
  constructor(@InjectModel('Shop') private readonly shops: Model<InferSchemaType<typeof ShopSchema>>,
    private readonly catalog: CatalogToolsService, private readonly limiter: ChatLimiter) {}
  @Get('status')
  status(){return {provider:'google',model:'gemini-3.5-flash-lite',available:Boolean(process.env.GEMINI_API_KEY?.trim()),scope:'public_catalog'};}
  @Post()
  async chat(@Body() body: unknown, @Req() request: AuthRequest, @Res({passthrough:true}) response: {setHeader(n:string,v:string):void}) {
    checkWriteRequest(request); response.setHeader('Cache-Control','no-store');
    const args = parseChatInput(body);
    let model = 'gemini-3.5-flash-lite';
    if(args.shopId){
      const shop = await this.shops.findOne({_id:args.shopId,status:'active'}).select('chatbotProvider chatbotModel').lean();
      if(!shop) throw new NotFoundException('Shop không còn hoạt động.');
      if(shop.chatbotProvider !== 'google') throw new ServiceUnavailableException('Hiện mới triển khai chatbot Gemini. Hãy chọn Google Gemini trong cài đặt shop.');
      model = shop.chatbotModel ?? model;
    }
    if(!process.env.GEMINI_API_KEY?.trim()) throw new ServiceUnavailableException('Chưa cấu hình Gemini ở backend.');
    const release=this.limiter.acquire(request.ip);
    const sources = new Map<string,{productId:string;name:string}>();
    const remember=(result:any)=>{const compact=compactCatalog(result);for(const p of compact.items ?? (compact.productId?[compact]:[]))sources.set(p.productId,{productId:p.productId,name:p.name});return compact;};
    try {
      // A newest-products page is not representative of a multi-shop catalog.
      // Retrieve against the current question through tools before answering.
      const initial={scope:args.shopId?'shop':'public_catalog',shopId:args.shopId,
        items:[],retrievalRequired:true};
      const result=await runGeminiChat(model,[...args.history,{role:'user',text:args.message}],initial,async(name,input)=>{
        if(name==='search_catalog'){
          const toolArgs=objectBody(input,['q','industry','minPrice','maxPrice','inStock','limit','skinType','concern']);
          const parsed=Object.fromEntries(Object.entries(toolArgs).filter(([,v])=>v!==null));
          return remember(await this.catalog.search({...parsed,limit:Math.min(Number(parsed.limit??8),8)},args.shopId));
        }
        if(name==='get_product_details'){
          const toolArgs=objectBody(input,['productId']);
          if(typeof toolArgs.productId!=='string')throw new BadRequestException('ID sản phẩm không hợp lệ.');
          return remember(await this.catalog.details(toolArgs.productId,args.shopId));
        }
        if(name==='get_product_availability'){
          const toolArgs=objectBody(input,['productId','variantId']);
          if(typeof toolArgs.productId!=='string'||(toolArgs.variantId!=null&&typeof toolArgs.variantId!=='string'))throw new BadRequestException();
          return remember(await this.catalog.availability(toolArgs.productId,toolArgs.variantId == null ? undefined : toolArgs.variantId as string,args.shopId));
        }
        throw new BadRequestException('Tool không được phép.');
      });
      return {...result,provider:'google',model,sources:[...sources.values()].slice(0,12),checkedAt:new Date().toISOString(),scope:args.shopId?'shop':'public_catalog'};
    }finally{release();}
  }
}
