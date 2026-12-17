import { Schema } from 'mongoose';

export const schemaOptions = (collection: string) => ({
  collection, timestamps: true, strict: 'throw' as const, optimisticConcurrency: true,
});
export const ref = (model: string, required = true) => ({
  type: Schema.Types.ObjectId, ref: model, required,
});
export const integer = (min = 0, max = Number.MAX_SAFE_INTEGER) => ({
  type: Number, required: true, min, max,
  validate: { validator: Number.isSafeInteger, message: 'Phải là số nguyên an toàn.' },
});
export const nonEmpty = (max: number) => ({ type: String, required: true, trim: true, maxlength: max });
export const unique = (values: unknown[]) => new Set(values.map(String)).size === values.length;

export const AddressSchema = new Schema({
  recipient: nonEmpty(120), phone: nonEmpty(25), line: nonEmpty(500),
  ward: nonEmpty(120), province: nonEmpty(120), country: { type: String, default: 'VN', enum: ['VN'] },
}, { _id: false, strict: 'throw' });

export const INDUSTRIES = ['fashion', 'beauty'] as const;
export const ASPECTS = [
  'fabric', 'fashion_style', 'fashion_design', 'size_fit', 'price', 'service_combined',
  'general_product', 'lipstick_colour', 'lipstick_texture', 'smell', 'staying_power', 'shipping', 'packing',
] as const;
export const SENTIMENTS = ['not_mentioned', 'negative', 'neutral', 'positive'] as const;
