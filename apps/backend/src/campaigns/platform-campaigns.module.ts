import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { isDatabaseEnabled } from '../database/load-env';
import {
  ModerationAuditModel,
  ModerationAuditSchema,
  ModerationCaseModel,
  ModerationCaseSchema,
} from '../database/schemas/moderation.schema';
import { OrderModel, OrderSchema } from '../database/schemas/order.schema';
import {
  PlatformCampaignItemModel,
  PlatformCampaignItemSchema,
  PlatformCampaignModel,
  PlatformCampaignSchema,
  PlatformVoucherModel,
  PlatformVoucherSchema,
} from '../database/schemas/platform-campaign.schema';
import {
  ProductModel,
  ProductSchema,
} from '../database/schemas/product-variant.schema';
import {
  ShopModel,
  ShopSchema,
  UserModel,
  UserSchema,
} from '../database/schemas/user-shop.schema';
import { SellerMediaService } from '../seller/seller-media.service';
import {
  AdminCampaignsController,
  PublicCampaignsController,
  SellerPlatformCampaignsController,
} from './platform-campaigns.controller';
import { PlatformCampaignsService } from './platform-campaigns.service';

const dbImports = isDatabaseEnabled()
  ? [
      MongooseModule.forFeature([
        { name: PlatformCampaignModel.name, schema: PlatformCampaignSchema },
        { name: PlatformCampaignItemModel.name, schema: PlatformCampaignItemSchema },
        { name: PlatformVoucherModel.name, schema: PlatformVoucherSchema },
        { name: ProductModel.name, schema: ProductSchema },
        { name: ShopModel.name, schema: ShopSchema },
        { name: OrderModel.name, schema: OrderSchema },
        { name: ModerationCaseModel.name, schema: ModerationCaseSchema },
        { name: ModerationAuditModel.name, schema: ModerationAuditSchema },
        { name: UserModel.name, schema: UserSchema },
      ]),
    ]
  : [];

@Module({
  imports: [...dbImports],
  controllers: [
    PublicCampaignsController,
    SellerPlatformCampaignsController,
    AdminCampaignsController,
  ],
  providers: [PlatformCampaignsService, SellerMediaService],
  exports: [PlatformCampaignsService],
})
export class PlatformCampaignsModule {}
