import { Schema } from 'mongoose';
import { INDUSTRIES, integer, nonEmpty, ref, schemaOptions } from '../database/common';

const ReplySchema = new Schema({
  text: nonEmpty(5000), authorId: ref('User'), at: { type: Date, default: Date.now },
  aiAssisted: { type: Boolean, default: false },
}, { _id: false, strict: 'throw' });

export const ReviewSchema = new Schema({
  buyerId: ref('User'), shopId: ref('Shop'), productId: ref('Product'),
  variantId: { type: Schema.Types.ObjectId, required: true }, orderId: ref('Order'),
  orderItemId: { type: Schema.Types.ObjectId, required: true },
  industry: { type: String, enum: INDUSTRIES, required: true },
  rating: integer(1, 5), text: nonEmpty(5000),
  images: { type: [String], default: [], validate: (v: string[]) => v.length <= 5 && v.every(x => x.length <= 2048) },
  revision: { ...integer(1), default: 1 },
  provenance: { type: String, enum: ['user', 'imported', 'seed', 'synthetic'], default: 'user' },
  status: { type: String, enum: ['published', 'hidden'], default: 'published' }, sellerReply: ReplySchema,
}, schemaOptions('reviews'));
// Một lần đánh giá cho mỗi dòng đơn hàng. Ẩn review không mở quyền tạo lại.
ReviewSchema.index({ orderId: 1, orderItemId: 1 }, { unique: true });
ReviewSchema.index({ productId: 1, status: 1, createdAt: -1 });
ReviewSchema.index({ shopId: 1, status: 1, createdAt: -1 });
ReviewSchema.index({ buyerId: 1, createdAt: -1 });
