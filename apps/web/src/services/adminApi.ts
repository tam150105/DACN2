import { ProductCategory } from './catalogApi';
import { AuthSession } from './sellerApi';
import type { PaymentMethod } from './orderApi';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';

export const ADMIN_SESSION_STORAGE_KEY = 'dacn2_admin_session_v1';

export const TARGET_TYPES = ['SHOP', 'PRODUCT', 'REVIEW'] as const;
export type TargetType = (typeof TARGET_TYPES)[number];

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
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

export const CASE_STATUSES = ['OPEN', 'RESOLVED'] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const SHOP_BADGES = ['NONE', 'MALL', 'PREFERRED'] as const;
export type ShopBadgeType = (typeof SHOP_BADGES)[number];

export const MODERATION_ACTIONS = [
  'WARN',
  'RESTRICT',
  'RESTORE_SALE',
  'CLEAR_FLAG',
  'HIDE_REVIEW',
  'RESTORE_REVIEW',
] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];
export type AuditAction =
  | ModerationAction
  | 'OPEN_CASE'
  | 'UPDATE_SHOP_BADGE'
  | 'BAN_USER'
  | 'UNBAN_USER'
  | 'UPDATE_CATEGORY'
  | 'UPDATE_CAMPAIGN_BANNER'
  | 'UPDATE_COMMISSION'
  | 'CREATE_CAMPAIGN'
  | 'UPDATE_CAMPAIGN'
  | 'REVIEW_CAMPAIGN_ITEM'
  | 'CREATE_PLATFORM_VOUCHER'
  | 'UPDATE_PLATFORM_VOUCHER';

