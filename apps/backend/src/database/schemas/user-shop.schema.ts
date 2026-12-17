import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import {
  AddressDto,
  ShopStatus,
  UserAccountStatus,
  UserRole,
} from '../../common/dto/sku-response.dto';
import {
  AutopilotConfigDto,
  SellerShippingChannelsDto,
  ShopVoucherDto,
  StorefrontLayoutDto,
} from '../../common/dto/shop-storefront.dto';

export type UserDocument = HydratedDocument<UserModel>;
export type ShopDocument = HydratedDocument<ShopModel>;

@Schema({ _id: false })
export class AddressSubdocument implements AddressDto {
  @Prop({ trim: true, default: '' })
  recipientName!: string;

  @Prop({ trim: true, default: '' })
  phone!: string;

  @Prop({ required: true, trim: true })
  province!: string;

  @Prop({ trim: true, default: '' })
  district!: string;

  @Prop({ trim: true, default: '' })
  ward!: string;

  @Prop({ trim: true, default: '' })
  streetAddress!: string;

  @Prop({ type: String, default: undefined })
  addressLine?: string;

  @Prop({ type: String, default: undefined })
  fullName?: string;

  @Prop({ type: Number, default: null })
  lat!: number | null;

  @Prop({ type: Number, default: null })
  lng!: number | null;

  @Prop({ type: String, enum: ['HOME', 'OFFICE', 'OTHER'], default: 'HOME' })
  label?: 'HOME' | 'OFFICE' | 'OTHER';

  @Prop({ default: false })
  isDefault!: boolean;
}

export const AddressSchema = SchemaFactory.createForClass(AddressSubdocument);

@Schema({ collection: 'users', timestamps: true })
export class UserModel {
  @Prop({ type: Number, select: false })
  moderationWriteFence?: number;
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, unique: true, trim: true, lowercase: true })
  email!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ required: true, trim: true })
  fullName!: string;

  @Prop({ type: String, default: null })
  phone!: string | null;

  @Prop({ type: String, default: null })
  avatarUrl?: string | null;

  @Prop({ type: String, enum: ['MALE', 'FEMALE', 'OTHER', null], default: null })
  gender?: 'MALE' | 'FEMALE' | 'OTHER' | null;

  @Prop({ type: String, default: null })
  dateOfBirth?: string | null;

  @Prop({
    type: String,
    enum: ['BUYER', 'SELLER', 'ADMIN'],
    default: 'BUYER',
    index: true,
  })
  role!: UserRole;

  @Prop({
    type: String,
    enum: ['ACTIVE', 'BANNED'],
    default: 'ACTIVE',
  })
  status!: UserAccountStatus;

  /**
   * Ready for Sprint 2 multi-shop checkout & simulated shipping fee (`D-015`).
   */
  @Prop({ type: [AddressSchema], default: [] })
  addresses!: AddressSubdocument[];
}

export const UserSchema = SchemaFactory.createForClass(UserModel);

const AutopilotAuditLogSchema = new MongooseSchema({
  timestamp: String,
  action: String,
  reason: String,
}, { _id: false });

const AutopilotConfigSchema = new MongooseSchema<AutopilotConfigDto>({
  tier1AutoThankFiveStar: { type: Boolean, default: false, required: true },
  tier2StagingEnabled: { type: Boolean, default: true, required: true },
  maxAutoRepliesPerHour: {
    type: Number,
    default: 10,
    required: true,
    min: 0,
    validate: Number.isInteger,
  },
  autoFreezePromoOnQualitySpike: { type: Boolean, default: true, required: true },
  recentAuditLogs: { type: [AutopilotAuditLogSchema], default: [] },
}, { _id: false });

@Schema({ collection: 'shops', timestamps: true })
export class ShopModel {
  @Prop({ type: Boolean })
  adminRestricted?: boolean;

  @Prop({ type: String })
  adminRestrictionCaseId?: string | null;

  @Prop({ type: Number, select: false })
  checkoutWriteFence?: number;
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  /**
   * BR-CAT-01: Strictly bound from the authenticated Seller's session ID.
   */
  @Prop({ required: true, unique: true, index: true })
  ownerId!: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ type: String, default: null })
  description!: string | null;

  /**
   * Origin warehouse address for simulated per-shop shipping calculation (`D-015`).
   */
  @Prop({ type: AddressSchema, default: null })
  pickupAddress!: AddressSubdocument | null;

  /**
   * BR-AH-02: Source of truth for AI Harness RAG/Tool to verify real shop promotions
   * and prevent hallucinated sales (e.g. "áo đồng giá 1.000đ").
   */
  @Prop({
    type: String,
    required: true,
    default: 'Hiện không có chương trình giảm giá đặc biệt.',
  })
  policyAndPromotions!: string;

  /**
   * Sprint 4 (`DAC-31` / `D-045`..`D-048`): Storefront branding, shipping channels,
   * vouchers, and Shop Decoration layout (up to 8 blocks).
   */
  @Prop({ type: String, default: null })
  logoUrl!: string | null;

  @Prop({ type: String, default: null })
  coverUrl!: string | null;

  @Prop({ type: String, default: '#111827' })
  themeColor!: string;

  @Prop({ type: String, default: null })
  contactPhone!: string | null;

  @Prop({
    type: Object,
    default: () => ({ standardEnabled: true, expressEnabled: true }),
  })
  shippingChannels!: SellerShippingChannelsDto;

  @Prop({ type: [Object], default: [] })
  vouchers!: ShopVoucherDto[];

  @Prop({ type: Object, default: null })
  storefrontLayout!: StorefrontLayoutDto | null;

  @Prop({ type: AutopilotConfigSchema, default: () => ({}) })
  autopilotConfig?: AutopilotConfigDto;

  @Prop({ type: String, enum: ['NONE', 'MALL', 'PREFERRED'], default: 'NONE' })
  badge?: 'NONE' | 'MALL' | 'PREFERRED';

  @Prop({
    type: String,
    enum: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
    default: 'ACTIVE',
    index: true,
  })
  status!: ShopStatus;
}

export const ShopSchema = SchemaFactory.createForClass(ShopModel);
