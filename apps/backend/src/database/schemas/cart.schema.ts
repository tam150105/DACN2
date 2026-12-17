import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CartDocument = HydratedDocument<CartModel>;

@Schema({ _id: false })
export class CartItemSubdocument {
  @Prop({ required: true })
  productId!: string;

  @Prop({ required: true })
  variantId!: string;

  @Prop({ required: true })
  shopId!: string;

  @Prop({ required: true, min: 1, default: 1 })
  quantity!: number;

  @Prop({ required: true, default: true })
  selected!: boolean;
}

export const CartItemSchema = SchemaFactory.createForClass(CartItemSubdocument);

/**
 * Shared multi-shop cart synced across Website and Mobile App (`D-026`, `BR-OR-08`).
 */
@Schema({ collection: 'carts', timestamps: true })
export class CartModel {
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, unique: true, index: true })
  buyerId!: string;

  @Prop({ type: [CartItemSchema], default: [] })
  items!: CartItemSubdocument[];
}

export const CartSchema = SchemaFactory.createForClass(CartModel);