export const REASON_CODES = [
  'POLICY_VIOLATION',
  'QUALITY_ISSUE',
  'MISLEADING_LISTING',
  'REVIEW_SPAM',
  'ABUSIVE_CONTENT',
  'FALSE_POSITIVE',
  'ISSUE_RESOLVED',
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export const TARGET_TYPE_LABELS_VI: Record<AuditTargetType, string> = {
  SHOP: 'Gian hàng',
  PRODUCT: 'Sản phẩm',
  REVIEW: 'Đánh giá',
  USER: 'Người dùng',
  CATEGORY: 'Danh mục',
  PLATFORM: 'Cấu hình sàn',
  CAMPAIGN: 'Chiến dịch Sàn',
  PLATFORM_VOUCHER: 'Voucher Toàn Sàn',
};

export const SHOP_BADGE_LABELS_VI: Record<ShopBadgeType, string> = {
  NONE: 'Shop thường',
  MALL: 'Shop Mall',
  PREFERRED: 'Shop Yêu thích',
};

export const CASE_STATUS_LABELS_VI: Record<CaseStatus, string> = {
  OPEN: 'Chờ xử lý',
  RESOLVED: 'Đã xử lý',
};

export const ACTION_LABELS_VI: Record<AuditAction, string> = {
  OPEN_CASE: 'Mở hồ sơ',
  WARN: 'Gửi nhắc nhở',
  RESTRICT: 'Tạm gỡ / Hạn chế bán',
  RESTORE_SALE: 'Mở bán lại',
  CLEAR_FLAG: 'Gỡ cờ AI nghi vấn',
  HIDE_REVIEW: 'Ẩn đánh giá công khai',
  RESTORE_REVIEW: 'Khôi phục đánh giá',
  UPDATE_SHOP_BADGE: 'Cập nhật huy hiệu Shop',
  BAN_USER: 'Khóa tài khoản',
  UNBAN_USER: 'Mở khóa tài khoản',
  UPDATE_CATEGORY: 'Cập nhật danh mục',
  UPDATE_CAMPAIGN_BANNER: 'Cập nhật Banner Chiến dịch',
  UPDATE_COMMISSION: 'Cập nhật phí Hoa hồng sàn',
  CREATE_CAMPAIGN: 'Tạo Chiến dịch Sàn mới',
  UPDATE_CAMPAIGN: 'Cập nhật Chiến dịch Sàn',
  REVIEW_CAMPAIGN_ITEM: 'Duyệt SP tham gia Chiến dịch',
  CREATE_PLATFORM_VOUCHER: 'Phát hành Voucher Toàn Sàn',
  UPDATE_PLATFORM_VOUCHER: 'Cập nhật Voucher Toàn Sàn',
};

export const REASON_CODE_LABELS_VI: Record<ReasonCode, string> = {
  POLICY_VIOLATION: 'Vi phạm chính sách sàn',
  QUALITY_ISSUE: 'Cảnh báo chất lượng / kích ứng',
  MISLEADING_LISTING: 'Mô tả hoặc hình ảnh gây hiểu nhầm',
  REVIEW_SPAM: 'Đánh giá seeding / spam có dấu hiệu thao túng',
  ABUSIVE_CONTENT: 'Ngôn từ công kích / vi phạm chuẩn mực',
  FALSE_POSITIVE: 'Cảnh báo nhầm (review hợp lệ)',
  ISSUE_RESOLVED: 'Đã khắc phục xong vấn đề',
};

export const ADMIN_CATEGORY_LABELS_VI: Record<ProductCategory, string> = {
  FASHION: 'Thời trang',
  LIPSTICK: 'Son môi',
  SKINCARE: 'Chăm sóc da (Skincare)',
};

export interface AdminCaseDto {
  id: string;
  targetType: TargetType;
  targetId: string;
  status: CaseStatus;
  reasonCode: ReasonCode;
  action: ModerationAction | null;
  updatedAt: string;
  shopId: string;
  source: 'ADMIN' | 'AI';
  reviewRevision: number | null;
  createdAt: string;
}

export interface ReviewAspectEvidenceDto {
  aspect: string;
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
  confidence?: number | null;
}

export interface ReviewPurchaseEvidenceDto {
  source: string | null;
  verification: 'VERIFIED' | 'IMPORTED' | 'SEEDED' | 'UNVERIFIED';
  orderStatus: string | null;
}

export interface ReviewTrustSignalsEvidenceDto {
  spamProb?: number;
  maxSimilarity?: number;
  isHollowPraise?: boolean;
  sentimentRatingMismatch?: boolean;
  minutesFromDeliveryToReview?: number | null;
  isBurstReview?: boolean;
  recentReviewCountLast15m?: number;
}

export interface ReviewEvidenceDto {
  productId: string;
  content: string;
  rating: number;
  revision: number;
  currentRevision?: number;
  historical?: boolean;
  source?: string;
  queueTier?: string | null;
  priority?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  suspicionScore?: number | null;
  purchase?: ReviewPurchaseEvidenceDto | null;
  modelVersion?: string | null;
  aiSummary?: {
    analysisId?: string | null;
    status?: 'PENDING' | 'COMPLETED' | 'FAILED' | 'UNAVAILABLE';
    modelVersion?: string | null;
    aspects?: ReviewAspectEvidenceDto[];
    credibilityWeight?: number | null;
    isSuspicious?: boolean | null;
    suspicionReasons?: string[];
  } | null;
  trustSignals?: ReviewTrustSignalsEvidenceDto | null;
  moderation?: {
    action?: ModerationAction;
    revision?: number;
    clearedFlag?: boolean;
    hiddenByCaseId?: string | null;
  } | null;
  isHiddenByAdmin: boolean;
}

export interface SaleTargetEvidenceDto {
  name: string;
  sellerStatus: string;
  adminRestricted: boolean;
}

export interface AdminCaseDetailDto extends AdminCaseDto {
  evidence: ReviewEvidenceDto | SaleTargetEvidenceDto | null;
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
  occurredAt: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export interface AdminPulseBucketDto {
  sampleCount: number;
  insufficientData: boolean;
  aiFlaggedCount: number;
  reviewedCount: number;
  unresolvedFlagCount: number;
}

export interface AdminPulseDailyDto extends AdminPulseBucketDto {
  from: string;
  to: string;
}

export interface AdminPulseCategoryDto extends AdminPulseBucketDto {
  category: ProductCategory;
  daily: AdminPulseDailyDto[];
}

export interface AdminPulseWarningDto {
  targetType: TargetType;
  targetId: string;
  flaggedSampleCount: number;
}

export interface AdminPulseDto {
  days: number;
  from: string;
  to: string;
  sampleCount: number;
  byCategory: AdminPulseCategoryDto[];
  topCases: AdminCaseDto[];
  warnings: AdminPulseWarningDto[];
}

export interface OpenCaseRequestDto {
  targetType: TargetType;
  targetId: string;
  reasonCode: ReasonCode;
}

export interface DecideCaseRequestDto {
  action: ModerationAction;
  reasonCode: ReasonCode;
  expectedRevision?: number;
}

export class AdminApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

export function isAdminEndpointUnavailableError(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  return (
    status === 404 ||
    status === 501 ||
    status === 502 ||
    status === 503 ||
    (err instanceof TypeError && /fetch/i.test(err.message))
  );
}

export function loadAdminSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.accessToken || parsed?.user?.role !== 'ADMIN') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAdminSession(session: AuthSession | null): void {
  if (!session) {
    window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(session));
}

export interface NonAdminSessionHint {
  role: 'BUYER' | 'SELLER';
  fullName: string;
  email: string;
}

/**
 * Detects an active Buyer or Seller session on the same browser so `/admin`
 * immediately surfaces the RBAC non-privileged access state before falling back to login.
 */
export function detectNonAdminActiveSession(): NonAdminSessionHint | null {
  const keys = ['dacn2_seller_session', 'dacn2_buyer_session'] as const;
  for (const key of keys) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as AuthSession;
      const role = parsed?.user?.role;
      if (parsed?.accessToken && (role === 'SELLER' || role === 'BUYER')) {
        return {
          role,
          fullName: parsed.user.fullName || role,
          email: parsed.user.email || '',
        };
      }
    } catch {
      continue;
    }
  }
  return null;
}

