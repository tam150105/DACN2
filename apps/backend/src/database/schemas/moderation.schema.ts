import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  ACTIONS,
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  AuditAction,
  AuditTargetType,
  CASE_STATUSES,
  CaseStatus,
  ModerationAction,
  PlatformCampaignBannerDto,
  PlatformCommissionRatesDto,
  PlatformTopSloganDto,
  PlatformUiThemePackDto,
  REASON_CODES,
  ReasonCode,
  TARGET_TYPES,
  TargetType,
} from '../../admin/admin.dto';

@Schema({ collection: 'moderation_cases', timestamps: true })
export class ModerationCaseModel {
  @Prop({ type: String, default: () => randomUUID() }) _id!: string;
  @Prop({ type: String, enum: TARGET_TYPES, required: true }) targetType!: TargetType;
  @Prop({ type: String, required: true }) targetId!: string;
  @Prop({ type: String, required: true, index: true }) shopId!: string;
  @Prop({ type: String, enum: CASE_STATUSES, default: 'OPEN', required: true }) status!: CaseStatus;
  @Prop({ type: String, enum: ['ADMIN', 'AI'], required: true }) source!: 'ADMIN' | 'AI';
  @Prop({ type: String, enum: REASON_CODES, required: true }) reasonCode!: ReasonCode;
  @Prop({ type: String, enum: ACTIONS, default: null }) action!: ModerationAction | null;
  @Prop({ type: Number, default: null }) reviewRevision!: number | null;
  createdAt!: Date;
  updatedAt!: Date;
}

export const ModerationCaseSchema = SchemaFactory.createForClass(ModerationCaseModel);
ModerationCaseSchema.index({ targetType: 1, targetId: 1 }, { unique: true, partialFilterExpression: { status: 'OPEN' } });
ModerationCaseSchema.index({ targetType: 1, targetId: 1, reviewRevision: 1 });
ModerationCaseSchema.index({ status: 1, updatedAt: -1 });

@Schema({ collection: 'moderation_audit_events', versionKey: false, minimize: false })
export class ModerationAuditModel {
  @Prop({ type: String, default: () => randomUUID() }) _id!: string;
  @Prop({ required: true, index: true }) caseId!: string;
  @Prop({ required: true }) actorId!: string;
  @Prop({ type: String, enum: AUDIT_TARGET_TYPES, required: true }) targetType!: AuditTargetType;
  @Prop({ required: true }) targetId!: string;
  @Prop({ type: String, enum: AUDIT_ACTIONS, required: true }) action!: AuditAction;
  @Prop({ type: String, enum: REASON_CODES, required: true }) reasonCode!: ReasonCode;
  @Prop({ type: Date, required: true, index: true }) occurredAt!: Date;
  @Prop({ type: Object, required: true }) before!: Record<string, unknown>;
  @Prop({ type: Object, required: true }) after!: Record<string, unknown>;
}

export const ModerationAuditSchema = SchemaFactory.createForClass(ModerationAuditModel);

export const DEFAULT_CAMPAIGN_BANNER: PlatformCampaignBannerDto = {
  enabled: false,
  badgeText: 'SIÊU HỘI 12.12',
  title: 'Tuần lễ Thời trang & Mỹ phẩm Chính hãng DACN2',
  subtitle: 'Ưu đãi đa gian hàng · Kiểm duyệt review bằng BamiBERT v3 minh bạch.',
  ctaLabel: 'Săn voucher ngay',
  ctaUrl: '/account?tab=vouchers',
  startsAt: null,
  endsAt: null,
};

export const DEFAULT_TOP_SLOGAN: PlatformTopSloganDto = {
  enabled: true,
  text: 'Freeship 100K cho đơn từ 99K, mua ngay không lo phí ship  •  MIXI Chính Hãng 100% — Đổi trả miễn phí 30 ngày  •  Kiểm duyệt đánh giá AI minh bạch',
  linkUrl: '/account?tab=vouchers',
  bgColor: '#eafbf1',
  textColor: '#0a68ff',
  speedSeconds: 26,
};

export const DEFAULT_UI_THEME_PACK: PlatformUiThemePackDto = {
  pack: 'CHRISTMAS_2026',
  snowfallEnabled: true,
};

export const DEFAULT_COMMISSION_RATES: PlatformCommissionRatesDto = {
  FASHION: 8,
  LIPSTICK: 10,
  SKINCARE: 10,
  paymentFeePct: 2,
};

@Schema({ collection: 'platform_settings', timestamps: true })
export class PlatformSettingsModel {
  @Prop({ type: String, default: 'default' }) _id!: string;

  @Prop({ type: Object, default: () => ({ ...DEFAULT_CAMPAIGN_BANNER }) })
  campaignBanner!: PlatformCampaignBannerDto;

  @Prop({ type: Object, default: () => ({ ...DEFAULT_TOP_SLOGAN }) })
  topSlogan!: PlatformTopSloganDto;

  @Prop({ type: Object, default: () => ({ ...DEFAULT_UI_THEME_PACK }) })
  uiThemePack!: PlatformUiThemePackDto;

  @Prop({ type: Object, default: () => ({ ...DEFAULT_COMMISSION_RATES }) })
  commissionRates!: PlatformCommissionRatesDto;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PlatformSettingsSchema = SchemaFactory.createForClass(PlatformSettingsModel);
