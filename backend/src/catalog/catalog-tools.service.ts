import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InferSchemaType, Model, Types, isObjectIdOrHexString } from 'mongoose';
import { ProductSchema, resolveCatalogProfile } from './catalog.schema';
import { ShopSchema } from '../user/user.schema';
import { SKIN_TYPES, BEAUTY_CONCERNS, cosmeticPublicDetails } from './cosmetic-details';

export function parseSearch(input: Record<string, unknown>) {
  const allowed = ['q', 'industry', 'minPrice', 'maxPrice', 'inStock', 'limit', 'skinType', 'concern'];
  if (Object.keys(input).some(key => !allowed.includes(key))) throw new BadRequestException('Tham số tìm kiếm không được hỗ trợ.');
  const q = input.q === undefined ? '' : input.q;
  if (typeof q !== 'string' || q.length > 120) throw new BadRequestException('q phải là chuỗi tối đa 120 ký tự.');
  let industry = input.industry;
  if (industry !== undefined && industry !== 'fashion' && industry !== 'beauty') throw new BadRequestException('industry phải là fashion hoặc beauty.');
  if ((input.skinType !== undefined && !SKIN_TYPES.includes(input.skinType as string)) ||
      (input.concern !== undefined && !BEAUTY_CONCERNS.includes(input.concern as string))) throw new BadRequestException('Loại da hoặc nhu cầu mỹ phẩm không hợp lệ.');
  if (input.skinType !== undefined || input.concern !== undefined) {
    if (industry === 'fashion') throw new BadRequestException('Bộ lọc da/nhu cầu chỉ dành cho mỹ phẩm.');
    industry = 'beauty';
  }
  const integer = (value: unknown, name: string, fallback: number, max: number) => {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) throw new BadRequestException(`${name} không hợp lệ.`);
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 0 || n > max) throw new BadRequestException(`${name} không hợp lệ.`);
    return n;
  };
  const minPrice = integer(input.minPrice, 'minPrice', 0, 1_000_000_000);
  const maxPrice = integer(input.maxPrice, 'maxPrice', 1_000_000_000, 1_000_000_000);
  const limit = integer(input.limit, 'limit', 8, 20);
  if (minPrice > maxPrice || limit < 1) throw new BadRequestException('Khoảng giá hoặc limit không hợp lệ.');
  if (input.inStock !== undefined && ![true, false, 'true', 'false'].includes(input.inStock as boolean | string)) throw new BadRequestException('inStock phải là boolean.');
  return { q: q.trim(), industry, minPrice, maxPrice, limit, skinType: input.skinType as string | undefined,
    concern: input.concern as string | undefined, inStock: input.inStock === true || input.inStock === 'true' };
}

@Injectable()
export class CatalogToolsService {
  constructor(
    @InjectModel('Product') private readonly products: Model<InferSchemaType<typeof ProductSchema>>,
    @InjectModel('Shop') private readonly shops: Model<InferSchemaType<typeof ShopSchema>>,
  ) {}

  async search(input: Record<string, unknown>, shopId?: string) {
    const args = parseSearch(input);
    // Join before limit: suspended shops cannot occupy the result window.
    // Escape user text so MongoDB never interprets it as arbitrary regex/code.
    const literal = args.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const eligible = { active: true, price: { $gte: args.minPrice, $lte: args.maxPrice }, ...(args.inStock ? { stock: { $gt: 0 } } : {}) };
    const items = await this.products.aggregate([
      { $match: { status: 'active', ...(shopId ? { shopId: new Types.ObjectId(shopId) } : {}), ...(args.industry ? { industry: args.industry } : {}),
        ...(literal ? { name: { $regex: literal, $options: 'i' } } : {}), variants: { $elemMatch: eligible } } },
      { $lookup: { from: 'catalogProfiles', localField: 'catalogProfileId', foreignField: '_id', as: 'knowledge' } },
      { $set: { cosmeticDetails: { $cond: [{ $ifNull: ['$catalogProfileId', false] }, { $arrayElemAt: ['$knowledge.cosmeticDetails', 0] }, '$cosmeticDetails'] } } },
      { $match: { ...(args.skinType ? { 'cosmeticDetails.skinTypes': args.skinType } : {}), ...(args.concern ? { 'cosmeticDetails.concerns': args.concern } : {}) } },
      { $lookup: { from: 'shops', localField: 'shopId', foreignField: '_id', as: 'publicShop' } },
      { $match: { publicShop: { $elemMatch: { status: 'active' } } } },
      { $sort: { createdAt: -1, _id: -1 } }, { $limit: args.limit },
      { $project: { _id: 1, name: 1, industry: 1, images: 1, attributes: 1, cosmeticDetails: 1, offerMode: 1, shopName: { $arrayElemAt: ['$publicShop.name', 0] },
        variants: { $filter: { input: '$variants', as: 'v', cond: { $and: [
          { $eq: ['$$v.active', true] }, { $gte: ['$$v.price', args.minPrice] }, { $lte: ['$$v.price', args.maxPrice] },
          ...(args.inStock ? [{ $gt: ['$$v.stock', 0] }] : []),
        ] } } } } },
      { $project: { _id: 1, name: 1, industry: 1, images: 1, attributes: 1, cosmeticDetails: 1, offerMode: 1, shopName: 1,
        'variants._id': 1, 'variants.sku': 1, 'variants.options': 1, 'variants.price': 1, 'variants.stock': 1 } },
    ]).option({ maxTimeMS: 3000 });
    return { items, currency: 'VND', checkedAt: new Date().toISOString(), limit: args.limit };
  }

  async details(productId: string, shopId?: string) {
    if (!isObjectIdOrHexString(productId)) throw new BadRequestException('ID sản phẩm không hợp lệ.');
    const raw = await this.products.findOne({ _id: productId, status: 'active', ...(shopId ? { shopId } : {}) })
      .select('shopId name industry description cosmeticDetails catalogProfileId offerMode').lean();
    const product = await resolveCatalogProfile(raw, this.products);
    if (!product || !await this.shops.exists({ _id: product.shopId, status: 'active' })) throw new NotFoundException('Không tìm thấy sản phẩm đang bán.');
    return { productId: String(product._id), name: product.name, industry: product.industry,
      description: product.description, offerMode: product.offerMode, cosmeticDetails: cosmeticPublicDetails(product.cosmeticDetails), checkedAt: new Date().toISOString() };
  }

  async availability(productId: string, variantId?: string, shopId?: string) {
    if (!isObjectIdOrHexString(productId) || (variantId !== undefined && !isObjectIdOrHexString(variantId))) throw new BadRequestException('ID sản phẩm/biến thể không hợp lệ.');
    const product = await this.products.findOne({ _id: productId, status: 'active', ...(shopId ? { shopId } : {}) }).select('shopId name variants offerMode').lean();
    if (!product || !await this.shops.exists({ _id: product.shopId, status: 'active' })) throw new NotFoundException('Không tìm thấy sản phẩm đang bán.');
    const variants = product.variants.filter(v => v.active && (!variantId || String(v._id).toLowerCase() === variantId.toLowerCase()));
    if (!variants.length) throw new NotFoundException('Không tìm thấy biến thể đang bán.');
    return { productId: String(product._id), name: product.name, offerMode: product.offerMode, currency: 'VND',
      checkedAt: new Date().toISOString(), requiresVariantSelection: !variantId && variants.length > 1,
      variants: variants.map(v => ({ variantId: String(v._id), sku: v.sku, options: v.options,
        price: v.price, stock: v.stock, inStock: v.stock > 0 })) };
  }
}
