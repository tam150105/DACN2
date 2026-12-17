import { Schema } from 'mongoose';
import { AddressSchema, nonEmpty, schemaOptions, unique } from '../database/common';
import { StorefrontSchema } from '../catalog/storefront.schema';

const CHAT_MODEL_IDS = ['gpt-5-mini', 'gpt-4.1-mini', 'gpt-4o-mini', 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'claude-haiku-5-5', 'claude-sonnet-5-5'];

export const UserSchema = new Schema({
  email: { ...nonEmpty(254), lowercase: true, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  passwordHash: { ...nonEmpty(512), select: false },
  displayName: nonEmpty(120),
  roles: { type: [String], enum: ['buyer', 'seller', 'admin'], default: ['buyer'],
    validate: (v: string[]) => v.length > 0 && unique(v) },
  addresses: { type: [AddressSchema], default: [], validate: (v: unknown[]) => v.length <= 10 },
  status: { type: String, enum: ['active', 'disabled'], default: 'active' },
}, schemaOptions('users'));
UserSchema.index({ email: 1 }, { unique: true });

export const ShopSchema = new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  name: nonEmpty(160), slug: { ...nonEmpty(180), lowercase: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  description: { type: String, maxlength: 3000, default: '' },
  storefrontDraft: {type:StorefrontSchema,default:undefined},
  storefrontPublished: {type:StorefrontSchema,default:undefined},
  storefrontVersion: {type:Number,min:0,default:0,validate:Number.isSafeInteger},
  chatbotProvider: { type: String, enum: ['openai', 'google', 'anthropic'], default: 'openai' },
  chatbotModel: { type: String, enum: CHAT_MODEL_IDS, default: 'gpt-5-mini' },
  status: { type: String, enum: ['active', 'suspended'], default: 'active' },
}, schemaOptions('shops'));
ShopSchema.index({ ownerId: 1 }, { unique: true });
ShopSchema.index({ slug: 1 }, { unique: true });
