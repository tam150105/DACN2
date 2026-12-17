import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../auth/roles.guard';
import { OrdersService } from './orders.service';

@Controller(['api/v1/seller/orders', 'seller/orders'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerOrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  async listShopOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: string,
  ) {
    return this.ordersService.listSellerOrders(user.sub, status);
  }

  @Patch(':id/confirm')
  async confirmOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') orderId: string,
  ) {
    return this.ordersService.confirmSellerOrder(user.sub, orderId);
  }

  @Patch(':id/ship')
  async shipOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') orderId: string,
  ) {
    return this.ordersService.shipSellerOrder(user.sub, orderId);
  }

  /**
   * DAC-32: Batch confirm multiple PENDING_CONFIRM orders belonging to Seller's shop
   * (skips VNPay UNPAID orders per D-022 and cross-shop orders).
   */
  @Post('batch-confirm')
  @HttpCode(HttpStatus.OK)
  async batchConfirmOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Body('orderIds') orderIds: string[],
  ) {
    return this.ordersService.batchConfirmSellerOrders(user.sub, orderIds);
  }
}
