import { Schema } from 'mongoose';
import { ASPECTS, INDUSTRIES, SENTIMENTS, integer, nonEmpty, ref, schemaOptions, unique } from '../database/common';

const AspectSchema = new Schema({
  aspect: { type: String, enum: ASPECTS, required: true },
  sentiment: { type: String, enum: SENTIMENTS, required: true },
  probability: { type: Number, required: true, min: 0, max: 1 },
}, { _id: false, strict: 'throw' });
const SpamSchema = new Schema({
  suspicious: { type: Boolean, required: true }, score: { type: Number, min: 0, max: 1, required: true },
  modelVersion: nonEmpty(160), reasons: { type: [String], default: [], validate: (v: unknown[]) => v.length <= 20 },
}, { _id: false, strict: 'throw' });

export const ReviewAnalysisSchema = new Schema({
  reviewId: ref('Review'), reviewRevision: integer(1),
  industry: { type: String, enum: INDUSTRIES, required: true },
  modelVersion: nonEmpty(160), taxonomyVersion: { type: String, default: 'absa-13-v1', enum: ['absa-13-v1'] },
  status: { type: String, enum: ['pending', 'processing', 'completed', 'failed'], default: 'pending' },
  aspects: { type: [AspectSchema], default: [], validate: (v: { aspect: string }[]) => v.length <= 13 && unique(v.map(x => x.aspect)) },
  spam: { type: SpamSchema, default: undefined },
  priorityScore: { type: Number, min: 0, max: 100 }, priorityVersion: { type: String, maxlength: 100 },
  attempts: { ...integer(), default: 0 }, error: { type: String, maxlength: 2000 },
  startedAt: Date, completedAt: Date,
  tokenCount: { ...integer(), default: 0 }, truncated: { type: Boolean, default: false },
}, schemaOptions('reviewAnalyses'));
ReviewAnalysisSchema.pre('validate', function () {
  const allowed = this.industry === 'fashion' ? ASPECTS.slice(0, 7) : ['price', ...ASPECTS.slice(7)];
  if (this.aspects.some(x => !allowed.includes(x.aspect))) this.invalidate('aspects', 'Khía cạnh không thuộc ngành đã chọn.');
  if (this.status === 'completed' && (!this.completedAt || this.aspects.length !== allowed.length)) {
    this.invalidate('status', 'Kết quả hoàn tất phải có thời điểm và đủ khía cạnh của ngành.');
  }
});
ReviewAnalysisSchema.index({ reviewId: 1, reviewRevision: 1, modelVersion: 1, taxonomyVersion: 1 }, { unique: true });
ReviewAnalysisSchema.index({ status: 1, createdAt: 1 });
