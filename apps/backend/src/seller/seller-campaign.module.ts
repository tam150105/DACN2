import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { isDatabaseEnabled } from '../database/load-env';
import {
  OrderModel, OrderSchema, ProductModel, ProductSchema, ReviewModel, ReviewSchema,
  SellerActionProposalModel, SellerActionProposalSchema, ShopModel, ShopSchema,
} from '../database/schemas';
import { SellerCampaignSafetyService } from './seller-campaign-safety.service';
import { SellerCampaignService } from './seller-campaign.service';
import { SellerCampaignStore } from './seller-campaign.store';

@Module({
  imports: isDatabaseEnabled() ? [MongooseModule.forFeature([
    { name: ShopModel.name, schema: ShopSchema },
    { name: ProductModel.name, schema: ProductSchema },
    { name: OrderModel.name, schema: OrderSchema },
    { name: ReviewModel.name, schema: ReviewSchema },
    { name: SellerActionProposalModel.name, schema: SellerActionProposalSchema },
  ])] : [],
  providers: [SellerCampaignStore, SellerCampaignSafetyService, SellerCampaignService],
  exports: [SellerCampaignStore, SellerCampaignSafetyService, SellerCampaignService],
})
export class SellerCampaignModule {}
