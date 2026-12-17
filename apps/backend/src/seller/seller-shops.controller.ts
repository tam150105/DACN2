import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../auth/roles.guard';
import {
  SellerService,
  UpdateShopDecorationDto,
  UpdateShopVouchersDto,
  UpsertSellerShopDto,
} from './seller.service';

@Controller(['api/v1/seller/shops', 'seller/shops'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerShopsController {
  constructor(private readonly sellerService: SellerService) {}

  @Get('me')
  async getMyShop(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.getMyShop(user);
  }

  @Put('me')
  async updateMyShop(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpsertSellerShopDto,
  ) {
    return this.sellerService.upsertMyShop(user, body);
  }

  @Put('me/decoration')
  async updateMyDecoration(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateShopDecorationDto,
  ) {
    return this.sellerService.updateMyDecoration(user, body);
  }

  @Put('me/vouchers')
  async updateMyVouchers(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateShopVouchersDto,
  ) {
    return this.sellerService.updateMyVouchers(user, body);
  }
}