const PII_FIELD_KEYS = new Set([
  'buyerId',
  'buyerEmail',
  'buyerPhone',
  'buyerName',
  'buyerDisplayName',
  'email',
  'phone',
  'fullName',
  'address',
  'shippingAddress',
]);

/**
 * Strips raw Buyer identity/PII before rendering review evidence or audit payloads in Admin UI (BR-CAT-02).
 */
export function sanitizeAdminObject(
  input: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {};
  const next: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input)) {
    if (PII_FIELD_KEYS.has(key)) continue;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      next[key] = sanitizeAdminObject(val as Record<string, unknown>);
    } else {
      next[key] = val;
    }
  }
  return next;
}

export function sanitizeReviewEvidence(
  raw: Record<string, unknown>,
): ReviewEvidenceDto {
  const cleaned = sanitizeAdminObject(raw);
  const rawAnalysis =
    cleaned.analysis && typeof cleaned.analysis === 'object'
      ? (cleaned.analysis as Record<string, unknown>)
      : null;
  const rawPurchase =
    cleaned.purchase && typeof cleaned.purchase === 'object'
      ? (cleaned.purchase as Record<string, unknown>)
      : null;
  const legacyAiSummary =
    cleaned.aiSummary && typeof cleaned.aiSummary === 'object'
      ? (cleaned.aiSummary as NonNullable<ReviewEvidenceDto['aiSummary']>)
      : null;

  const priority =
    cleaned.priority === 'HIGH' ||
    cleaned.priority === 'MEDIUM' ||
    cleaned.priority === 'LOW'
      ? cleaned.priority
      : null;
  const suspicionScore =
    rawAnalysis && typeof rawAnalysis.suspicionScore === 'number'
      ? rawAnalysis.suspicionScore
      : null;

  const purchase: ReviewPurchaseEvidenceDto | null = rawPurchase
    ? {
        source: typeof rawPurchase.source === 'string' ? rawPurchase.source : null,
        verification:
          rawPurchase.verification === 'VERIFIED' ||
          rawPurchase.verification === 'IMPORTED' ||
          rawPurchase.verification === 'SEEDED' ||
          rawPurchase.verification === 'UNVERIFIED'
            ? rawPurchase.verification
            : 'UNVERIFIED',
        orderStatus:
          typeof rawPurchase.orderStatus === 'string'
            ? rawPurchase.orderStatus
            : null,
      }
    : null;

  const credibilityWeight =
    typeof cleaned.credibilityWeight === 'number'
      ? cleaned.credibilityWeight
      : typeof legacyAiSummary?.credibilityWeight === 'number'
        ? legacyAiSummary.credibilityWeight
        : null;

  // Bridge DAC-55 `analysis` shape into `aiSummary` while preserving legacy fallback
  const aiSummary: ReviewEvidenceDto['aiSummary'] = rawAnalysis
    ? {
        status:
          rawAnalysis.status === 'PENDING' ||
          rawAnalysis.status === 'COMPLETED' ||
          rawAnalysis.status === 'FAILED' ||
          rawAnalysis.status === 'UNAVAILABLE'
            ? rawAnalysis.status
            : 'UNAVAILABLE',
        modelVersion:
          typeof rawAnalysis.modelVersion === 'string'
            ? rawAnalysis.modelVersion
            : null,
        isSuspicious:
          typeof rawAnalysis.isSuspicious === 'boolean'
            ? rawAnalysis.isSuspicious
            : null,
        suspicionReasons: Array.isArray(rawAnalysis.suspicionReasons)
          ? rawAnalysis.suspicionReasons.filter(
              (r): r is string => typeof r === 'string',
            )
          : [],
        aspects: Array.isArray(rawAnalysis.aspects)
          ? (rawAnalysis.aspects as ReviewAspectEvidenceDto[])
          : [],
        credibilityWeight,
      }
    : legacyAiSummary;

  const rawTrustSignals =
    cleaned.trustSignals && typeof cleaned.trustSignals === 'object'
      ? (cleaned.trustSignals as ReviewTrustSignalsEvidenceDto)
      : suspicionScore !== null
        ? { spamProb: suspicionScore / 100 }
        : null;

  return {
    productId: String(cleaned.productId ?? ''),
    content: String(cleaned.content ?? ''),
    rating: Number(cleaned.rating ?? 0),
    revision: Number(cleaned.revision ?? 1),
    currentRevision:
      typeof cleaned.currentRevision === 'number'
        ? cleaned.currentRevision
        : undefined,
    historical: cleaned.historical === true,
    source:
      typeof cleaned.source === 'string'
        ? cleaned.source
        : purchase?.source ?? undefined,
    priority,
    queueTier:
      typeof cleaned.queueTier === 'string'
        ? cleaned.queueTier
        : priority ?? undefined,
    suspicionScore,
    purchase,
    modelVersion:
      typeof cleaned.modelVersion === 'string'
        ? cleaned.modelVersion
        : aiSummary?.modelVersion ?? null,
    aiSummary,
    trustSignals: rawTrustSignals,
    moderation:
      cleaned.moderation && typeof cleaned.moderation === 'object'
        ? (cleaned.moderation as ReviewEvidenceDto['moderation'])
        : null,
    isHiddenByAdmin: cleaned.isHiddenByAdmin === true,
  };
}

