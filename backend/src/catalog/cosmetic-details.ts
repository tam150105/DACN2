import { BadRequestException } from '@nestjs/common';
import { Schema } from 'mongoose';
import { objectBody } from '../auth/auth.service';

export const SKIN_TYPES = ['normal', 'dry', 'oily', 'combination'];
export const BEAUTY_CONCERNS = ['acne', 'fine_lines', 'dryness', 'sun_protection', 'lip_care', 'makeup'];
export const BEAUTY_TYPES = ['cleanser', 'toner', 'serum', 'moisturizer', 'sunscreen', 'lip_care', 'lip_makeup', 'other'];
const limits: Record<string, number> = { ingredientList: 6000, usageInstructions: 2000, sourceLabel: 300, sourceUrl: 2048, sourceCheckedAt: 10 };
const arrays: Record<string, [number, number, string[]?]> = {
  keyIngredients: [30, 120], skinTypes: [4, 30, SKIN_TYPES], concerns: [6, 40, BEAUTY_CONCERNS],
  benefits: [12, 300], warnings: [20, 300],
};
const list = (max: number, length: number, values?: string[]) => ({ type: [String], default: [],
  validate: (v: string[]) => v.length <= max && new Set(v).size === v.length &&
    v.every(x => !!x.trim() && x.length <= length && (!values || values.includes(x))) });

export const CosmeticDetailsSchema = new Schema({
  productType: { type: String, enum: BEAUTY_TYPES, required: true },
  ingredientList: { type: String, maxlength: 6000, default: '' },
  keyIngredients: list(30, 120), skinTypes: list(4, 30, SKIN_TYPES), concerns: list(6, 40, BEAUTY_CONCERNS),
  benefits: list(12, 300), usageInstructions: { type: String, maxlength: 2000, default: '' }, warnings: list(20, 300),
  ingredientStatus: { type: String, enum: ['complete', 'partial', 'not_provided'], default: 'not_provided' },
  sourceType: { type: String, enum: ['demo', 'seller_provided', 'reference'], default: 'seller_provided' },
  sourceCheckedAt: { type: String, default: '', match: /^$|^\d{4}-\d{2}-\d{2}$/ },
  sourceLabel: { type: String, maxlength: 300, default: '' },
  sourceUrl: { type: String, maxlength: 2048, match: /^$|^https?:\/\//i, default: '' },
}, { _id: false, strict: 'throw' });
CosmeticDetailsSchema.pre('validate', function () {
  if (this.ingredientStatus === 'complete' && (!this.ingredientList.trim() || /…|\.\.\./.test(this.ingredientList)))
    this.invalidate('ingredientStatus', 'INCI đầy đủ cần danh sách không bị rút gọn.');
});

export function parseCosmeticDetails(input: unknown) {
  const data = objectBody(input, ['productType', 'sourceType', 'ingredientStatus', ...Object.keys(limits), ...Object.keys(arrays)]);
  if (!BEAUTY_TYPES.includes(data.productType as string)) throw new BadRequestException('Loại mỹ phẩm không hợp lệ.');
  if (data.sourceType !== undefined && !['demo', 'seller_provided', 'reference'].includes(data.sourceType as string)) throw new BadRequestException('Nguồn thông tin mỹ phẩm không hợp lệ.');
  if (data.ingredientStatus !== undefined && !['complete', 'partial', 'not_provided'].includes(data.ingredientStatus as string)) throw new BadRequestException('Trạng thái INCI không hợp lệ.');
  if (data.sourceCheckedAt && (typeof data.sourceCheckedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.sourceCheckedAt) || !Number.isFinite(Date.parse(data.sourceCheckedAt)))) throw new BadRequestException('Ngày kiểm tra nguồn không hợp lệ.');
  for (const [key, max] of Object.entries(limits)) {
    if (data[key] !== undefined && (typeof data[key] !== 'string' || (data[key] as string).length > max))
      throw new BadRequestException(`${key} cần văn bản tối đa ${max} ký tự.`);
  }
  if (data.sourceUrl) {
    try { if (!['http:', 'https:'].includes(new URL(data.sourceUrl as string).protocol)) throw new Error(); }
    catch { throw new BadRequestException('Nguồn sản phẩm cần URL http/https hợp lệ.'); }
  }
  for (const [key, [max, length, allowed]] of Object.entries(arrays)) {
    const value = data[key];
    if (value !== undefined && (!Array.isArray(value) || value.length > max || new Set(value).size !== value.length ||
      value.some(x => typeof x !== 'string' || !x.trim() || x.length > length || (allowed && !allowed.includes(x)))))
      throw new BadRequestException(`${key} không hợp lệ.`);
  }
  if (data.ingredientStatus === 'complete' && (typeof data.ingredientList !== 'string' || !data.ingredientList.trim() || /…|\.\.\./.test(data.ingredientList))) throw new BadRequestException('INCI đầy đủ cần danh sách không bị rút gọn.');
  return data;
}

// Missing fields stay missing: key ingredients are never presented as full INCI.
export function cosmeticSummary(value: any) {
  if (!value) return null;
  const safe = cosmeticPublicDetails(value)!;
  return { productType: safe.productType, skinTypes: safe.skinTypes ?? [], concerns: safe.concerns ?? [],
    keyIngredients: safe.keyIngredients ?? [], benefits: safe.benefits ?? [], sourceType: safe.sourceType,
    sourceLabel: safe.sourceLabel, ingredientStatus: safe.ingredientStatus ?? 'not_provided', sourceCheckedAt: safe.sourceCheckedAt, fullDetailsRequired: true };
}

export function cosmeticPublicDetails(value: any) {
  if (!value) return null;
  const keys = ['productType', 'sourceType', 'ingredientStatus', ...Object.keys(limits), ...Object.keys(arrays)];
  return parseCosmeticDetails(Object.fromEntries(keys.filter(key => value[key] !== undefined).map(key => [key, value[key]])));
}
