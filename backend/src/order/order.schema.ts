import { Schema } from 'mongoose';
import { AddressSchema, integer, nonEmpty, ref, schemaOptions, unique } from '../database/common';

const CartItemSchema = new Schema({
  productId: ref('Product'), variantId: { type: Schema.Types.ObjectId, required: true }, quantity: integer(1, 99),
}, { _id: false, strict: 'throw' });
export const CartSchema = new Schema({
  userId: ref('User'), items: { type: [CartItemSchema], default: [], validate: (v: { productId: unknown; variantId: unknown }[]) =>
    v.length <= 100 && unique(v.map(x => `${x.productId}:${x.variantId}`)) },
}, schemaOptions('carts'));
CartSchema.index({ userId: 1 }, { unique: true });

const OrderItemSchema = new Schema({
  productId: ref('Product'), variantId: { type: Schema.Types.ObjectId, required: true },
  productName: nonEmpty(250), sku: nonEmpty(100),
  options: { type: Map, of: String, default: () => ({}) },
  unitPrice: integer(), quantity: integer(1, 99), lineTotal: integer(),
}, { strict: 'throw' });
const STATUSES = ['pending', 'confirmed', 'shipping', 'completed', 'cancelled'];
const StatusEventSchema = new Schema({
  status: { type: String, enum: STATUSES, required: true }, at: { type: Date, required: true, default: Date.now },
  actorId: ref('User', false),
}, { _id: false, strict: 'throw' });
const PaymentSchema = new Schema({
  method: { type: String, enum: ['cod', 'sandbox'], required: true },
  status: { type: String, enum: ['unpaid', 'paid', 'failed'], default: 'unpaid' },
  reference: { type: String, maxlength: 200 }, paidAt: Date,
}, { _id: false, strict: 'throw' });

export const OrderSchema = new Schema({
  orderNumber: nonEmpty(80), buyerId: ref('User'), shopId: ref('Shop'),
  idempotencyKey: { type: String, maxlength: 80 }, checkoutHash: { type: String, maxlength: 64 },
  items: { type: [OrderItemSchema], required: true, validate: (v: { _id: unknown }[]) => v.length > 0 && v.length <= 100 && unique(v.map(x => x._id)) },
  shippingAddress: { type: AddressSchema, required: true },
  currency: { type: String, enum: ['VND'], default: 'VND' },
  subtotal: integer(), shippingFee: { ...integer(), default: 0 }, total: integer(),
  payment: { type: PaymentSchema, required: true },
  status: { type: String, enum: STATUSES, default: 'pending' },
  statusHistory: { type: [StatusEventSchema], default: [], validate: (v: unknown[]) => v.length <= 30 },
}, schemaOptions('orders'));
OrderSchema.pre('validate', function () {
  if (this.items.some(x => x.lineTotal !== x.unitPrice * x.quantity)) this.invalidate('items', 'lineTotal không khớp đơn giá × số lượng.');
  const subtotal = this.items.reduce((sum, x) => sum + x.lineTotal, 0);
  if (this.subtotal !== subtotal || this.total !== subtotal + this.shippingFee) this.invalidate('total', 'Tổng tiền không khớp các dòng hàng.');
});
OrderSchema.index({ orderNumber: 1 }, { unique: true });
OrderSchema.index({ buyerId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
OrderSchema.index({ buyerId: 1, createdAt: -1 });
OrderSchema.index({ shopId: 1, status: 1, createdAt: -1 });
