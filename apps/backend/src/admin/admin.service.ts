import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit, Optional, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { AuthenticatedUser } from '../auth/roles.guard';
import { ModerationAuditModel, ModerationCaseModel } from '../database/schemas/moderation.schema';
import { ProductModel } from '../database/schemas/product-variant.schema';
import { ReviewAnalysisModel } from '../database/schemas/review-analysis.schema';
import { ReviewModel } from '../database/schemas/review.schema';
import { ShopModel, UserModel } from '../database/schemas/user-shop.schema';
import { AdminReviewEvidenceService } from '../reviews/admin-review-evidence.service';
import { flagCleared, recalculateReviewSummary } from '../reviews/review-summary.persistence';
import { ACTIONS, AdminCaseDto, AuditEventDto, CASE_STATUSES, DecideCaseDto, OpenCaseDto, REASON_CODES, SellerCaseNotificationDto, TARGET_TYPES, TargetType } from './admin.dto';

function notification(row: ModerationCaseModel): SellerCaseNotificationDto {
  return {
    id: row._id, targetType: row.targetType, targetId: row.targetId, status: row.status,
    reasonCode: row.reasonCode, action: row.action ?? null, updatedAt: row.updatedAt,
  };
}

function caseDto(row: ModerationCaseModel): AdminCaseDto {
  return {
    ...notification(row), shopId: row.shopId, source: row.source,
    reviewRevision: row.reviewRevision ?? null, createdAt: row.createdAt,
  };
}

type AuditInput = Omit<ModerationAuditModel, '_id'>;

@Injectable()
export class AdminService implements OnModuleInit {
  constructor(
    private readonly reviewEvidence: AdminReviewEvidenceService,
    @Optional() @InjectModel(UserModel.name) private readonly users?: Model<UserModel>,
    @Optional() @InjectModel(ShopModel.name) private readonly shops?: Model<ShopModel>,
    @Optional() @InjectModel(ProductModel.name) private readonly products?: Model<ProductModel>,
    @Optional() @InjectModel(ReviewModel.name) private readonly reviews?: Model<ReviewModel>,
    @Optional() @InjectModel(ReviewAnalysisModel.name) private readonly analyses?: Model<ReviewAnalysisModel>,
    @Optional() @InjectModel(ModerationCaseModel.name) private readonly cases?: Model<ModerationCaseModel>,
    @Optional() @InjectModel(ModerationAuditModel.name) private readonly events?: Model<ModerationAuditModel>,
  ) {}

  async onModuleInit() {
    await this.events?.init();
  }

  private storage() {
    const { users, shops, products, reviews, analyses, cases, events } = this;
    if (!users || !shops || !products || !reviews || !analyses || !cases || !events) {
      throw new ServiceUnavailableException('Kiểm duyệt yêu cầu MongoDB.');
    }
    return { users, shops, products, reviews, analyses, cases, events };
  }

