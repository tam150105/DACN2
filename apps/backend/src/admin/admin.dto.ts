export const TARGET_TYPES = ['SHOP', 'PRODUCT', 'REVIEW'] as const;
export type TargetType = typeof TARGET_TYPES[number];
export const AUDIT_TARGET_TYPES = [
  'SHOP',
  'PRODUCT',
  'REVIEW',
  'USER',
  'CATEGORY',
  'PLATFORM',
  'CAMPAIGN',
  'PLATFORM_VOUCHER',
] as const;
export type AuditTargetType = typeof AUDIT_TARGET_TYPES[number];
export const CASE_STATUSES = ['OPEN', 'RESOLVED'] as const;
export type CaseStatus = typeof CASE_STATUSES[number];
export const ACTIONS = ['WARN', 'RESTRICT', 'RESTORE_SALE', 'CLEAR_FLAG', 'HIDE_REVIEW', 'RESTORE_REVIEW'] as const;
export type ModerationAction = typeof ACTIONS[number];
export const AUDIT_ACTIONS = [
  ...ACTIONS,
  'OPEN_CASE',
  'UPDATE_SHOP_BADGE',
  'BAN_USER',
  'UNBAN_USER',
  'UPDATE_CATEGORY',
  'UPDATE_CAMPAIGN_BANNER',
  'UPDATE_TOP_SLOGAN',
  'UPDATE_UI_THEME_PACK',
  'UPDATE_COMMISSION',
  'CREATE_CAMPAIGN',
  'UPDATE_CAMPAIGN',
  'REVIEW_CAMPAIGN_ITEM',
  'CREATE_PLATFORM_VOUCHER',
  'UPDATE_PLATFORM_VOUCHER',
] as const;
export type AuditAction = typeof AUDIT_ACTIONS[number];

export const SHOP_BADGES = ['NONE', 'MALL', 'PREFERRED'] as const;
export type ShopBadgeType = typeof SHOP_BADGES[number];

export const REASON_CODES = [
  'POLICY_VIOLATION', 'QUALITY_ISSUE', 'MISLEADING_LISTING', 'REVIEW_SPAM', 'ABUSIVE_CONTENT',
  'FALSE_POSITIVE', 'ISSUE_RESOLVED',
] as const;
export type ReasonCode = typeof REASON_CODES[number];

export interface PlatformCampaignBannerDto {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaUrl: string;
  startsAt?: string | null;
  endsAt?: string | null;
}

export interface PlatformTopSloganDto {
  enabled: boolean;
  text: string;
  linkUrl: string;
  bgColor: string;
  textColor: string;
  speedSeconds: number;
}

export type UiThemePackMode = 'META_2026' | 'CHRISTMAS_2026';

export interface PlatformUiThemePackDto {
  pack: UiThemePackMode;
  snowfallEnabled: boolean;
}

export interface PlatformCommissionRatesDto {
  FASHION: number;
  LIPSTICK: number;
  SKINCARE: number;
  paymentFeePct: number;
}

export interface OpenCaseDto {
  targetType: TargetType;
  targetId: string;
  reasonCode: ReasonCode;
}

export interface DecideCaseDto {
  action: ModerationAction;
  reasonCode: ReasonCode;
  expectedRevision?: number;
}

export interface SellerCaseNotificationDto {
  id: string;
  targetType: TargetType;
  targetId: string;
  status: CaseStatus;
  reasonCode: ReasonCode;
  action: ModerationAction | null;
  updatedAt: Date;
}

export interface AdminCaseDto extends SellerCaseNotificationDto {
  shopId: string;
  source: 'ADMIN' | 'AI';
  reviewRevision: number | null;
  createdAt: Date;
}

export interface AuditEventDto {
  id: string;
  caseId: string;
  actorId: string;
  targetType: AuditTargetType;
  targetId: string;
  targetName?: string | null;
  shopName?: string | null;
  action: AuditAction;
  reasonCode: ReasonCode;
  occurredAt: Date;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}
