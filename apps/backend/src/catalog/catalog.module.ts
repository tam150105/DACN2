import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PlatformCampaignsModule } from '../campaigns/platform-campaigns.module';
import { isDatabaseEnabled } from '../database/load-env';
import {
  CategoryModel,
  CategorySchema,
} from '../database/schemas/category.schema';
import {
  ProductModel,
  ProductSchema,
} from '../database/schemas/product-variant.schema';
import {
  PlatformSettingsModel,
  PlatformSettingsSchema,
} from '../database/schemas/moderation.schema';
import { ReviewModel, ReviewSchema } from '../database/schemas/review.schema';
import { ShopModel, ShopSchema } from '../database/schemas/user-shop.schema';
import { ProductCompareService } from './product-compare.service';
import { PublicCatalogController } from './public-catalog.controller';
import { PublicCatalogService } from './public-catalog.service';
import { VisualSearchService } from './visual-search.service';

const mongooseFeatureImports = isDatabaseEnabled()
  ? [
      MongooseModule.forFeature([
        { name: CategoryModel.name, schema: CategorySchema },
        { name: ProductModel.name, schema: ProductSchema },
        { name: ShopModel.name, schema: ShopSchema },
        { name: ReviewModel.name, schema: ReviewSchema },
        { name: PlatformSettingsModel.name, schema: PlatformSettingsSchema },
      ]),
    ]
  : [];

@Module({
  imports: [...mongooseFeatureImports, PlatformCampaignsModule],
  controllers: [PublicCatalogController],
  providers: [PublicCatalogService, VisualSearchService, ProductCompareService],
  exports: [PublicCatalogService, VisualSearchService, ProductCompareService],
})
export class CatalogModule {}
