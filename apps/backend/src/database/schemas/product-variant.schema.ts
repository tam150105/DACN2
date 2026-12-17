import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import {
  ProductCategory,
  ProductReviewAiDigestDto,
  ProductReviewSummaryDto,
  SkuShieldDto,
  SkuShieldStatus,
  TargetGender,
  WilsonAspectScoreDto,
} from '../../common/dto/sku-response.dto';

export type ProductDocument = HydratedDocument<ProductModel>;

@Schema({ _id: false })
export class SkuShieldSubdocument implements SkuShieldDto {
  @Prop({ type: String, required: true, enum: ['SAFE', 'WARNING'] })
  status!: SkuShieldStatus;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, required: true })
  message!: string;

  @Prop({ type: String, required: true })
  affectedAspect!: string;

  @Prop({ type: Number, required: true, min: 0, default: 0 })
  negativeCount!: number;

  @Prop({ type: Number, required: true, min: 0, default: 0 })
  positiveCount!: number;
}

export const SkuShieldSchema = SchemaFactory.createForClass(SkuShieldSubdocument);

@Schema({ _id: false })
export class ProductVariantSubdocument {
  @Prop({ type: String, default: () => randomUUID() })
  id!: string;

  @Prop({ required: true, trim: true })
  skuCode!: string;

  @Prop({ type: Object, default: {} })
  attributes!: Record<string, string>;

  @Prop({ required: true, min: 1 })
  sellingPrice!: number;

  @Prop({ required: true, min: 0, default: 0 })
  stock!: number;

  @Prop({ type: String })
  batchCode?: string | null;

  @Prop({ type: String })
  expiryDate?: string | null;

  @Prop({ required: true, default: 1 })
  version!: number;
}

export const ProductVariantSchema = SchemaFactory.createForClass(
  ProductVariantSubdocument,
);

@Schema({ _id: false })
export class ProductReviewSummarySubdocument implements ProductReviewSummaryDto {
  @Prop({ default: 0, min: 0 })
  reviewCount!: number;

  @Prop({ default: 0, min: 0, max: 5 })
  avgRating!: number;

  @Prop({ type: Object, default: {} })
  aspectScores!: Record<
    string,
    { positive: number; neutral: number; negative: number }
  >;

  @Prop({ default: 0, min: 0 })
  verifiedReviewCount!: number;

  @Prop({ default: 0, min: 0 })
  suspiciousReviewCount!: number;

  @Prop({ default: 0, min: 0, max: 5 })
  rawAvgRating!: number;

  @Prop({ default: 0, min: 0, max: 5 })
  trustWeightedRating!: number;

  @Prop({ default: 100, min: 0, max: 100 })
  trustScorePercent!: number;

  @Prop({ type: Object, default: {} })
  wilsonAspectScores!: Record<string, WilsonAspectScoreDto>;

  @Prop({ type: String, default: null })
  skuShieldHint!: string | null;

  @Prop({ type: SkuShieldSchema, default: null })
  skuShield!: SkuShieldSubdocument | null;

  @Prop({ type: Object, default: null })
  aiDigest?: ProductReviewAiDigestDto | null;

  @Prop({ type: Date, default: null })
  updatedAt!: Date | null;
}

export const ProductReviewSummarySchema = SchemaFactory.createForClass(
  ProductReviewSummarySubdocument,
);

@Schema({ collection: 'products', timestamps: true })
export class ProductModel {
  @Prop({ type: Boolean })
  adminRestricted?: boolean;

  @Prop({ type: String })
  adminRestrictionCaseId?: string | null;
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, index: true })
  shopId!: string;

  @Prop({ required: true })
  shopName!: string;

  @Prop({
    type: String,
    required: true,
    enum: ['FASHION', 'LIPSTICK', 'SKINCARE'],
    index: true,
  })
  category!: ProductCategory;

  /**
   * Shopee-style hierarchical taxonomy fields (`Thời Trang Nam` / `Thời Trang Nữ` / `Unisex`
   * + 2nd-level subcategory + 3-level breadcrumb path). Kept alongside `category` so AI BamiBERT v3
   * domain routing remains 100% backward-compatible.
   */
  @Prop({
    type: String,
    enum: ['MALE', 'FEMALE', 'UNISEX'],
    default: 'UNISEX',
    index: true,
  })
  targetGender?: TargetGender;

  @Prop({ type: String, trim: true, default: null, index: true })
  subCategory?: string | null;

  @Prop({ type: [String], default: [] })
  categoryPath?: string[];

  @Prop({ type: String, trim: true, default: null })
  brand?: string | null;

  @Prop({ required: true, trim: true, maxlength: 200 })
  name!: string;

  @Prop({ required: true })
  description!: string;

  @Prop({
    type: [
      {
        _id: false,
        name: { type: String, required: true, trim: true },
        value: { type: String, required: true, trim: true },
      },
    ],
    default: [],
  })
  specifications?: Array<{ name: string; value: string }>;

  @Prop({ type: String })
  verifiedCareOrSizeGuide?: string | null;

  @Prop({ type: [String], default: [] })
  images!: string[];

  /**
   * Unit weight in grams for per-shop simulated shipping fee (`D-015`, `D-039`).
   */
  @Prop({ default: 200, min: 1 })
  weightGrams!: number;

  /**
   * Optional parcel dimensions in cm for Shopee/TikTok volumetric weight (L*W*H/6000).
   */
  @Prop({ type: Object, default: null })
  dimensionsCm!: { length: number; width: number; height: number } | null;

  @Prop({
    type: String,
    required: true,
    default: 'Hiện không có chương trình giảm giá đặc biệt.',
  })
  policyAndPromotions!: string;

  @Prop({
    type: String,
    enum: ['ACTIVE', 'INACTIVE'],
    default: 'ACTIVE',
    index: true,
  })
  status!: 'ACTIVE' | 'INACTIVE';

  @Prop({ required: true, default: 1 })
  version!: number;

  /**
   * Aggregated BamiBERT 17-head ABSA & rating cache (`PB-05`, `PB-14`).
   */
  @Prop({
    type: ProductReviewSummarySchema,
    default: () => ({ reviewCount: 0, avgRating: 0, aspectScores: {} }),
  })
  reviewSummary!: ProductReviewSummarySubdocument;

  @Prop({ type: [ProductVariantSchema], default: [] })
  variants!: ProductVariantSubdocument[];

  /**
   * 512-d L2-normalized CLIP visual embedding for MongoDB Atlas `$vectorSearch` (`D-041`, `D-042`).
   * Strictly `select: false` so it never leaks in public catalog or visual-search payloads.
   */
  @Prop({ type: [Number], default: undefined, select: false })
  visualEmbedding?: number[];

  @Prop({ type: String, default: undefined, select: false })
  visualEmbeddingModel?: string;
}

export const ProductSchema = SchemaFactory.createForClass(ProductModel);

// T006: Enforce unique skuCode within the same shop
ProductSchema.index({ shopId: 1, 'variants.skuCode': 1 }, { unique: true, sparse: true });
ProductSchema.index({ category: 1, targetGender: 1, subCategory: 1 });