  private async decision<T>(user: AuthenticatedUser, work: (session: ClientSession) => Promise<T>) {
    const { cases, users } = this.storage();
    if (user.role !== 'ADMIN' || !user.sub) throw new ForbiddenException('Chỉ Admin được xử lý hồ sơ.');
    try {
      return await cases.db.transaction(async (session) => {
        // Touch the account so a simultaneous ban and an audit decision cannot both use stale authorization.
        const actor = await users.updateOne({ _id: user.sub, role: 'ADMIN', status: 'ACTIVE' },
          { $inc: { moderationWriteFence: 1 } }, { session, timestamps: false });
        if (actor.matchedCount !== 1) throw new ForbiddenException('Tài khoản Admin không còn hoạt động.');
        return work(session);
      });
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) throw new ConflictException('Đối tượng đã có hồ sơ đang mở.');
      throw error;
    }
  }

  async appendAudit(event: AuditInput, session: ClientSession) {
    await this.storage().events.create([event], { session });
  }

  async list(status?: string, targetType?: string) {
    if (status && !CASE_STATUSES.some((item) => item === status)
      || targetType && !TARGET_TYPES.some((item) => item === targetType)) {
      throw new BadRequestException('Bộ lọc hồ sơ không hợp lệ.');
    }
    const rows = await this.storage().cases.find({
      ...(status ? { status } : {}), ...(targetType ? { targetType } : {}),
    }).sort({ updatedAt: -1, _id: -1 }).limit(100).lean();
    return rows.map(caseDto);
  }

  async detail(id: string) {
    const { cases, reviews, shops, products } = this.storage();
    const row = await cases.findById(id).lean();
    if (!row) throw new NotFoundException('Không tìm thấy hồ sơ.');
    const dto = caseDto(row);
    if (row.targetType === 'REVIEW') {
      const review = await reviews.findOne({ _id: row.targetId, shopId: row.shopId },
        'content revision moderation isHiddenByAdmin aiSummary.credibilityWeight').lean();
      const evidence = review ? await this.reviewEvidence.getEvidence(row.targetId, {
        expectedRevision: review.revision,
        manualInspection: row.source === 'ADMIN',
      }) : null;
      return {
        ...dto, reviewRevision: review?.revision ?? dto.reviewRevision,
        evidence: review && evidence ? {
          ...evidence,
          content: review.content,
          credibilityWeight: typeof review.aiSummary?.credibilityWeight === 'number'
            ? review.aiSummary.credibilityWeight
            : null,
          moderation: review.moderation ?? null,
          isHiddenByAdmin: review.isHiddenByAdmin === true,
        } : null,
      };
    }
    const target = row.targetType === 'SHOP'
      ? await shops.findById(row.targetId, 'name status adminRestricted').lean()
      : await products.findOne({ _id: row.targetId, shopId: row.shopId }, 'name status adminRestricted').lean();
    return { ...dto, evidence: target ? { name: target.name, sellerStatus: target.status, adminRestricted: target.adminRestricted === true } : null };
  }

  async audit(caseId?: string): Promise<AuditEventDto[]> {
    const rows = await this.storage().events.find(caseId ? { caseId } : {}).sort({ occurredAt: -1, _id: -1 }).limit(100).lean();
    return rows.map(({ _id, caseId, actorId, targetType, targetId, action, reasonCode, occurredAt, before, after }) => ({
      id: _id, caseId, actorId, targetType, targetId, action, reasonCode, occurredAt, before, after,
    }));
  }

  async sellerNotifications(ownerId: string) {
    const { shops, cases } = this.storage();
    const shop = await shops.findOne({ ownerId }, '_id').lean();
    if (!shop) return [];
    const rows = await cases.find({ shopId: shop._id }).sort({ updatedAt: -1, _id: -1 }).limit(100).lean();
    return rows.map(notification);
  }

  async open(user: AuthenticatedUser, input: OpenCaseDto) {
    if (!TARGET_TYPES.includes(input?.targetType) || typeof input.targetId !== 'string' || !input.targetId.trim()
      || !REASON_CODES.includes(input.reasonCode)) throw new BadRequestException('Cần đối tượng và mã lý do hợp lệ.');
    return this.decision(user, async (session) => {
      const { shops, products, reviews, cases } = this.storage();
      const { targetType, targetId, reasonCode } = input;
      const target = targetType === 'SHOP' ? await shops.findById(targetId).session(session).lean()
        : targetType === 'PRODUCT' ? await products.findById(targetId).session(session).lean()
        : await reviews.findById(targetId).session(session).lean();
      if (!target) throw new NotFoundException('Không tìm thấy đối tượng.');
      const [row] = await cases.create([{
        targetType, targetId, reasonCode, source: 'ADMIN', status: 'OPEN',
        shopId: 'shopId' in target ? target.shopId : target._id, reviewRevision: 'revision' in target ? target.revision : null,
      }], { session });
      await this.appendAudit({
        caseId: row._id, actorId: user.sub, targetType, targetId, action: 'OPEN_CASE', reasonCode,
        occurredAt: new Date(), before: { status: null }, after: { status: row.status, reviewRevision: row.reviewRevision },
      }, session);
      return caseDto(row);
    });
  }

  async decide(user: AuthenticatedUser, id: string, input: DecideCaseDto) {
    if (!ACTIONS.includes(input?.action) || !REASON_CODES.includes(input.reasonCode)) {
      throw new BadRequestException('Cần hành động và mã lý do hợp lệ.');
    }
    return this.decision(user, async (session) => {
      const { cases } = this.storage();
      const row = await cases.findById(id).session(session).lean();
      if (!row) throw new NotFoundException('Không tìm thấy hồ sơ.');
      const { action, reasonCode } = input;
      const restoring = action === 'RESTORE_SALE' || action === 'RESTORE_REVIEW';
      if (row.status !== 'OPEN' && !(restoring && ['RESTRICT', 'HIDE_REVIEW'].includes(row.action ?? ''))) {
        throw new ConflictException('Hồ sơ đã được xử lý.');
      }
      const change = row.targetType === 'REVIEW'
        ? await this.decideReview(row, input, session)
        : await this.decideSale(row, input, session);
      const revision = 'revision' in change.after ? Number(change.after.revision) : row.reviewRevision;
      const next = { status: 'RESOLVED' as const, reasonCode, action, reviewRevision: revision, updatedAt: new Date() };
      await cases.updateOne({ _id: id }, { $set: next }, { session });
      await this.appendAudit({
        caseId: id, actorId: user.sub, targetType: row.targetType, targetId: row.targetId,
        action, reasonCode, occurredAt: next.updatedAt,
        before: { status: row.status, ...change.before }, after: { status: next.status, ...change.after },
      }, session);
      return caseDto({ ...row, ...next });
    });
  }

  private async decideSale(row: ModerationCaseModel, input: DecideCaseDto, session: ClientSession) {
    const { shops, products } = this.storage();
    if (!['WARN', 'RESTRICT', 'RESTORE_SALE'].includes(input.action)) throw new BadRequestException('Hành động không áp dụng cho shop/sản phẩm.');
    const projection = 'status adminRestricted adminRestrictionCaseId';
    const productFilter = { _id: row.targetId, shopId: row.shopId };
    const target = row.targetType === 'SHOP'
      ? await shops.findById(row.targetId, projection).session(session).lean()
      : await products.findOne(productFilter, projection).session(session).lean();
    if (!target) throw new NotFoundException('Không tìm thấy đối tượng.');
    const before = {
      sellerStatus: target.status, adminRestricted: target.adminRestricted === true,
      adminRestrictionCaseId: target.adminRestrictionCaseId ?? null,
    };
    if (input.action === 'WARN') return { before, after: before };
    const restricted = input.action === 'RESTRICT';
    if (restricted === before.adminRestricted
      || (!restricted && before.adminRestrictionCaseId && before.adminRestrictionCaseId !== row._id)) {
      throw new ConflictException('Trạng thái hạn chế đã đổi. Hãy tải lại hồ sơ.');
    }
    const next = { adminRestricted: restricted, adminRestrictionCaseId: restricted ? row._id : null };
    if (row.targetType === 'SHOP') await shops.updateOne({ _id: row.targetId }, { $set: next }, { session });
    else await products.updateOne(productFilter, { $set: next }, { session });
    return { before, after: { ...before, ...next } };
  }

  private async decideReview(row: ModerationCaseModel, input: DecideCaseDto, session: ClientSession) {
    const { reviews, products, analyses } = this.storage();
    const action = input.action;
    if (action !== 'CLEAR_FLAG' && action !== 'HIDE_REVIEW' && action !== 'RESTORE_REVIEW') {
      throw new BadRequestException('Hành động không áp dụng cho đánh giá.');
    }
    if (!Number.isInteger(input.expectedRevision) || input.expectedRevision! < 1) {
      throw new BadRequestException('Cần expectedRevision của bằng chứng đã xem.');
    }
    const selector = { _id: row.targetId, shopId: row.shopId };
    const review = await reviews.findOne(selector).session(session).lean();
    if (!review) throw new NotFoundException('Không tìm thấy đánh giá.');
    if (review.revision !== input.expectedRevision) throw new ConflictException('Phiên bản đánh giá đã thay đổi. Hãy tải lại bằng chứng.');
    const hidden = review.isHiddenByAdmin === true;
    if ((action === 'CLEAR_FLAG' && (!review.aiSummary?.isSuspicious || flagCleared(review)))
      || (action === 'HIDE_REVIEW' && hidden) || (action === 'RESTORE_REVIEW' && (!hidden
        || Boolean(review.moderation?.hiddenByCaseId && review.moderation.hiddenByCaseId !== row._id)))) {
      throw new ConflictException('Trạng thái kiểm duyệt đã thay đổi. Hãy tải lại bằng chứng.');
    }
    const next = {
      isHiddenByAdmin: action === 'HIDE_REVIEW' || (hidden && action !== 'RESTORE_REVIEW'),
      moderation: {
        action, revision: review.revision, clearedFlag: action === 'CLEAR_FLAG' || flagCleared(review),
        hiddenByCaseId: action === 'HIDE_REVIEW' ? row._id : action === 'RESTORE_REVIEW' ? null : review.moderation?.hiddenByCaseId ?? null,
      },
    };
    const update = await reviews.updateOne({ ...selector, revision: input.expectedRevision }, { $set: next }, { session });
    if (!update.matchedCount) throw new ConflictException('Phiên bản đánh giá đã thay đổi. Hãy tải lại bằng chứng.');
    await recalculateReviewSummary(products, reviews, analyses, review.productId, session);
    return { before: { revision: review.revision, isHiddenByAdmin: hidden, moderation: review.moderation ?? null }, after: { revision: review.revision, ...next } };
  }

  async pulse() {
    const { cases, reviews, products } = this.storage();
    const now = new Date();
    const day = 86400000;
    const since = new Date(+now - 14 * day);
    const sample = await reviews.find({ createdAt: { $gte: since, $lte: now }, source: 'VERIFIED_PURCHASE' },
      'productId shopId rating aiSummary.isSuspicious moderation revision createdAt')
      .lean<Array<ReviewModel & { createdAt: Date }>>();
    const targets = await products.find({ _id: { $in: [...new Set(sample.map((item) => item.productId))] } }, 'category shopId').lean();
    const categories = new Map(targets.map((product) => [product._id, product.category]));
    const summarize = (items: typeof sample) => ({
      sampleCount: items.length, insufficientData: items.length < 5,
      aiFlaggedCount: items.filter((item) => item.aiSummary?.isSuspicious).length,
      reviewedCount: items.filter((item) => item.moderation?.revision === item.revision).length,
      unresolvedFlagCount: items.filter((item) => item.aiSummary?.isSuspicious && item.moderation?.revision !== item.revision).length,
    });
    const byCategory = (['FASHION', 'LIPSTICK', 'SKINCARE'] as const).map((category) => {
      const items = sample.filter((item) => categories.get(item.productId) === category);
      return {
        category, ...summarize(items),
        daily: Array.from({ length: 14 }, (_, index) => {
          const from = new Date(+since + index * day);
          const to = new Date(+from + day);
          const rows = items.filter((item) => item.createdAt >= from && (item.createdAt < to || (index === 13 && +item.createdAt === +to)));
          return { from, to, ...summarize(rows) };
        }),
      };
    });
    const open = await cases.find({ status: 'OPEN' }).sort({ createdAt: 1, _id: 1 }).lean();
    const ratings = new Map(sample.map((item) => [item._id, item.rating]));
    const priority = (row: ModerationCaseModel) => row.reasonCode === 'QUALITY_ISSUE' ? 6
      : row.targetType === 'REVIEW' ? 6 - (ratings.get(row.targetId) ?? 5) : 3;
    open.sort((a, b) => priority(b) - priority(a));
    const counts = new Map<string, { targetType: TargetType; targetId: string; flaggedSampleCount: number }>();
    for (const item of sample) {
      if (!item.aiSummary?.isSuspicious || item.moderation?.revision === item.revision) continue;
      for (const [targetType, targetId] of [['PRODUCT', item.productId], ['SHOP', item.shopId]] as const) {
        const key = targetType + ':' + targetId;
        const warning = counts.get(key) ?? { targetType, targetId, flaggedSampleCount: 0 };
        warning.flaggedSampleCount++;
        counts.set(key, warning);
      }
    }
    return {
      days: 14, from: since, to: now, sampleCount: sample.length, byCategory, topCases: open.slice(0, 3).map(caseDto),
      warnings: [...counts.values()].filter((item) => item.flaggedSampleCount >= 3)
        .sort((a, b) => b.flaggedSampleCount - a.flaggedSampleCount || a.targetId.localeCompare(b.targetId)).slice(0, 20),
    };
  }
}
