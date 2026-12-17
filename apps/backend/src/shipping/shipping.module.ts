import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { isDatabaseEnabled } from '../database/load-env';
import { ShopModel, ShopSchema } from '../database/schemas/user-shop.schema';
import { ShippingController } from './shipping.controller';
import { ShippingService } from './shipping.service';

const mongooseFeatureImports = isDatabaseEnabled()
  ? [MongooseModule.forFeature([{ name: ShopModel.name, schema: ShopSchema }])]
  : [];

@Module({
  imports: [...mongooseFeatureImports],
  controllers: [ShippingController],
  providers: [ShippingService],
  exports: [ShippingService],
})
export class ShippingModule {}
