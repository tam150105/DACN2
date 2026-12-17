import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CheckoutSessionDocument = HydratedDocument<CheckoutSessionModel>;

export const PAYMENT_METHODS = ['COD', 'VNPAY_SANDBOX', 'SEPAY_SANDBOX'] as const;
export type PaymentMethod = typeof PAYMENT_METHODS[number];
export type PaymentStatus = 'UNPAID' | 'PAID' | 'FAILED';

@Schema({ _id: false })
export class FailedShopCheckoutSubdocument {
  @Prop({ required: true })
  shopId!: string;

  @Prop({ required: true })
  shopName!: string;

  @Prop({ required: true })
  reason!: string;
}

export const FailedShopCheckoutSchema = SchemaFactory.createForClass(
  FailedShopCheckoutSubdocument,
);

/**
 * Multi-shop checkout session with idempotency key & VNPay Sandbox retry support (`D-013`, `D-014`, `D-021`).
 */
@Schema({ collection: 'checkout_sessions', timestamps: true })
export class CheckoutSessionModel {
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, index: true })
  buyerId!: string;

  @Prop({ required: true, unique: true, index: true })
  idempotencyKey!: string;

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

  @Prop({ required: true, min: 0 })
  totalGoodsAmount!: number;

  @Prop({ required: true, min: 0 })
  totalShippingFee!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  totalDiscountAmount!: number;

  @Prop({ required: true, min: 0 })
  totalPayableAmount!: number;

  @Prop({ type: [String], default: [] })
  orderIds!: string[];

  @Prop({ type: [FailedShopCheckoutSchema], default: [] })
  failedShops!: FailedShopCheckoutSubdocument[];

  @Prop({ type: String, default: null, index: true })
  vnpTxnRef!: string | null;

  @Prop({ type: String, default: null })
  vnpTransactionNo!: string | null;

  @Prop({ type: String, default: null })
  sepayTransactionId!: string | null;

  @Prop({ type: String, default: undefined, index: true, sparse: true })
  sepayHandoffDigest?: string;

  @Prop({ type: Date, default: undefined })
  sepayHandoffExpiresAt?: Date;

  @Prop({ type: Date, default: null })
  paidAt!: Date | null;
}

export const CheckoutSessionSchema =
  SchemaFactory.createForClass(CheckoutSessionModel);
