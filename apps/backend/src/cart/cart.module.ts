import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PlatformCampaignsModule } from '../campaigns/platform-campaigns.module';
import { isDatabaseEnabled } from '../database/load-env';
import { CartModel, CartSchema } from '../database/schemas/cart.schema';
import {
  ProductModel,
  ProductSchema,
} from '../database/schemas/product-variant.schema';
import { ShopModel, ShopSchema } from '../database/schemas/user-shop.schema';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

const mongooseFeatureImports = isDatabaseEnabled()
  ? [
      MongooseModule.forFeature([
        { name: CartModel.name, schema: CartSchema },
        { name: ProductModel.name, schema: ProductSchema },
        { name: ShopModel.name, schema: ShopSchema },
      ]),
    ]
  : [];

@Module({
  imports: [...mongooseFeatureImports, PlatformCampaignsModule],
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
