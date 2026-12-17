import {
  Body,
  Controller,
  Delete,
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
import { AddCartItemDto, CartService, UpdateCartItemDto } from './cart.service';

@Controller(['api/v1/cart', 'cart'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('BUYER')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  async getCart(@CurrentUser() user: AuthenticatedUser) {
    return this.cartService.getCart(user.sub);
  }

  @Get('buy-now')
  async getBuyNowCart(
    @CurrentUser() user: AuthenticatedUser,
    @Query('productId') productId: string,
    @Query('variantId') variantId: string,
    @Query('quantity') quantity: string,
  ) {
    return this.cartService.getBuyNowCart(user.sub, { productId, variantId, quantity: Number(quantity) });
  }

  @Post('items')
  @HttpCode(HttpStatus.OK)
  async addItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: AddCartItemDto,
  ) {
    return this.cartService.addItem(user.sub, body);
  }

  @Patch('items/:variantId')
  async updateItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('variantId') variantId: string,
    @Body() body: UpdateCartItemDto,
  ) {
    return this.cartService.updateItem(user.sub, variantId, body);
  }

  @Delete('items/:variantId')
  async removeItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('variantId') variantId: string,
  ) {
    return this.cartService.removeItem(user.sub, variantId);
  }
}
