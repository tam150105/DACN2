import { BadRequestException } from '@nestjs/common';
import { Schema, isObjectIdOrHexString } from 'mongoose';
import { objectBody } from '../auth/auth.service';

export const storefrontDefaults = { accent:'#6846ac', layout:'split', headline:'Khám phá những lựa chọn của shop',
 tagline:'Chào mừng bạn ghé thăm', introduction:'', bannerUrl:'', logoUrl:'',
 sections:['introduction','featured'], featuredProductIds:[] };
export const StorefrontSchema = new Schema({
 accent:{type:String,match:/^#[0-9a-fA-F]{6}$/,default:storefrontDefaults.accent},
 layout:{type:String,enum:['split','centered'],default:'split'},
 headline:{type:String,maxlength:120,default:storefrontDefaults.headline},tagline:{type:String,maxlength:160,default:storefrontDefaults.tagline},
 introduction:{type:String,maxlength:2000,default:''},bannerUrl:{type:String,maxlength:2048,default:''},logoUrl:{type:String,maxlength:2048,default:''},
 sections:{type:[String],enum:['introduction','featured'],default:()=>[...storefrontDefaults.sections]},
 featuredProductIds:{type:[Schema.Types.ObjectId],ref:'Product',default:[]},
}, {_id:false,strict:'throw'});

export function parseStorefront(input:unknown){
 const data=objectBody(input,Object.keys(storefrontDefaults));
 for(const [key,max] of Object.entries({headline:120,tagline:160,introduction:2000,bannerUrl:2048,logoUrl:2048})){
  if(typeof data[key]!=='string'||(data[key] as string).length>max)throw new BadRequestException(`${key} cần văn bản tối đa ${max} ký tự.`);
 }
 if(!(data.headline as string).trim())throw new BadRequestException('Cần tiêu đề trang shop.');
 if(typeof data.accent!=='string'||!/^#[0-9a-fA-F]{6}$/.test(data.accent)||!['split','centered'].includes(data.layout as string))throw new BadRequestException('Màu hoặc bố cục không hợp lệ.');
 for(const key of ['bannerUrl','logoUrl']){
  const value=data[key] as string;if(!value)continue;
  if(/^\/illustrations\/[a-zA-Z0-9_-]+\.(svg|png|jpg|webp)$/.test(value))continue;
  try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw new Error();}
  catch{throw new BadRequestException('Ảnh cần URL HTTPS hoặc ảnh minh họa có sẵn.');}
 }
 if(!Array.isArray(data.sections)||data.sections.length>2||new Set(data.sections).size!==data.sections.length||data.sections.some(x=>!['introduction','featured'].includes(x)))throw new BadRequestException('Thứ tự khối không hợp lệ.');
 if(!Array.isArray(data.featuredProductIds)||data.featuredProductIds.length>12||data.featuredProductIds.some(x=>typeof x!=='string'||!isObjectIdOrHexString(x))||new Set(data.featuredProductIds.map(x=>String(x).toLowerCase())).size!==data.featuredProductIds.length)throw new BadRequestException('Chọn tối đa 12 sản phẩm nổi bật khác nhau.');
 return {...data,featuredProductIds:data.featuredProductIds.map(x=>String(x).toLowerCase())};
}
export function publicStorefront(value:any){
 return {...storefrontDefaults,...(value??{}),featuredProductIds:(value?.featuredProductIds??[]).map(String)};
}
