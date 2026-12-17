import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { ModerationCaseModel } from '../database/schemas/moderation.schema';

@Injectable()
export class AdminReviewQueue implements OnModuleInit {
  constructor(@Optional() @InjectModel(ModerationCaseModel.name) private readonly cases?: Model<ModerationCaseModel>) {}

  async onModuleInit() {
    await this.cases?.init();
  }

  async recordSignal(review: { id: string; shopId: string; revision: number; flagged: boolean }, session: ClientSession) {
    if (!this.cases) return;
    const target = { targetType: 'REVIEW', targetId: review.id };
    const open = await this.cases.findOne({ ...target, status: 'OPEN' }).session(session).lean();
    if (open) {
      if ((open.reviewRevision ?? 0) < review.revision) {
        await this.cases.updateOne({ _id: open._id, status: 'OPEN' }, { $set: { reviewRevision: review.revision } }, { session });
      }
      return;
    }
    if (!review.flagged || await this.cases.exists({ ...target, reviewRevision: review.revision }).session(session)) return;
    const now = new Date();
    await this.cases.updateOne({ ...target, status: 'OPEN' }, {
      $setOnInsert: {
        ...target, shopId: review.shopId, status: 'OPEN', source: 'AI', reasonCode: 'REVIEW_SPAM',
        reviewRevision: review.revision, createdAt: now, updatedAt: now,
      },
    }, { session, upsert: true, timestamps: false });
  }
}
