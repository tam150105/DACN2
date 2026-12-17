import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../auth/roles.guard';
import {
  CreateSellerProductDto,
  QuickUpdateSellerProductDto,
  SellerService,
  UpdateSellerProductDto,
} from './seller.service';

@Controller(['api/v1/seller/products', 'seller/products'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerProductsController {
  constructor(private readonly sellerService: SellerService) {}

  @Get()
  async listMyProducts(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.listMyProducts(user);
  }

  @Get(':id')
  async getMyProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.sellerService.getMyProductById(user, id);
  }

  @Post()
  async createProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateSellerProductDto,
  ) {
    return this.sellerService.createMyProduct(user, body);
  }

  @Put(':id')
  async updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateSellerProductDto,
  ) {
    return this.sellerService.updateMyProduct(user, id, body);
  }

  @Patch(':id/quick-update')
  async quickUpdateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: QuickUpdateSellerProductDto,
  ) {
    return this.sellerService.quickUpdateMyProduct(user, id, body);
  }
}
