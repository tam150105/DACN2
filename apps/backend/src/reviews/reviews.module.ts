import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminModule } from '../admin/admin.module';
import { CatalogModule } from '../catalog/catalog.module';
import { isDatabaseEnabled } from '../database/load-env';
import { OrderModel, OrderSchema } from '../database/schemas/order.schema';
import {
  ProductModel,
  ProductSchema,
} from '../database/schemas/product-variant.schema';
import {
  ReviewAnalysisModel,
  ReviewAnalysisSchema,
} from '../database/schemas/review-analysis.schema';
import { ReviewModel, ReviewSchema } from '../database/schemas/review.schema';
import {
  PublicProductReviewsController,
  ReviewsController,
} from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { SellerCampaignModule } from '../seller/seller-campaign.module';

const mongooseFeatureImports = isDatabaseEnabled()
  ? [
      MongooseModule.forFeature([
        { name: OrderModel.name, schema: OrderSchema },
        { name: ProductModel.name, schema: ProductSchema },
        { name: ReviewModel.name, schema: ReviewSchema },
        { name: ReviewAnalysisModel.name, schema: ReviewAnalysisSchema },
      ]),
    ]
  : [];

@Module({
  imports: [...mongooseFeatureImports, SellerCampaignModule, AdminModule, CatalogModule],
  controllers: [ReviewsController, PublicProductReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
