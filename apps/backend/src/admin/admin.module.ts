import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { isDatabaseEnabled } from '../database/load-env';
import { CategoryModel, CategorySchema } from '../database/schemas/category.schema';
import {
  ModerationAuditModel,
  ModerationAuditSchema,
  ModerationCaseModel,
  ModerationCaseSchema,
  PlatformSettingsModel,
  PlatformSettingsSchema,
} from '../database/schemas/moderation.schema';
import { OrderModel, OrderSchema } from '../database/schemas/order.schema';
import {
  PlatformCampaignModel,
  PlatformCampaignSchema,
  PlatformVoucherModel,
  PlatformVoucherSchema,
} from '../database/schemas/platform-campaign.schema';
import { ProductModel, ProductSchema } from '../database/schemas/product-variant.schema';
import { ReviewAnalysisModel, ReviewAnalysisSchema } from '../database/schemas/review-analysis.schema';
import { ReviewModel, ReviewSchema } from '../database/schemas/review.schema';
import { ShopModel, ShopSchema, UserModel, UserSchema } from '../database/schemas/user-shop.schema';
import { AdminReviewEvidenceController } from '../reviews/admin-review-evidence.controller';
import { AdminReviewEvidenceService } from '../reviews/admin-review-evidence.service';
import { AdminOpsService } from './admin-ops.service';
import { AdminController, SellerModerationController } from './admin.controller';
import { AdminReviewQueue } from './admin-review-queue.service';
import { AdminService } from './admin.service';

@Module({
  imports: isDatabaseEnabled() ? [MongooseModule.forFeature([
    { name: UserModel.name, schema: UserSchema },
    { name: ShopModel.name, schema: ShopSchema },
    { name: OrderModel.name, schema: OrderSchema },
    { name: ProductModel.name, schema: ProductSchema },
    { name: CategoryModel.name, schema: CategorySchema },
    { name: ReviewModel.name, schema: ReviewSchema },
    { name: ReviewAnalysisModel.name, schema: ReviewAnalysisSchema },
    { name: ModerationCaseModel.name, schema: ModerationCaseSchema },
    { name: ModerationAuditModel.name, schema: ModerationAuditSchema },
    { name: PlatformSettingsModel.name, schema: PlatformSettingsSchema },
    { name: PlatformCampaignModel.name, schema: PlatformCampaignSchema },
    { name: PlatformVoucherModel.name, schema: PlatformVoucherSchema },
  ])] : [],
  controllers: [AdminController, AdminReviewEvidenceController, SellerModerationController],
  providers: [AdminService, AdminOpsService, AdminReviewEvidenceService, AdminReviewQueue],
  exports: [AdminReviewQueue],
})
export class AdminModule {}
