import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../auth/roles.guard';
import { SellerDashboardService } from './seller-dashboard.service';

@Controller(['api/v1/seller/dashboard', 'seller/dashboard'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerDashboardController {
  constructor(private readonly dashboardService: SellerDashboardService) {}

  @Get('overview')
  async getOverview(
    @CurrentUser() user: AuthenticatedUser,
    @Query('days') days?: string,
  ) {
    return this.dashboardService.getOverview(user, days);
  }
}
