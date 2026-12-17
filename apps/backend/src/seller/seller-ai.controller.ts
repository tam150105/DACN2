import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../auth/roles.guard';
import { SellerAiService, WhatIfInput } from './seller-ai.service';

@Controller('api/v1/seller')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerAiController {
  constructor(private readonly ai: SellerAiService) {}

  @Get('ai-inventory')
  inventory(@CurrentUser() user: AuthenticatedUser, @Query() query: Record<string, unknown>) {
    return this.ai.inventory(user, query);
  }

  @Post('ai-inventory/what-if')
  @HttpCode(200)
  whatIf(@CurrentUser() user: AuthenticatedUser, @Body() body: WhatIfInput) {
    return this.ai.whatIf(user, body);
  }

  @Get('ai-optimizer/benchmark')
  benchmark(@CurrentUser() user: AuthenticatedUser, @Query('shopId') shopId?: string) {
    return this.ai.benchmark(user, shopId);
  }

  @Get('ai-optimizer/listing-doctor')
  listingDoctor(@CurrentUser() user: AuthenticatedUser, @Query('shopId') shopId?: string) {
    return this.ai.listingDoctor(user, shopId);
  }
}
