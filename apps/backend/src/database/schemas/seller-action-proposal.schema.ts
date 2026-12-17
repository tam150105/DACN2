import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  HydratedDocument,
  InferSchemaType,
  Schema as MongooseSchema,
} from 'mongoose';
import {
  SEASON_KEYS,
  SEASONAL_ORNAMENT_STYLES,
  SeasonKey,
  SeasonalCampaignShowcaseDto,
} from '../../common/dto/shop-storefront.dto';

const PROPOSAL_TYPES = [
  'SEASONAL_PLAYBOOK',
  'LISTING_DOCTOR_PATCH',
  'INVENTORY_RESTOCK',
  'SMART_BUNDLE',
  'CRISIS_REPLY_BATCH',
] as const;
const PROPOSAL_STATUSES = [
  'PENDING', 'APPROVED', 'ROLLED_BACK', 'REJECTED', 'AUTO_STOPPED',
] as const;
const CONFIDENCE_LEVELS = ['HIGH', 'MEDIUM', 'LOW'] as const;
const OPTION_KEYS = ['OPTION_A_MARGIN', 'OPTION_B_VELOCITY'] as const;

const StrategyOptionSchema = new MongooseSchema({
  key: { type: String, enum: OPTION_KEYS, required: true },
  label: { type: String, required: true },
  voucherCode: { type: String, required: true },
  discountType: { type: String, enum: ['PERCENT', 'FIXED'] as const, required: true },
  discountValue: { type: Number, required: true, max: 30 },
  maxDiscountVnd: Number,
  minOrderValue: { type: Number, required: true },
  projectedUnitsCleared: { type: Number, required: true, validate: Number.isInteger },
  projectedCashRecoveredVnd: { type: Number, required: true },
  marginPreservedPercent: { type: Number, required: true },
}, { _id: false });

const TargetProductSchema = new MongooseSchema({
  productId: { type: String, required: true },
  productName: String,
  role: { type: String, enum: ['MAIN_OVERSTOCK', 'AOV_BOOSTER'] as const },
  eligibleSkus: { type: [String], default: undefined },
  excludedLowStockSkus: { type: [String], default: undefined },
  proposedSeoTitle: String,
  proposedDescriptionPatch: String,
  proposedCareOrSizeGuide: String,
}, { _id: false });

const BrandHarmonyPaletteSchema = new MongooseSchema({
  accentColor: String,
  surfaceTint: String,
  borderTone: String,
  badgeLabel: String,
  ornamentStyle: { type: String, enum: SEASONAL_ORNAMENT_STYLES },
}, { _id: false });

const SeasonalShowcaseSchema = new MongooseSchema<SeasonalCampaignShowcaseDto>({
  seasonKey: { type: String, enum: SEASON_KEYS, required: true },
  customSeasonLabel: String,
  campaignTitle: { type: String, required: true },
  campaignSubtitle: { type: String, required: true },
  brandHarmonyPalette: { type: BrandHarmonyPaletteSchema, required: true },
  mainProductIds: { type: [String], required: true, default: undefined },
  boosterProductIds: { type: [String], required: true, default: undefined },
  voucherCode: { type: String, default: '' },
  countdownEndsAt: String,
}, { _id: false });

const StopLossRuleSchema = new MongooseSchema({
  minRemainingStockThreshold: {
    type: Number, required: true, default: 10, validate: Number.isInteger,
  },
  maxTotalDiscountBudgetVnd: { type: Number, required: true, default: 2_000_000 },
  currentDiscountSpentVnd: { type: Number, required: true, default: 0 },
  startsAt: String,
  endsAt: String,
  autoFreezeOnQualitySpike: { type: Boolean, default: true },
}, { _id: false });

const ProposalStepSchema = new MongooseSchema({
  stepKey: { type: String, required: true },
  title: { type: String, required: true },
  detail: { type: String, required: true },
  enabled: { type: Boolean, required: true },
}, { _id: false });

const SampleReviewSchema = new MongooseSchema({
  reviewId: String,
  rating: { type: Number, validate: Number.isInteger },
  excerpt: String,
}, { _id: false });

const WebSourceSchema = new MongooseSchema({
  title: String,
  url: String,
}, { _id: false });

