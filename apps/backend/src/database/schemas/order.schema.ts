import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { PAYMENT_METHODS, PaymentMethod, PaymentStatus } from './checkout-session.schema';

export type OrderDocument = HydratedDocument<OrderModel>;

export type ShippingChannel = 'STANDARD' | 'EXPRESS_2H';
export type ShippingZone = 'SAME_PROVINCE' | 'SAME_REGION' | 'INTER_REGION';
export type OrderStatus =
  | 'PENDING_CONFIRM'
  | 'CONFIRMED'
  | 'SHIPPING'
  | 'COMPLETED'
  | 'CANCELLED';
export type OrderCompletionSource = 'BUYER_CONFIRMED' | 'AUTO_72H' | null;

@Schema({ _id: false })
export class OrderGeoAddressSubdocument {
  @Prop({ required: true, trim: true })
  fullName!: string;

  @Prop({ required: true, trim: true })
  phone!: string;

  @Prop({ required: true, trim: true })
  addressLine!: string;

  @Prop({ required: true, trim: true })
  province!: string;

  @Prop({ type: Number, default: null })
  lat!: number | null;

  @Prop({ type: Number, default: null })
  lng!: number | null;
}

export const OrderGeoAddressSchema = SchemaFactory.createForClass(
  OrderGeoAddressSubdocument,
);

@Schema({ _id: false })
export class OrderItemSnapshotSubdocument {
  @Prop({ type: String, default: () => randomUUID() })
  orderItemId!: string;

  @Prop({ required: true })
  productId!: string;

  @Prop({ required: true })
  productName!: string;

  @Prop({ required: true })
  variantId!: string;

  @Prop({ required: true })
  skuCode!: string;

  @Prop({ type: Object, default: {} })
  attributes!: Record<string, string>;

  @Prop({ type: String, default: null })
  imageUrl!: string | null;

  @Prop({ required: true, min: 1 })
  unitSellingPrice!: number;

  @Prop({ type: Number, default: null })
  originalUnitPrice?: number | null;

  @Prop({ type: String, default: null })
  campaignId?: string | null;

  @Prop({ type: String, default: null })
  campaignItemId?: string | null;

  @Prop({ type: String, default: null })
  campaignBadge?: string | null;

  @Prop({ required: true, min: 1 })
  quantity!: number;

  @Prop({ required: true, min: 1, default: 200 })
  weightGrams!: number;

  @Prop({ required: true, default: false })
  isReviewed!: boolean;
}

export const OrderItemSnapshotSchema = SchemaFactory.createForClass(
  OrderItemSnapshotSubdocument,
);

/**
 * Per-shop split order with Goong Map routing snapshot, VNPay Sandbox guard (`D-022`),
 * and transaction-backed review eligibility (`D-017`..`D-020`, `D-039`).
 */
@Schema({ collection: 'orders', timestamps: true })
export class OrderModel {
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, unique: true, index: true })
  orderCode!: string;

  @Prop({ required: true, index: true })
  checkoutSessionId!: string;

  @Prop({ required: true, index: true })
  buyerId!: string;

  @Prop({ required: true, index: true })
  shopId!: string;

  @Prop({ required: true })
  shopName!: string;

  @Prop({ type: OrderGeoAddressSchema, required: true })
  shippingAddress!: OrderGeoAddressSubdocument;

  @Prop({ type: OrderGeoAddressSchema, required: true })
  pickupAddress!: OrderGeoAddressSubdocument;

  @Prop({
    type: String,
    required: true,
    enum: ['STANDARD', 'EXPRESS_2H'],
    default: 'STANDARD',
  })
  shippingChannel!: ShippingChannel;

  @Prop({
    type: String,
    required: true,
    enum: ['SAME_PROVINCE', 'SAME_REGION', 'INTER_REGION'],
  })
  shippingZone!: ShippingZone;

  @Prop({ type: Number, default: 0, min: 0 })
  distanceKm!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  durationMinutes!: number;

  @Prop({ type: String, default: '' })
  routePolyline!: string;

  @Prop({ required: true, min: 1 })
  totalWeightGrams!: number;

  @Prop({ required: true, min: 0 })
  shippingFee!: number;

  @Prop({ required: true, min: 0 })
  goodsSubtotal!: number;

  @Prop({ type: String, default: null })
  voucherCode!: string | null;

  @Prop({ type: Number, default: 0, min: 0 })
  voucherDiscount!: number;

  @Prop({ type: String, default: null })
  platformVoucherCode?: string | null;

  @Prop({ type: Number, default: 0, min: 0 })
  platformVoucherDiscount?: number;

  @Prop({ type: Number, default: 0, min: 0 })
  platformSubsidyAmount?: number;

  @Prop({ type: Number, default: 0, min: 0 })
  sellerCoFundAmount?: number;

  @Prop({ type: [String], default: [] })
  campaignIds?: string[];

  @Prop({ required: true, min: 0 })
  grandTotal!: number;

  @Prop({
    type: String,
    required: true,
    enum: PAYMENT_METHODS,
  })
  paymentMethod!: PaymentMethod;

  @Prop({
    type: String,
    required: true,
    enum: ['UNPAID', 'PAID', 'FAILED'],
    default: 'UNPAID',
    index: true,
  })
  paymentStatus!: PaymentStatus;

  @Prop({
    type: String,
    required: true,
    enum: ['PENDING_CONFIRM', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED'],
    default: 'PENDING_CONFIRM',
    index: true,
  })
  orderStatus!: OrderStatus;

  @Prop({
    type: String,
    enum: ['BUYER_CONFIRMED', 'AUTO_72H', null],
    default: null,
  })
  completionSource!: OrderCompletionSource;

  @Prop({ type: [OrderItemSnapshotSchema], default: [] })
  items!: OrderItemSnapshotSubdocument[];

  @Prop({ type: Date, default: null })
  confirmedAt!: Date | null;

  @Prop({ type: Date, default: null })
  shippedAt!: Date | null;

  @Prop({ type: Date, default: null })
  completedAt!: Date | null;

  @Prop({ type: Date, default: null })
  cancelledAt!: Date | null;
}

export const OrderSchema = SchemaFactory.createForClass(OrderModel);

OrderSchema.index({ buyerId: 1, createdAt: -1 });
OrderSchema.index({ shopId: 1, orderStatus: 1, createdAt: -1 });
