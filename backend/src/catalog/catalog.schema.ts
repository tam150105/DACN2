import { Schema } from 'mongoose';
import { INDUSTRIES, integer, nonEmpty, ref, schemaOptions, unique } from '../database/common';
import { CosmeticDetailsSchema } from './cosmetic-details';

export const CategorySchema = new Schema({
  name: nonEmpty(120), slug: { ...nonEmpty(150), lowercase: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  industry: { type: String, enum: INDUSTRIES, required: true }, parentId: ref('Category', false),
  active: { type: Boolean, default: true },
}, schemaOptions('categories'));
CategorySchema.index({ slug: 1 }, { unique: true });
CategorySchema.index({ industry: 1, parentId: 1 });

const OptionGroupSchema = new Schema({
  key: { ...nonEmpty(40), match: /^[a-z][a-z0-9_]*$/ }, name: nonEmpty(80),
  values: { type: [String], required: true, validate: (v: string[]) =>
    v.length > 0 && v.length <= 100 && unique(v) && v.every(x => x.trim().length > 0 && x.length <= 100) },
}, { _id: false, strict: 'throw' });

const VariantSchema = new Schema({
  sku: { ...nonEmpty(100), uppercase: true },
  options: { type: Map, of: String, default: () => ({}) },
  price: integer(), stock: integer(), active: { type: Boolean, default: true },
  imageUrl: { type: String, maxlength: 2048 },
}, { strict: 'throw' });

const RatingSummarySchema = new Schema({
  average: { type: Number, min: 0, max: 5, default: 0 }, count: { ...integer(), default: 0 },
}, { _id: false, strict: 'throw' });

export const ProductSchema = new Schema({
  shopId: ref('Shop'), categoryId: ref('Category'),
  catalogProfileId: ref('CatalogProfile', false),
  offerMode: { type: String, enum: ['demo'] },
  industry: { type: String, enum: INDUSTRIES, required: true },
  name: nonEmpty(250), description: { type: String, maxlength: 20000, default: '' },
  images: { type: [String], default: [], validate: (v: string[]) => v.length <= 20 && v.every(x => x.length <= 2048) },
  attributes: { type: Map, of: String, default: () => ({}) },
  cosmeticDetails: { type: CosmeticDetailsSchema, default: undefined },
  optionGroups: { type: [OptionGroupSchema], default: [], validate: (v: { key: string }[]) => v.length <= 3 && unique(v.map(x => x.key)) },
  variants: { type: [VariantSchema], required: true, validate: (v: { sku: string; _id: unknown }[]) =>
    v.length > 0 && v.length <= 200 && unique(v.map(x => x.sku)) && unique(v.map(x => x._id)) },
  ratingSummary: { type: RatingSummarySchema, default: () => ({}) },
  status: { type: String, enum: ['draft', 'active', 'archived'], default: 'draft' },
}, schemaOptions('products'));

// SKU unique trong một sản phẩm; không giả định unique multikey index kiểm tra được phần tử cùng document.
ProductSchema.pre('validate', function () {
  if (this.catalogProfileId && (this.cosmeticDetails || this.industry !== 'beauty')) this.invalidate('catalogProfileId', 'Hồ sơ chung chỉ dành cho beauty và không trùng hồ sơ nhúng.');
  if (this.cosmeticDetails && this.industry !== 'beauty') this.invalidate('cosmeticDetails', 'Thông tin mỹ phẩm chỉ dành cho ngành beauty.');
  const groups = this.optionGroups;
  const combinations = new Set<string>();
  for (const variant of this.variants) {
    const entries = Array.from(variant.options?.entries() ?? []).sort(([a], [b]) => a.localeCompare(b));
    if (entries.length !== groups.length || groups.some(g => !g.values.includes(variant.options?.get(g.key) ?? ''))) {
      this.invalidate('variants', 'Lựa chọn SKU phải khớp đủ nhóm phân loại của sản phẩm.');
    }
    const key = JSON.stringify(entries);
    if (combinations.has(key)) this.invalidate('variants', 'Trùng tổ hợp phân loại SKU.');
    combinations.add(key);
  }
});
ProductSchema.index({ shopId: 1, status: 1, createdAt: -1 });
ProductSchema.index({ categoryId: 1, status: 1, createdAt: -1 });
ProductSchema.index({ industry: 1, status: 1 });
ProductSchema.index({ catalogProfileId: 1, shopId: 1 });
ProductSchema.index({ name: 'text', description: 'text' }, { default_language: 'none' });

export const CatalogProfileSchema = new Schema({
  key: { ...nonEmpty(120), unique: true }, name: nonEmpty(250), brand: nonEmpty(120),
  cosmeticDetails: { type: CosmeticDetailsSchema, required: true },
}, schemaOptions('catalogProfiles'));

// Resolve shared knowledge without copying shop prices or inventory into it.
export async function resolveCatalogProfile(product: any, products: any) {
  if (!product?.catalogProfileId) return product;
  const profile = await products.db.model('CatalogProfile').findById(product.catalogProfileId).lean();
  return { ...product, cosmeticDetails: profile?.cosmeticDetails ?? null };
}

export async function resolveCatalogPage(items: any[], products: any) {
  const ids = items.map(p => p.catalogProfileId).filter(Boolean);
  const profiles = ids.length ? await products.db.model('CatalogProfile').find({ _id: { $in: ids } }).lean() : [];
  const byId = new Map(profiles.map((p: any) => [String(p._id), p]));
  const shops = items.length ? await products.db.model('Shop').find({ _id: { $in: items.map(p => p.shopId) } }).select('name slug').lean() : [];
  const byShop = new Map(shops.map((s: any) => [String(s._id), s]));
  return items.map(p => ({ ...p, shopName: (byShop.get(String(p.shopId)) as any)?.name, shopSlug:(byShop.get(String(p.shopId)) as any)?.slug,
    cosmeticDetails: p.catalogProfileId ? (byId.get(String(p.catalogProfileId)) as any)?.cosmeticDetails ?? null : p.cosmeticDetails }));
}