const EvidenceXraySchema = new MongooseSchema({
  ordersAnalyzed: { type: Number, required: true, validate: Number.isInteger },
  reviewsAnalyzed: { type: Number, required: true, validate: Number.isInteger },
  keyMetrics: { type: [String], required: true, default: undefined },
  sampleReviews: { type: [SampleReviewSchema], required: true, default: undefined },
  webSources: { type: [WebSourceSchema], required: true, default: undefined },
}, { _id: false });

export interface ActionSnapshot {
  entityType: 'PRODUCT' | 'VOUCHER' | 'STOREFRONT_BLOCK';
  entityId: string;
  // Null records that the action created the entity and rollback should remove it.
  before: Record<string, unknown> | null;
}

const ActionSnapshotSchema = new MongooseSchema<ActionSnapshot>({
  entityType: { type: String, enum: ['PRODUCT', 'VOUCHER', 'STOREFRONT_BLOCK'], required: true },
  entityId: { type: String, required: true },
  before: { type: MongooseSchema.Types.Mixed },
}, { _id: false });

const PostActionMetricsSchema = new MongooseSchema({
  healthScoreBefore: Number,
  healthScoreAfter: Number,
  unitsSoldBefore7d: { type: Number, validate: Number.isInteger },
  unitsSoldAfter7d: { type: Number, validate: Number.isInteger },
  negativeRateBeforePercent: Number,
  negativeRateAfterPercent: Number,
}, { _id: false });

export type SellerActionProposalDocument = HydratedDocument<SellerActionProposalModel>;

@Schema({ collection: 'seller_action_proposals', timestamps: true, minimize: false })
export class SellerActionProposalModel {
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ type: String, required: true })
  shopId!: string;

  @Prop({ type: String, enum: PROPOSAL_TYPES, required: true })
  type!: (typeof PROPOSAL_TYPES)[number];

  @Prop({ type: String, enum: PROPOSAL_STATUSES, required: true, default: 'PENDING' })
  status!: (typeof PROPOSAL_STATUSES)[number];

  @Prop({ type: String, enum: SEASON_KEYS })
  seasonKey?: SeasonKey;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, required: true })
  summary!: string;

  @Prop({ type: Number, required: true })
  estimatedImpactVnd!: number;

  @Prop({ type: String, enum: CONFIDENCE_LEVELS, required: true })
  confidenceLevel!: (typeof CONFIDENCE_LEVELS)[number];

  @Prop({ type: Boolean, required: true })
  touchesHardSpecs!: boolean;

  @Prop({ type: String })
  hardSpecWarning?: string | null;

  @Prop({ type: [String], default: undefined })
  preFlightConflicts?: string[];

  @Prop({ type: [StrategyOptionSchema], default: undefined })
  strategyOptions?: InferSchemaType<typeof StrategyOptionSchema>[];

  @Prop({ type: String })
  selectedOptionKey?: string | null;

  @Prop({ type: [TargetProductSchema], default: undefined })
  targetProducts?: InferSchemaType<typeof TargetProductSchema>[];

  @Prop({ type: SeasonalShowcaseSchema })
  seasonalShowcase?: SeasonalCampaignShowcaseDto;

  @Prop({ type: StopLossRuleSchema })
  stopLossRule?: InferSchemaType<typeof StopLossRuleSchema>;

  @Prop({ type: [ProposalStepSchema], required: true, default: undefined })
  steps!: InferSchemaType<typeof ProposalStepSchema>[];

  @Prop({ type: EvidenceXraySchema, required: true })
  evidenceXray!: Omit<InferSchemaType<typeof EvidenceXraySchema>, 'sampleReviews' | 'webSources'> & {
    sampleReviews: InferSchemaType<typeof SampleReviewSchema>[];
    webSources: InferSchemaType<typeof WebSourceSchema>[];
  };

  @Prop({ type: [ActionSnapshotSchema], default: [] })
  snapshotsBefore!: ActionSnapshot[];

  @Prop({ type: PostActionMetricsSchema })
  postActionMetrics?: InferSchemaType<typeof PostActionMetricsSchema> | null;

  @Prop({ type: Date })
  approvedAt?: Date | null;

  @Prop({ type: Date })
  rolledBackAt?: Date | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export const SellerActionProposalSchema = SchemaFactory.createForClass(
  SellerActionProposalModel,
);
SellerActionProposalSchema.index({ shopId: 1, createdAt: -1 });