export function isReviewEvidence(
  targetType: TargetType,
  evidence: AdminCaseDetailDto['evidence'],
): evidence is ReviewEvidenceDto {
  return targetType === 'REVIEW' && evidence !== null;
}

export function isSaleTargetEvidence(
  targetType: TargetType,
  evidence: AdminCaseDetailDto['evidence'],
): evidence is SaleTargetEvidenceDto {
  return (targetType === 'SHOP' || targetType === 'PRODUCT') && evidence !== null;
}

export function getAllowedActionsForCase(
  detail: AdminCaseDetailDto,
): ModerationAction[] {
  if (detail.targetType === 'REVIEW') {
    if (detail.status === 'RESOLVED') {
      return detail.action === 'HIDE_REVIEW' ? ['RESTORE_REVIEW'] : [];
    }
    const ev = isReviewEvidence(detail.targetType, detail.evidence)
      ? detail.evidence
      : null;
    if (!ev) return ['CLEAR_FLAG', 'HIDE_REVIEW'];
    const actions: ModerationAction[] = [];
    const suspicious = ev.aiSummary?.isSuspicious === true;
    const cleared = ev.moderation?.clearedFlag === true;
    if (suspicious && !cleared) actions.push('CLEAR_FLAG');
    if (!ev.isHiddenByAdmin) {
      actions.push('HIDE_REVIEW');
    } else {
      actions.push('RESTORE_REVIEW');
    }
    return actions;
  }

  if (detail.status === 'RESOLVED') {
    return detail.action === 'RESTRICT' ? ['RESTORE_SALE'] : [];
  }
  const sale = isSaleTargetEvidence(detail.targetType, detail.evidence)
    ? detail.evidence
    : null;
  const actions: ModerationAction[] = ['WARN'];
  if (!sale || !sale.adminRestricted) {
    actions.push('RESTRICT');
  } else {
    actions.push('RESTORE_SALE');
  }
  return actions;
}

