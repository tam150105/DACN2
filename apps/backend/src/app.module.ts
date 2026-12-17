import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { PlatformCampaignsModule } from './campaigns/platform-campaigns.module';
import { CartModule } from './cart/cart.module';
import { CatalogModule } from './catalog/catalog.module';
import { isDatabaseEnabled, loadRootEnv } from './database/load-env';
import { OrdersModule } from './orders/orders.module';
import { ReviewsModule } from './reviews/reviews.module';
import { SellerModule } from './seller/seller.module';
import { ShippingModule } from './shipping/shipping.module';

loadRootEnv();

const dbImports = isDatabaseEnabled()
  ? [
      MongooseModule.forRoot(process.env.MONGODB_URI!, {
        serverSelectionTimeoutMS: 10000,
      }),
    ]
  : [];

@Module({
  imports: [
    ...dbImports,
    AuthModule,
    AdminModule,
    PlatformCampaignsModule,
    CatalogModule,
    SellerModule,
    CartModule,
    ShippingModule,
    OrdersModule,
    ReviewsModule,
  ],
})
export class AppModule {}
