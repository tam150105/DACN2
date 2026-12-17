import { Schema } from 'mongoose';
import { ref, schemaOptions } from '../database/common';

export const SessionSchema = new Schema({
  userId: ref('User'),
  tokenHash: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
  expiresAt: { type: Date, required: true },
}, schemaOptions('sessions'));
SessionSchema.index({ tokenHash: 1 }, { unique: true });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
SessionSchema.index({ userId: 1, createdAt: -1 });
