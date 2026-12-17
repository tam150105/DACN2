import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { isDatabaseEnabled } from '../database/load-env';
import {
  ShopModel,
  ShopSchema,
  UserModel,
  UserSchema,
} from '../database/schemas/user-shop.schema';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard, RolesGuard } from './roles.guard';

const mongooseFeatureImports = isDatabaseEnabled()
  ? [
      MongooseModule.forFeature([
        { name: UserModel.name, schema: UserSchema },
        { name: ShopModel.name, schema: ShopSchema },
      ]),
    ]
  : [];

@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'dacn2-dev-secret-change-in-prod',
      signOptions: { expiresIn: '7d' },
    }),
    ...mongooseFeatureImports,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard],
  exports: [AuthService, JwtModule, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