async function requestAdminJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const body = (await res.json().catch(() => ({}))) as {
    message?: string | string[];
  };
  if (!res.ok) {
    const msg =
      (Array.isArray(body?.message)
        ? body.message.join(', ')
        : body?.message) || `Lỗi HTTP ${res.status}`;
    throw new AdminApiError(msg, res.status);
  }
  return body as T;
}

export async function loginAdminAccount(
  email: string,
  password: string,
): Promise<AuthSession> {
  const session = await requestAdminJson<AuthSession>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password }),
  });
  if (session.user?.role !== 'ADMIN') {
    throw new AdminApiError(
      'Tài khoản này không có quyền Quản trị viên (ADMIN). Chỉ vai trò ADMIN mới truy cập được /admin.',
      403,
    );
  }
  return session;
}

export function fetchAdminPulse(token: string): Promise<AdminPulseDto> {
  return requestAdminJson<AdminPulseDto>('/admin/pulse', { method: 'GET' }, token);
}

export function fetchAdminCases(
  token: string,
  filters?: { status?: CaseStatus | ''; targetType?: TargetType | '' },
): Promise<AdminCaseDto[]> {
  const params = new URLSearchParams();
  if (filters?.status) params.set('status', filters.status);
  if (filters?.targetType) params.set('targetType', filters.targetType);
  const qs = params.toString();
  return requestAdminJson<AdminCaseDto[]>(
    `/admin/cases${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
    token,
  );
}

export async function fetchAdminCaseDetail(
  token: string,
  caseId: string,
): Promise<AdminCaseDetailDto> {
  const raw = await requestAdminJson<
    AdminCaseDto & { evidence?: Record<string, unknown> | null }
  >(`/admin/cases/${encodeURIComponent(caseId)}`, { method: 'GET' }, token);

  let evidence: AdminCaseDetailDto['evidence'] = null;
  if (raw.evidence) {
    evidence =
      raw.targetType === 'REVIEW'
        ? sanitizeReviewEvidence(raw.evidence)
        : (raw.evidence as unknown as SaleTargetEvidenceDto);
  }
  return {
    ...raw,
    evidence,
  };
}

export function openAdminCase(
  token: string,
  payload: OpenCaseRequestDto,
): Promise<AdminCaseDto> {
  return requestAdminJson<AdminCaseDto>(
    '/admin/cases',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token,
  );
}

export function decideAdminCase(
  token: string,
  caseId: string,
  payload: DecideCaseRequestDto,
): Promise<AdminCaseDto> {
  return requestAdminJson<AdminCaseDto>(
    `/admin/cases/${encodeURIComponent(caseId)}/decisions`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token,
  );
}

export async function fetchAdminAuditEvents(
  token: string,
  caseId?: string,
): Promise<AuditEventDto[]> {
  const qs = caseId ? `?caseId=${encodeURIComponent(caseId)}` : '';
  const rows = await requestAdminJson<AuditEventDto[]>(
    `/admin/audit-events${qs}`,
    { method: 'GET' },
    token,
  );
  return rows.map((row) => ({
    ...row,
    before: sanitizeAdminObject(row.before),
    after: sanitizeAdminObject(row.after),
  }));
}


/* ============================================================================
   8-Pillar Real-World Admin Back-Office DTOs & API Client
   ============================================================================ */

export interface AdminOverviewKpisDto {
  totalGmvVnd: number;
  completedGmvVnd: number;
  escrowGmvVnd: number;
  estimatedPlatformFeeVnd: number;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  cancelRatePct: number;
  totalShops: number;
  activeShops: number;
  restrictedShops: number;
  totalProducts: number;
  activeProducts: number;
  restrictedProducts: number;
  totalBuyers: number;
  totalSellers: number;
  bannedUsers: number;
  openCases: number;
  pendingFlaggedReviews: number;
}

export interface AdminDailyRevenueDto {
  from: string;
  to: string;
  orderCount: number;
  gmvVnd: number;
}

export interface AdminTopShopDto {
  shopId: string;
  shopName: string;
  badge: ShopBadgeType;
  gmvVnd: number;
  orderCount: number;
  completedCount: number;
  cancelledCount: number;
}

export interface AdminEnrichedPulseWarningDto extends AdminPulseWarningDto {
  targetName?: string | null;
  shopName?: string | null;
}

export interface AdminEnrichedCaseDto extends AdminCaseDto {
  targetName?: string | null;
  shopName?: string | null;
}

export interface AdminOverviewDto {
  kpis: AdminOverviewKpisDto;
  dailyRevenue: AdminDailyRevenueDto[];
  topShops: AdminTopShopDto[];
  campaignBannerEnabled: boolean;
  pulse: Omit<AdminPulseDto, 'topCases' | 'warnings'> & {
    topCases: AdminEnrichedCaseDto[];
    warnings: AdminEnrichedPulseWarningDto[];
  };
}

export interface AdminShopRowDto {
  id: string;
  name: string;
  logoUrl: string | null;
  badge: ShopBadgeType;
  sellerStatus: string;
  adminRestricted: boolean;
  adminRestrictionCaseId: string | null;
  openCaseId: string | null;
  ownerName: string;
  ownerEmailMasked: string;
  ownerStatus: string;
  productCount: number;
  activeProductCount: number;
  orderCount: number;
  cancelledOrderCount: number;
  cancelRatePct: number;
  gmvVnd: number;
  unresolvedFlagCount: number;
  penaltyPoints: number;
  voucherCount: number;
  createdAt: string | null;
}

export interface AdminProductRowDto {
  id: string;
  name: string;
  imageUrl: string | null;
  shopId: string;
  shopName: string;
  shopBadge: ShopBadgeType;
  shopRestricted: boolean;
  category: ProductCategory;
  subCategory: string | null;
  minPrice: number;
  maxPrice: number;
  totalStock: number;
  skuCount: number;
  sellerStatus: 'ACTIVE' | 'INACTIVE';
  adminRestricted: boolean;
  adminRestrictionCaseId: string | null;
  openCaseId: string | null;
  reviewCount: number;
  trustWeightedRating: number;
  trustScorePercent: number;
  unresolvedFlagCount: number;
}

export interface AdminCategoryNodeDto {
  slug: string;
  name: string;
  aiCategory: ProductCategory;
  aiCategories: ProductCategory[];
  targetGender: string;
  order: number;
  productCount: number;
  subCategories: Array<{
    slug: string;
    name: string;
    productCount: number;
  }>;
}

export interface AdminReviewQueueItemDto {
  reviewId: string;
  productId: string;
  productName: string;
  productImage: string | null;
  category: ProductCategory | null;
  shopId: string;
  shopName: string;
  rating: number;
  content: string;
  revision: number;
  isHiddenByAdmin: boolean;
  flagCleared: boolean;
  priority: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  suspicionScore: number | null;
  credibilityWeight: number | null;
  purchase: ReviewPurchaseEvidenceDto;
  analysis: {
    status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'UNAVAILABLE';
    modelVersion: string | null;
    isSuspicious: boolean | null;
    suspicionReasons: string[];
    aspects: ReviewAspectEvidenceDto[];
    trustSignals: ReviewTrustSignalsEvidenceDto | null;
  };
  moderation: {
    action?: ModerationAction;
    revision?: number;
    clearedFlag?: boolean;
    hiddenByCaseId?: string | null;
  } | null;
  linkedCase: { id: string; status: string; action: string | null } | null;
  createdAt: string | null;
}

export interface AdminOrderRowDto {
  id: string;
  orderCode: string;
  shopId: string;
  shopName: string;
  orderStatus: string;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  shippingChannel: string;
  destinationProvince: string;
  buyerAlias: string;
  itemCount: number;
  firstProductName: string;
  goodsSubtotal: number;
  shippingFee: number;
  voucherDiscount: number;
  grandTotal: number;
  createdAt: string | null;
}

export interface AdminOrdersResponseDto {
  summary: {
    totalOrders: number;
    gmvVnd: number;
    pendingCount: number;
    shippingCount: number;
    completedCount: number;
    cancelledCount: number;
    codCount: number;
    vnpayCount: number;
  };
  items: AdminOrderRowDto[];
}

export interface AdminUserRowDto {
  id: string;
  fullName: string;
  emailMasked: string;
  phoneMasked: string | null;
  role: 'BUYER' | 'SELLER' | 'ADMIN';
  status: 'ACTIVE' | 'BANNED';
  shopId: string | null;
  shopName: string | null;
  orderCount: number;
  totalSpentVnd: number;
  createdAt: string | null;
}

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

export interface AdminMarketingDto {
  campaignBanner: PlatformCampaignBannerDto;
  topSlogan?: PlatformTopSloganDto;
  uiThemePack?: PlatformUiThemePackDto;
  updatedAt: string | null;
  shopVouchers: Array<{
    shopId: string;
    shopName: string;
    shopBadge: ShopBadgeType;
    shopRestricted: boolean;
    code: string;
    title: string;
    discountType: string;
    discountValue: number;
    maxDiscount: number | null;
    minOrderValue: number;
    isActive: boolean;
  }>;
}

export interface PlatformCommissionRatesDto {
  FASHION: number;
  LIPSTICK: number;
  SKINCARE: number;
  paymentFeePct: number;
}

export interface AdminFinanceShopRowDto {
  shopId: string;
  shopName: string;
  badge: ShopBadgeType;
  adminRestricted: boolean;
  completedOrders: number;
  escrowOrders: number;
  completedGoodsVnd: number;
  escrowGoodsVnd: number;
  voucherSubsidyByShopVnd: number;
  platformSubsidyVnd?: number;
  sellerCoFundVnd?: number;
  platformCommissionVnd: number;
  paymentGatewayFeeVnd: number;
  netPayoutDueVnd: number;
}

export interface AdminFinanceDto {
  isSimulated: boolean;
  note: string;
  commissionRates: PlatformCommissionRatesDto;
  summary: {
    completedGoodsVnd: number;
    escrowGoodsVnd: number;
    totalCommissionVnd: number;
    totalPaymentFeeVnd: number;
    totalPlatformSubsidyVnd?: number;
    totalSellerCoFundVnd?: number;
    totalNetPayoutDueVnd: number;
  };
  shops: AdminFinanceShopRowDto[];
}

export function fetchAdminOverview(token: string): Promise<AdminOverviewDto> {
  return requestAdminJson<AdminOverviewDto>('/admin/overview', { method: 'GET' }, token);
}

export function fetchAdminShops(
  token: string,
  params?: { q?: string; status?: string },
): Promise<AdminShopRowDto[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  const str = qs.toString();
  return requestAdminJson<AdminShopRowDto[]>(`/admin/shops${str ? `?${str}` : ''}`, { method: 'GET' }, token);
}

export function updateAdminShopBadge(
  token: string,
  shopId: string,
  badge: ShopBadgeType,
): Promise<{ id: string; name: string; badge: ShopBadgeType }> {
  return requestAdminJson(
    `/admin/shops/${encodeURIComponent(shopId)}/badge`,
    { method: 'PATCH', body: JSON.stringify({ badge }) },
    token,
  );
}

export function moderateAdminShopQuick(
  token: string,
  shopId: string,
  payload: { action: 'WARN' | 'RESTRICT' | 'RESTORE_SALE'; reasonCode: ReasonCode },
): Promise<AdminCaseDto> {
  return requestAdminJson(
    `/admin/shops/${encodeURIComponent(shopId)}/moderate`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function fetchAdminProducts(
  token: string,
  params?: { q?: string; shopId?: string; category?: string; status?: string },
): Promise<AdminProductRowDto[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.shopId) qs.set('shopId', params.shopId);
  if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  const str = qs.toString();
  return requestAdminJson<AdminProductRowDto[]>(`/admin/products${str ? `?${str}` : ''}`, { method: 'GET' }, token);
}

export function moderateAdminProductQuick(
  token: string,
  productId: string,
  payload: { action: 'WARN' | 'RESTRICT' | 'RESTORE_SALE'; reasonCode: ReasonCode },
): Promise<AdminCaseDto> {
  return requestAdminJson(
    `/admin/products/${encodeURIComponent(productId)}/moderate`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function fetchAdminCategories(token: string): Promise<AdminCategoryNodeDto[]> {
  return requestAdminJson<AdminCategoryNodeDto[]>('/admin/categories', { method: 'GET' }, token);
}

export function addAdminSubCategory(
  token: string,
  categorySlug: string,
  name: string,
): Promise<AdminCategoryNodeDto[]> {
  return requestAdminJson(
    `/admin/categories/${encodeURIComponent(categorySlug)}/subcategories`,
    { method: 'POST', body: JSON.stringify({ name }) },
    token,
  );
}

export function removeAdminSubCategory(
  token: string,
  categorySlug: string,
  subSlug: string,
): Promise<AdminCategoryNodeDto[]> {
  return requestAdminJson(
    `/admin/categories/${encodeURIComponent(categorySlug)}/subcategories/${encodeURIComponent(subSlug)}`,
    { method: 'DELETE' },
    token,
  );
}

export function fetchAdminReviewQueue(
  token: string,
  params?: { filter?: string; q?: string },
): Promise<AdminReviewQueueItemDto[]> {
  const qs = new URLSearchParams();
  if (params?.filter) qs.set('filter', params.filter);
  if (params?.q) qs.set('q', params.q);
  const str = qs.toString();
  return requestAdminJson<AdminReviewQueueItemDto[]>(
    `/admin/review-queue${str ? `?${str}` : ''}`,
    { method: 'GET' },
    token,
  );
}

export function moderateAdminReviewQuick(
  token: string,
  reviewId: string,
  payload: { action: 'CLEAR_FLAG' | 'HIDE_REVIEW' | 'RESTORE_REVIEW'; reasonCode: ReasonCode; expectedRevision: number },
): Promise<{ reviewId: string; caseId: string; action: ModerationAction; revision: number; isHiddenByAdmin: boolean }> {
  return requestAdminJson(
    `/admin/reviews/${encodeURIComponent(reviewId)}/moderate`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function fetchAdminOrders(
  token: string,
  params?: { status?: string; paymentMethod?: string; shopId?: string; q?: string },
): Promise<AdminOrdersResponseDto> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params?.paymentMethod && params.paymentMethod !== 'ALL') qs.set('paymentMethod', params.paymentMethod);
  if (params?.shopId) qs.set('shopId', params.shopId);
  if (params?.q) qs.set('q', params.q);
  const str = qs.toString();
  return requestAdminJson<AdminOrdersResponseDto>(`/admin/orders${str ? `?${str}` : ''}`, { method: 'GET' }, token);
}

export function fetchAdminUsers(
  token: string,
  params?: { role?: string; status?: string; q?: string },
): Promise<AdminUserRowDto[]> {
  const qs = new URLSearchParams();
  if (params?.role && params.role !== 'ALL') qs.set('role', params.role);
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params?.q) qs.set('q', params.q);
  const str = qs.toString();
  return requestAdminJson<AdminUserRowDto[]>(`/admin/users${str ? `?${str}` : ''}`, { method: 'GET' }, token);
}

export function updateAdminUserStatus(
  token: string,
  userId: string,
  payload: { status: 'ACTIVE' | 'BANNED'; reasonCode: ReasonCode },
): Promise<{ id: string; status: 'ACTIVE' | 'BANNED' }> {
  return requestAdminJson(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export function fetchAdminMarketing(token: string): Promise<AdminMarketingDto> {
  return requestAdminJson<AdminMarketingDto>('/admin/marketing', { method: 'GET' }, token);
}

export function updateAdminCampaignBanner(
  token: string,
  payload: Partial<PlatformCampaignBannerDto>,
): Promise<PlatformCampaignBannerDto> {
  return requestAdminJson<PlatformCampaignBannerDto>(
    '/admin/marketing/banner',
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export function updateAdminTopSlogan(
  token: string,
  payload: Partial<PlatformTopSloganDto>,
): Promise<PlatformTopSloganDto> {
  return requestAdminJson<PlatformTopSloganDto>(
    '/admin/marketing/top-slogan',
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export function updateAdminUiThemePack(
  token: string,
  payload: Partial<PlatformUiThemePackDto>,
): Promise<PlatformUiThemePackDto> {
  return requestAdminJson<PlatformUiThemePackDto>(
    '/admin/marketing/ui-theme-pack',
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export function fetchAdminFinance(token: string): Promise<AdminFinanceDto> {
  return requestAdminJson<AdminFinanceDto>('/admin/finance', { method: 'GET' }, token);
}

export function updateAdminCommissionRates(
  token: string,
  payload: Partial<PlatformCommissionRatesDto>,
): Promise<PlatformCommissionRatesDto> {
  return requestAdminJson<PlatformCommissionRatesDto>(
    '/admin/finance/commission',
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}
