import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogModule } from '../catalog/catalog.module';
import { PlatformCampaignsModule } from '../campaigns/platform-campaigns.module';
import { isDatabaseEnabled } from '../database/load-env';
import { OrderModel, OrderSchema } from '../database/schemas/order.schema';
import {
  ProductModel,
  ProductSchema,
} from '../database/schemas/product-variant.schema';
import { ReviewModel, ReviewSchema } from '../database/schemas/review.schema';
import { ShopModel, ShopSchema } from '../database/schemas/user-shop.schema';
import { SellerAiController } from './seller-ai.controller';
import { SellerAiService } from './seller-ai.service';
import { SellerCampaignController } from './seller-campaign.controller';
import { SellerCampaignModule } from './seller-campaign.module';
import { SellerDashboardController } from './seller-dashboard.controller';
import { SellerDashboardService } from './seller-dashboard.service';
import { SellerMediaController } from './seller-media.controller';
import { SellerMediaService } from './seller-media.service';
import { SellerProductsController } from './seller-products.controller';
import { SellerReviewsController } from './seller-reviews.controller';
import { SellerReviewsService } from './seller-reviews.service';
import { SellerShopsController } from './seller-shops.controller';
import { SellerService } from './seller.service';

const mongooseFeatureImports = isDatabaseEnabled()
  ? [
      MongooseModule.forFeature([
        { name: ShopModel.name, schema: ShopSchema },
        { name: ProductModel.name, schema: ProductSchema },
        { name: OrderModel.name, schema: OrderSchema },
        { name: ReviewModel.name, schema: ReviewSchema },
      ]),
    ]
  : [];

@Module({
  imports: [...mongooseFeatureImports, CatalogModule, SellerCampaignModule, PlatformCampaignsModule],
  controllers: [
    SellerShopsController,
    SellerProductsController,
    SellerMediaController,
    SellerDashboardController,
    SellerReviewsController,
    SellerAiController,
    SellerCampaignController,
  ],
  providers: [
    SellerService,
    SellerMediaService,
    SellerDashboardService,
    SellerReviewsService,
    SellerAiService,
  ],
  exports: [
    SellerService,
    SellerMediaService,
    SellerDashboardService,
    SellerReviewsService,
  ],
})
export class SellerModule {}
