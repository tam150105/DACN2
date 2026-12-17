import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Request, Response } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../auth/roles.guard';
import { CheckoutRequestDto, OrdersService } from './orders.service';
import { normalizeVnpIpAddr } from './vnpay.util';
import { renderSepayHandoff } from './sepay.util';

interface SimulateVnpayDto {
  outcome?: 'SUCCESS' | 'FAILED';
}

function extractClientIpv4(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'] as string | undefined;
  return normalizeVnpIpAddr(forwarded || req.socket?.remoteAddress);
}

@Controller(['api/v1/orders', 'orders'])
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('checkout-payment-methods')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  checkoutPaymentMethods() {
    return { sepaySandbox: this.ordersService.isSepaySandboxEnabled() };
  }

  @Post('sepay-ipn')
  @HttpCode(HttpStatus.OK)
  sepayIpn(@Headers('x-secret-key') key: string | undefined, @Body() payload: unknown) {
    return this.ordersService.handleSepayIpn(payload, key);
  }

  @Get('checkout-sessions/:id/sepay')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  sepayCheckout(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.ordersService.getSepayCheckout(user.sub, id);
  }

  @Post('checkout-sessions/:id/sepay-handoff')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  issueSepayHandoff(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.ordersService.issueSepayHandoff(user.sub, id);
  }

  @Get('sepay-handoff/:token')
  @Header('Cache-Control', 'private, no-store')
  @Header('Referrer-Policy', 'no-referrer')
  async openSepayHandoff(@Param('token') token: string, @Res({ passthrough: true }) response: Response) {
    const form = await this.ordersService.redeemSepayHandoff(token);
    const nonce = randomBytes(18).toString('base64');
    response.type('html');
    response.setHeader('Content-Security-Policy',
      "default-src 'none'; script-src 'nonce-" + nonce + "'; form-action https://pay-sandbox.sepay.vn; base-uri 'none'; frame-ancestors 'none'");
    return renderSepayHandoff(form, nonce);
  }

  @Post('checkout')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  async checkout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CheckoutRequestDto,
    @Req() req: Request,
  ) {
    return this.ordersService.checkout(user.sub, body, extractClientIpv4(req));
  }

  /**
   * Public VNPay Sandbox return callback verified via HMAC-SHA512 signature (`vnp_SecureHash`).
   */
  @Get('vnpay-return')
  async vnpayReturn(
    @Query() query: Record<string, string | string[] | undefined>,
  ) {
    return this.ordersService.handleVnpayReturn(query);
  }

  @Post('checkout-sessions/:id/retry-payment')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  async retryPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') checkoutSessionId: string,
    @Req() req: Request,
  ) {
    return this.ordersService.retryVnpayPayment(
      user.sub,
      checkoutSessionId,
      extractClientIpv4(req),
    );
  }

  @Post('checkout-sessions/:id/simulate-vnpay')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  async simulateVnpay(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') checkoutSessionId: string,
    @Body() body?: SimulateVnpayDto,
  ) {
    return this.ordersService.simulateVnpayCallback(
      user.sub,
      checkoutSessionId,
      body?.outcome === 'FAILED' ? 'FAILED' : 'SUCCESS',
    );
  }

  @Get('my')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  async listMyOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.ordersService.listBuyerOrders(user.sub);
  }

  @Patch(':id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  async cancelOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') orderId: string,
  ) {
    return this.ordersService.cancelBuyerOrder(user.sub, orderId);
  }

  @Patch(':id/confirm-received')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  async confirmReceived(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') orderId: string,
  ) {
    return this.ordersService.confirmBuyerReceived(user.sub, orderId);
  }
}
