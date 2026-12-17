import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CartModule } from '../cart/cart.module';
import { PlatformCampaignsModule } from '../campaigns/platform-campaigns.module';
import { isDatabaseEnabled } from '../database/load-env';
import {
  CheckoutSessionModel,
  CheckoutSessionSchema,
} from '../database/schemas/checkout-session.schema';
import { OrderModel, OrderSchema } from '../database/schemas/order.schema';
import {
  ProductModel,
  ProductSchema,
} from '../database/schemas/product-variant.schema';
import { ShopModel, ShopSchema } from '../database/schemas/user-shop.schema';
import { ShippingModule } from '../shipping/shipping.module';
import { SellerCampaignModule } from '../seller/seller-campaign.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { SellerOrdersController } from './seller-orders.controller';

const mongooseFeatureImports = isDatabaseEnabled()
  ? [
      MongooseModule.forFeature([
        { name: CheckoutSessionModel.name, schema: CheckoutSessionSchema },
        { name: OrderModel.name, schema: OrderSchema },
        { name: ProductModel.name, schema: ProductSchema },
        { name: ShopModel.name, schema: ShopSchema },
      ]),
    ]
  : [];

@Module({
  imports: [...mongooseFeatureImports, CartModule, ShippingModule, SellerCampaignModule, PlatformCampaignsModule],
  controllers: [OrdersController, SellerOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
